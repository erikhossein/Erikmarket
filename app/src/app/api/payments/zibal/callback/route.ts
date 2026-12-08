import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { inquireZibalPayment, tomanToRial, verifyZibalPayment } from "@/lib/zibal";
import { getZibalInquiryDecision, getZibalVerificationDecision } from "@/lib/zibal-verification.mjs";

function orderRedirect(orderId: string, result: "success" | "failed" | "review") {
  const appUrl = process.env.APP_URL;
  if (!appUrl) throw new Error("APP_URL is missing");
  const url = new URL(`/account/orders/${orderId}`, appUrl);
  url.searchParams.set("payment", result);
  return NextResponse.redirect(url);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const trackIdValue = url.searchParams.get("trackId");
  const callbackOrderNumber = url.searchParams.get("orderId");
  const trackId = trackIdValue && /^\d+$/.test(trackIdValue) ? Number(trackIdValue) : NaN;

  if (!Number.isSafeInteger(trackId) || trackId <= 0) {
    return NextResponse.json({ error: "شناسه بازگشت از درگاه معتبر نیست." }, { status: 400 });
  }

  try {
    const payment = await prisma.payment.findFirst({
      where: { gateway: "ZIBAL", referenceId: String(trackId) },
      include: { order: true },
    });

    if (!payment) {
      return NextResponse.json({ error: "پرداخت متناظر با این شناسه پیدا نشد." }, { status: 404 });
    }

    if (callbackOrderNumber && callbackOrderNumber !== payment.order.orderNumber) {
      return orderRedirect(payment.orderId, "review");
    }

    if (payment.status === "SUCCESS") {
      return orderRedirect(payment.orderId, "success");
    }

    if (payment.status !== "PENDING") {
      return orderRedirect(payment.orderId, "failed");
    }

    if (!payment.amount.equals(payment.order.totalAmount)) {
      console.error("ZIBAL_CALLBACK_ORDER_AMOUNT_MISMATCH:", payment.id);
      return orderRedirect(payment.orderId, "review");
    }

    // The browser callback query is untrusted. Verify with Zibal regardless
    // of its success parameter before changing any local payment state.
    const verified = await verifyZibalPayment(trackId);
    const expectedRial = tomanToRial(Number(payment.amount));
    let settlementEvidence = verified;
    let decision = getZibalVerificationDecision(verified, expectedRial, payment.order.orderNumber);
    if (verified.result === 201) {
      settlementEvidence = await inquireZibalPayment(trackId);
      decision = getZibalInquiryDecision(settlementEvidence, expectedRial, payment.order.orderNumber);
    }

    if (decision === "FAILED") {
      await prisma.payment.updateMany({
        where: { id: payment.id, status: "PENDING" },
        data: { status: "FAILED" },
      });
      return orderRedirect(payment.orderId, "failed");
    }

    if (decision === "REVIEW") {
      // Includes already-verified trackIds and amount/provider mismatches.
      // Keep the attempt pending for reconciliation; never offer a blind retry.
      return orderRedirect(payment.orderId, "review");
    }

    const settled = await prisma.$transaction(async (tx) => {
      const current = await tx.payment.findUnique({
        where: { id: payment.id },
        include: { order: { include: { payments: true } } },
      });

      if (!current) return false;
      if (current.status === "SUCCESS") return true;
      if (current.status !== "PENDING" || current.order.status !== "PENDING") return false;
      if (current.order.payments.some((item) => item.id !== current.id && item.status === "SUCCESS")) {
        return false;
      }

      const updatedPayment = await tx.payment.updateMany({
        where: { id: current.id, status: "PENDING", gateway: "ZIBAL", referenceId: String(trackId) },
        data: {
          status: "SUCCESS",
          transactionId: settlementEvidence.refNumber == null ? null : String(settlementEvidence.refNumber),
          paidAt: settlementEvidence.paidAt ? new Date(settlementEvidence.paidAt) : new Date(),
        },
      });
      if (updatedPayment.count !== 1) return false;

      const updatedOrder = await tx.order.updateMany({
        where: { id: current.orderId, status: "PENDING" },
        data: { status: "CONFIRMED" },
      });
      if (updatedOrder.count !== 1) {
        throw new Error("ORDER_STATUS_CHANGED_DURING_PAYMENT_SETTLEMENT");
      }
      return true;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return orderRedirect(payment.orderId, settled ? "success" : "review");
  } catch (error) {
    console.error("ZIBAL_CALLBACK_ERROR:", error);
    return orderRedirectFromEnv(url, "review");
  }
}

function orderRedirectFromEnv(_url: URL, _result: "review") {
  const appUrl = process.env.APP_URL;
  if (!appUrl) {
    return NextResponse.json({ error: "بررسی پرداخت انجام نشد؛ با پشتیبانی تماس بگیرید." }, { status: 502 });
  }
  return NextResponse.redirect(new URL("/account/orders", appUrl));
}
