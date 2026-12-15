import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { settleTorobPayPayment, verifyTorobPayPayment } from "@/lib/torobpay";
import { getTorobPaySettlementDecision, getTorobPayVerificationDecision } from "@/lib/torobpay-verification.mjs";

function redirectToOrder(orderId: string, result: "success" | "failed" | "review") {
  const appUrl = process.env.APP_URL;
  if (!appUrl) return NextResponse.json({ error: "نشانی بازگشت فروشگاه تنظیم نشده است." }, { status: 502 });
  const target = new URL(`/account/orders/${orderId}`, appUrl);
  target.searchParams.set("payment", result);
  return NextResponse.redirect(target);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const transactionId = url.searchParams.get("transactionId")?.trim();
  const callbackState = url.searchParams.get("state");
  if (!transactionId || transactionId.length > 160) {
    return NextResponse.json({ error: "شناسه تراکنش بازگشت از ترب‌پی معتبر نیست." }, { status: 400 });
  }

  try {
    const payment = await prisma.payment.findFirst({
      where: { transactionId },
      include: { order: { include: { payments: true } } },
    });
    if (!payment) return NextResponse.json({ error: "پرداخت متناظر با این شناسه پیدا نشد." }, { status: 404 });
    if (payment.status === "SUCCESS") return redirectToOrder(payment.orderId, "success");
    // Do not settle again when another callback has already claimed this payment.
    if (payment.gateway !== "TOROBPAY") return redirectToOrder(payment.orderId, "review");
    if (callbackState !== "OK") {
      // Callback state is browser-controlled; do not mark a payment failed without provider verification.
      return redirectToOrder(payment.orderId, "review");
    }
    const paymentToken = payment.referenceId;
    if (!paymentToken) return redirectToOrder(payment.orderId, "review");
    const callbackAmount = url.searchParams.get("amount");
    if (callbackAmount !== null) {
      const parsedAmount = Number(callbackAmount);
      if (!Number.isSafeInteger(parsedAmount) || parsedAmount !== Number(payment.amount) * 10) {
        return redirectToOrder(payment.orderId, "review");
      }
    }
    if (payment.status !== "PENDING") return redirectToOrder(payment.orderId, "failed");
    if (payment.order.status !== "PENDING" || !payment.amount.equals(payment.order.totalAmount)) {
      return redirectToOrder(payment.orderId, "review");
    }
    if (payment.order.payments.some((item) => item.id !== payment.id && item.status === "SUCCESS")) {
      return redirectToOrder(payment.orderId, "review");
    }

    // A browser redirect is never proof of payment. Verify with TorobPay first.
    const verified = await verifyTorobPayPayment(paymentToken);
    const verificationDecision = getTorobPayVerificationDecision(
      verified, Number(payment.amount) * 10, transactionId
    );
    if (verificationDecision !== "SETTLE") return redirectToOrder(payment.orderId, "review");

    // Claim settlement atomically. Concurrent callbacks may verify, but only one
    // can transition this payment from TOROBPAY to TOROBPAY_SETTLING.
    const claim = await prisma.payment.updateMany({
      where: { id: payment.id, status: "PENDING", gateway: "TOROBPAY", referenceId: paymentToken, transactionId },
      data: { gateway: "TOROBPAY_SETTLING" },
    });
    if (claim.count !== 1) return redirectToOrder(payment.orderId, "review");

    // The local claim prevents duplicate provider settle requests.
    const settled = await settleTorobPayPayment(paymentToken);
    if (getTorobPaySettlementDecision(settled) !== "SETTLE") return redirectToOrder(payment.orderId, "review");

    const committed = await prisma.$transaction(async (tx) => {
      const current = await tx.payment.findUnique({
        where: { id: payment.id },
        include: { order: { include: { payments: true } } },
      });
      if (!current) return false;
      if (current.status === "SUCCESS") return true;
      if (current.status !== "PENDING" || current.gateway !== "TOROBPAY_SETTLING" ||
        current.referenceId !== paymentToken || current.transactionId !== transactionId || current.order.status !== "PENDING") return false;
      if (current.order.payments.some((item) => item.id !== current.id && item.status === "SUCCESS")) return false;

      const updatedPayment = await tx.payment.updateMany({
        where: { id: current.id, status: "PENDING", gateway: "TOROBPAY_SETTLING", referenceId: paymentToken, transactionId },
        data: {
          status: "SUCCESS",
          gateway: "TOROBPAY",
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
        where: { gateway: "TOROBPAY", transactionId },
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
