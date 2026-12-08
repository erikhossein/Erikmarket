import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { normalizePayoutAmount } from "@/lib/payout-validation.mjs";

const transitions: Record<string, string[]> = {
  PENDING: ["APPROVED", "REJECTED"],
  APPROVED: ["RECEIVED"],
  REJECTED: [],
  RECEIVED: [],
  REFUNDED: [],
};

export async function GET() {
  try {
    await requirePermission("orders.view");
    const canViewFinance = (await hasPermission("finance.view")) || (await hasPermission("finance.manage"));
    const requests = await prisma.returnRequest.findMany({
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        order: { select: { id: true, orderNumber: true, status: true, totalAmount: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 300,
    });
    return NextResponse.json({
      success: true,
      returnRequests: requests.map((item) => ({
        ...item,
        refundDraftAmount: canViewFinance ? item.refundDraftAmount?.toString() ?? null : null,
        refundFinancialNote: canViewFinance ? item.refundFinancialNote : null,
      })),
      canManageRefundDraft: await hasPermission("finance.manage"),
    });
  } catch (error) {
    console.error("ADMIN_RETURN_REQUESTS_GET:", error);
    return NextResponse.json({ success: false, message: "دسترسی غیرمجاز یا دریافت درخواست‌ها ناموفق بود" }, { status: 403 });
  }
}

export async function PATCH(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ success: false, message: "بدنه درخواست معتبر نیست" }, { status: 400 });
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ success: false, message: "اطلاعات درخواست نامعتبر است" }, { status: 400 });
    }

    const data = body as Record<string, unknown>;
    const id = typeof data.id === "string" ? data.id.trim() : "";
    if (data.action === "SAVE_REFUND_DRAFT") {
      const admin = await requirePermission("finance.manage");
      const amountText = normalizePayoutAmount(data.refundDraftAmount);
      const refundFinancialNote = typeof data.refundFinancialNote === "string" ? data.refundFinancialNote.trim() : "";
      if (!amountText || refundFinancialNote.length > 1000) {
        return NextResponse.json({ success: false, message: "مبلغ یا یادداشت مالی معتبر نیست" }, { status: 400 });
      }
      const result = await prisma.$transaction(async (tx) => {
        const current = await tx.returnRequest.findUnique({
          where: { id },
          include: {
            order: {
              select: {
                orderNumber: true,
                totalAmount: true,
                payments: {
                  where: { status: "SUCCESS" },
                  select: { amount: true },
                },
              },
            },
          },
        });
        if (!current) throw new Error("RETURN_REQUEST_NOT_FOUND");
        if (current.status !== "RECEIVED") throw new Error("RETURN_NOT_RECEIVED");
        const amount = new Prisma.Decimal(amountText);
        const successfullyPaidAmount = current.order.payments.reduce(
          (total, payment) => total.add(payment.amount),
          new Prisma.Decimal(0)
        );
        const refundableCeiling = current.order.totalAmount.lessThan(successfullyPaidAmount)
          ? current.order.totalAmount
          : successfullyPaidAmount;
        if (successfullyPaidAmount.lessThanOrEqualTo(0) || amount.greaterThan(refundableCeiling)) {
          throw new Error("REFUND_AMOUNT_EXCEEDS_PAID");
        }
        const updated = await tx.returnRequest.update({
          where: { id },
          data: { refundDraftAmount: amount, refundFinancialNote: refundFinancialNote || null },
        });
        await tx.adminLog.create({
          data: {
            actorId: admin.id,
            action: "RETURN_REFUND_DRAFT_SAVED",
            targetType: "ReturnRequest",
            targetId: id,
            details: {
              orderNumber: current.order.orderNumber,
              previousAmount: current.refundDraftAmount?.toString() ?? null,
              newAmount: amount.toString(),
              financialNote: refundFinancialNote || null,
              performedAt: new Date().toISOString(),
              isDraftOnly: true,
            },
          },
        });
        return updated;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return NextResponse.json({
        success: true,
        message: "پیش‌نویس مبلغ بازپرداخت ذخیره شد؛ هیچ وجهی منتقل نشده است",
        refundDraftAmount: result.refundDraftAmount?.toString() ?? null,
        refundFinancialNote: result.refundFinancialNote,
      });
    }

    const admin = await requirePermission("orders.manage");
    const status = typeof data.status === "string" ? data.status : "";
    const adminNote = typeof data.adminNote === "string" ? data.adminNote.trim() : undefined;
    if (!id || !["APPROVED", "REJECTED", "RECEIVED"].includes(status) ||
        (adminNote !== undefined && adminNote.length > 1000)) {
      return NextResponse.json({ success: false, message: "شناسه، وضعیت یا یادداشت مدیر معتبر نیست" }, { status: 400 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const current = await tx.returnRequest.findUnique({ where: { id } });
      if (!current) throw new Error("RETURN_REQUEST_NOT_FOUND");
      if (!(transitions[current.status] || []).includes(status)) {
        throw new Error("INVALID_RETURN_TRANSITION");
      }

      const changed = await tx.returnRequest.updateMany({
        where: { id, status: current.status },
        data: {
          status: status as "APPROVED" | "REJECTED" | "RECEIVED",
          ...(adminNote !== undefined ? { adminNote: adminNote || null } : {}),
        },
      });
      if (changed.count !== 1) throw new Error("INVALID_RETURN_TRANSITION");

      const result = await tx.returnRequest.findUniqueOrThrow({
        where: { id },
        include: { order: { select: { id: true, orderNumber: true } }, user: { select: { id: true, name: true } } },
      });
      await tx.adminLog.create({
        data: {
          actorId: admin.id,
          action: "RETURN_REQUEST_STATUS_CHANGED",
          targetType: "ReturnRequest",
          targetId: id,
          details: {
            orderNumber: result.order.orderNumber,
            previousStatus: current.status,
            newStatus: status,
            adminNote: adminNote ?? null,
            performedAt: new Date().toISOString(),
          },
        },
      });
      return result;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({ success: true, message: "وضعیت درخواست مرجوعی به‌روزرسانی شد", returnRequest: updated });
  } catch (error) {
    if (error instanceof Error && error.message === "RETURN_NOT_RECEIVED") {
      return NextResponse.json({ success: false, message: "ثبت پیش‌نویس مالی فقط پس از دریافت کالا مجاز است" }, { status: 409 });
    }
    if (error instanceof Error && error.message === "REFUND_AMOUNT_EXCEEDS_PAID") {
      return NextResponse.json({ success: false, message: "مبلغ بازپرداخت نمی‌تواند از مبلغ واقعاً پرداخت‌شده سفارش بیشتر باشد" }, { status: 400 });
    }
    if (error instanceof Error && error.message === "RETURN_REQUEST_NOT_FOUND") {
      return NextResponse.json({ success: false, message: "درخواست مرجوعی پیدا نشد" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "INVALID_RETURN_TRANSITION") {
      return NextResponse.json({ success: false, message: "این تغییر وضعیت مجاز نیست" }, { status: 409 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json({ success: false, message: "درخواست هم‌زمان تغییر کرده است؛ دوباره تلاش کنید" }, { status: 409 });
    }
    console.error("ADMIN_RETURN_REQUESTS_PATCH:", error);
    return NextResponse.json({ success: false, message: "تغییر وضعیت درخواست مرجوعی انجام نشد" }, { status: 400 });
  }
}
