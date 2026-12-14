import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { settleTorobPayPayment, verifyTorobPayPayment } from "@/lib/torobpay";

function redirectToOrder(orderId: string, result: "success" | "failed" | "review") {
  const appUrl = process.env.APP_URL;
  if (!appUrl) return NextResponse.json({ error: "نشانی بازگشت فروشگاه تنظیم نشده است." }, { status: 502 });
  const target = new URL(`/account/orders/${orderId}`, appUrl);
  target.searchParams.set("payment", result);
  return NextResponse.redirect(target);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const paymentToken = url.searchParams.get("paymentToken")?.trim();
  if (!paymentToken || paymentToken.length > 512) {
    return NextResponse.json({ error: "شناسه بازگشت از ترب‌پی معتبر نیست." }, { status: 400 });
  }

  try {
    const payment = await prisma.payment.findFirst({
      where: { gateway: "TOROBPAY", referenceId: paymentToken },
      include: { order: { include: { payments: true } } },
    });
    if (!payment) return NextResponse.json({ error: "پرداخت متناظر با این شناسه پیدا نشد." }, { status: 404 });
    if (payment.status === "SUCCESS") return redirectToOrder(payment.orderId, "success");
    if (payment.status !== "PENDING") return redirectToOrder(payment.orderId, "failed");
    if (payment.order.status !== "PENDING" || !payment.amount.equals(payment.order.totalAmount)) {
      return redirectToOrder(payment.orderId, "review");
    }
    if (payment.order.payments.some((item) => item.id !== payment.id && item.status === "SUCCESS")) {
      return redirectToOrder(payment.orderId, "review");
    }

    // A browser redirect is never proof of payment. Verify with TorobPay first.
    const verified = await verifyTorobPayPayment(paymentToken);
    if (verified.successful !== true) return redirectToOrder(payment.orderId, "review");
    const verifiedTransactionId = verified.response?.transactionId;
    if (verifiedTransactionId !== undefined && String(verifiedTransactionId) !== payment.order.orderNumber) {
      return redirectToOrder(payment.orderId, "review");
    }
    const verifiedAmount = verified.response?.amount;
    if (verifiedAmount !== undefined && Number(verifiedAmount) !== Number(payment.amount) * 10) {
      return redirectToOrder(payment.orderId, "review");
    }

    // TorobPay requires a separate settle call after verification.
    const settled = await settleTorobPayPayment(paymentToken);
    if (settled.successful !== true) return redirectToOrder(payment.orderId, "review");
    const transactionId = settled.response?.transactionId;
    if (transactionId !== undefined && String(transactionId).trim().length > 128) {
      return redirectToOrder(payment.orderId, "review");
    }

    const committed = await prisma.$transaction(async (tx) => {
      const current = await tx.payment.findUnique({
        where: { id: payment.id },
        include: { order: { include: { payments: true } } },
      });
      if (!current) return false;
      if (current.status === "SUCCESS") return true;
      if (current.status !== "PENDING" || current.gateway !== "TOROBPAY" ||
        current.referenceId !== paymentToken || current.order.status !== "PENDING") return false;
      if (current.order.payments.some((item) => item.id !== current.id && item.status === "SUCCESS")) return false;

      const updatedPayment = await tx.payment.updateMany({
        where: { id: current.id, status: "PENDING", gateway: "TOROBPAY", referenceId: paymentToken },
        data: {
          status: "SUCCESS",
          transactionId: transactionId == null ? null : String(transactionId),
          paidAt: new Date(),
        },
      });
      if (updatedPayment.count !== 1) return false;
      const updatedOrder = await tx.order.updateMany({
        where: { id: current.orderId, status: "PENDING" },
        data: { status: "CONFIRMED" },
      });
      if (updatedOrder.count !== 1) throw new Error("ORDER_STATUS_CHANGED_DURING_TOROBPAY_SETTLEMENT");
      return true;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return redirectToOrder(payment.orderId, committed ? "success" : "review");
  } catch (error) {
    // Network failures after verify/settle are ambiguous; keep payment pending for reconciliation.
    console.error("TOROBPAY_CALLBACK_ERROR:", error instanceof Error ? error.message : "unknown");
    try {
      const payment = await prisma.payment.findFirst({
        where: { gateway: "TOROBPAY", referenceId: paymentToken },
        select: { orderId: true },
      });
      if (payment) return redirectToOrder(payment.orderId, "review");
    } catch { /* Return a safe generic response below. */ }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json({ error: "تأیید پرداخت در حال بررسی است؛ با پشتیبانی تماس بگیرید." }, { status: 409 });
    }
    return NextResponse.json({ error: "تأیید پرداخت ترب‌پی کامل نشد؛ وضعیت تراکنش نیازمند بررسی است." }, { status: 502 });
  }
}
