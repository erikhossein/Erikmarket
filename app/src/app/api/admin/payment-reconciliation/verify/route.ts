import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { tomanToRial, verifyZibalPayment } from "@/lib/zibal";
import { getZibalVerificationDecision } from "@/lib/zibal-verification.mjs";

export async function POST(request: Request) {
  try {
    const admin = await requirePermission("orders.manage");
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

    const trackId = Number(payment.referenceId);
    if (!Number.isSafeInteger(trackId) || trackId <= 0) {
      return NextResponse.json({ success: false, error: "شناسه پیگیری ذخیره‌شده معتبر نیست." }, { status: 409 });
    }

    const verified = await verifyZibalPayment(trackId);
    const expectedAmountRial = tomanToRial(Number(payment.amount));
    const decision = getZibalVerificationDecision(verified, expectedAmountRial);
    let finalStatus: "SUCCESS" | "FAILED" | "PENDING" = "PENDING";

    if (decision === "SETTLE") {
      const settled = await prisma.$transaction(async (tx) => {
        const current = await tx.payment.findUnique({
          where: { id: payment.id },
          include: { order: { include: { payments: true } } },
        });
        if (!current) return false;
        if (current.status === "SUCCESS") return true;
        if (current.status !== "PENDING" || current.gateway !== "ZIBAL" ||
          current.referenceId !== String(trackId) || current.order.status !== "PENDING") return false;
        if (current.order.payments.some((item) => item.id !== current.id && item.status === "SUCCESS")) return false;

        const changed = await tx.payment.updateMany({
          where: { id: current.id, status: "PENDING", gateway: "ZIBAL", referenceId: String(trackId) },
          data: {
            status: "SUCCESS",
            transactionId: verified.refNumber == null ? null : String(verified.refNumber),
            paidAt: verified.paidAt ? new Date(verified.paidAt) : new Date(),
          },
        });
        if (changed.count !== 1) return false;

        await tx.order.updateMany({
          where: { id: current.orderId, status: "PENDING" },
          data: { status: "CONFIRMED" },
        });
        return true;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

      if (!settled) {
        finalStatus = "PENDING";
      } else {
        finalStatus = "SUCCESS";
      }
    } else if (decision === "FAILED") {
      const changed = await prisma.payment.updateMany({
        where: { id: payment.id, status: "PENDING", gateway: "ZIBAL", referenceId: String(trackId) },
        data: { status: "FAILED" },
      });
      if (changed.count === 1) finalStatus = "FAILED";
    }

    await prisma.adminLog.create({
      data: {
        actorId: admin.id,
        action: "ZIBAL_PAYMENT_RECONCILED",
        targetType: "Payment",
        targetId: payment.id,
        details: {
          orderNumber: payment.order.orderNumber,
          trackId,
          decision,
          finalStatus,
          providerResult: verified.result ?? null,
          providerMessage: verified.message ?? null,
          providerAmountRial: verified.amount ?? null,
          expectedAmountRial,
          refNumber: verified.refNumber == null ? null : String(verified.refNumber),
          performedAt: new Date().toISOString(),
        },
      },
    });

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
