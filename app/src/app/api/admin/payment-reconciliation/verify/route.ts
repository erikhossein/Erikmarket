import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { tomanToRial, verifyZibalPayment } from "@/lib/zibal";
import { getZibalVerificationDecision } from "@/lib/zibal-verification.mjs";

export async function POST(request: Request) {
  try {
    const admin = await requirePermission("finance.manage");
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ success: false, error: "بدنه درخواست معتبر نیست." }, { status: 400 });
    }

    if (!body || typeof body !== "object" || Array.isArray(body) ||
      typeof (body as Record<string, unknown>).paymentId !== "string") {
      return NextResponse.json({ success: false, error: "شناسه پرداخت معتبر نیست." }, { status: 400 });
    }

    const paymentId = (body as { paymentId: string }).paymentId.trim();
    if (!paymentId || paymentId.length > 128) {
      return NextResponse.json({ success: false, error: "شناسه پرداخت معتبر نیست." }, { status: 400 });
    }

    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
      include: { order: { include: { payments: true } } },
    });

    if (!payment) {
      return NextResponse.json({ success: false, error: "پرداخت پیدا نشد." }, { status: 404 });
    }
    if (payment.status !== "PENDING" || payment.gateway !== "ZIBAL" || !payment.referenceId ||
      !/^\d+$/.test(payment.referenceId)) {
      return NextResponse.json({ success: false, error: "این پرداخت شناسه پیگیری قابل استعلام ندارد." }, { status: 409 });
    }

    if (!payment.amount.equals(payment.order.totalAmount)) {
      return NextResponse.json({ success: false, error: "مبلغ پرداخت با مبلغ سفارش یکسان نیست؛ این مورد نیازمند بررسی دستی است." }, { status: 409 });
    }

    const trackId = Number(payment.referenceId);
    if (!Number.isSafeInteger(trackId) || trackId <= 0) {
      return NextResponse.json({ success: false, error: "شناسه پیگیری ذخیره‌شده معتبر نیست." }, { status: 409 });
    }

    const verified = await verifyZibalPayment(trackId);
    const expectedAmountRial = tomanToRial(Number(payment.amount));
    const decision = getZibalVerificationDecision(verified, expectedAmountRial);
    const finalStatus = await prisma.$transaction(async (tx) => {
      let status: "SUCCESS" | "FAILED" | "PENDING" = "PENDING";
      const current = await tx.payment.findUnique({
        where: { id: payment.id },
        include: { order: { include: { payments: true } } },
      });

      if (!current) throw new Error("PAYMENT_NOT_FOUND_DURING_RECONCILIATION");
      if (current.status === "SUCCESS") {
        status = "SUCCESS";
      } else if (current.status === "PENDING" && current.gateway === "ZIBAL" &&
        current.referenceId === String(trackId)) {
        if (decision === "SETTLE" && current.order.status === "PENDING" &&
          !current.order.payments.some((item) => item.id !== current.id && item.status === "SUCCESS")) {
          const changed = await tx.payment.updateMany({
            where: { id: current.id, status: "PENDING", gateway: "ZIBAL", referenceId: String(trackId) },
            data: {
              status: "SUCCESS",
              transactionId: verified.refNumber == null ? null : String(verified.refNumber),
              paidAt: verified.paidAt ? new Date(verified.paidAt) : new Date(),
            },
          });
          if (changed.count === 1) {
            const orderChanged = await tx.order.updateMany({
              where: { id: current.orderId, status: "PENDING" },
              data: { status: "CONFIRMED" },
            });
            if (orderChanged.count !== 1) {
              throw new Error("ORDER_STATUS_CHANGED_DURING_RECONCILIATION");
            }
            status = "SUCCESS";
          }
        } else if (decision === "FAILED") {
          const changed = await tx.payment.updateMany({
            where: { id: current.id, status: "PENDING", gateway: "ZIBAL", referenceId: String(trackId) },
            data: { status: "FAILED" },
          });
          if (changed.count === 1) status = "FAILED";
        }
      }

      await tx.adminLog.create({
        data: {
          actorId: admin.id,
          action: "ZIBAL_PAYMENT_RECONCILED",
          targetType: "Payment",
          targetId: payment.id,
          details: {
            orderNumber: payment.order.orderNumber,
            trackId,
            decision,
            finalStatus: status,
            providerResult: verified.result ?? null,
            providerMessage: verified.message ?? null,
            providerAmountRial: verified.amount ?? null,
            expectedAmountRial,
            refNumber: verified.refNumber == null ? null : String(verified.refNumber),
            performedAt: new Date().toISOString(),
          },
        },
      });
      return status;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({
      success: true,
      decision,
      finalStatus,
      message: decision === "SETTLE" && finalStatus === "SUCCESS"
        ? "پرداخت با استعلام مستقیم زیبال و تطبیق مبلغ تأیید شد."
        : decision === "FAILED" && finalStatus === "FAILED"
          ? "زیبال عدم پرداخت را صریحاً اعلام کرد؛ تلاش پرداخت ناموفق شد."
          : "نتیجه همچنان مبهم است و پرداخت برای بررسی دستی باز می‌ماند.",
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json({ success: false, error: "هم‌زمان وضعیت پرداخت تغییر کرده است؛ فهرست را تازه‌سازی کنید." }, { status: 409 });
    }
    const message = error instanceof Error ? error.message : "";
    const status = message === "UNAUTHORIZED" ? 401 : message === "FORBIDDEN" ? 403 : 502;
    console.error("ADMIN_ZIBAL_RECONCILIATION_VERIFY:", error);
    return NextResponse.json({
      success: false,
      error: status === 502 ? "استعلام زیبال انجام نشد؛ وضعیت پرداخت تغییر نکرده است." : "دسترسی غیرمجاز",
    }, { status });
  }
}
