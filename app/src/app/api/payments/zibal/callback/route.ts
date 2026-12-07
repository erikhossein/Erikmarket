import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifyZibalPayment } from "@/lib/zibal";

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
  const success = url.searchParams.get("success");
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

    if (success !== "1") {
      await prisma.payment.updateMany({
        where: { id: payment.id, status: "PENDING" },
        data: { status: "FAILED" },
      });
      return orderRedirect(payment.orderId, "failed");
    }

    const verified = await verifyZibalPayment(trackId);

    if (verified.result === 201) {
      // Zibal reports that this trackId was verified earlier. Do not settle
      // an unrecorded local payment from this response because it omits amount.
      return orderRedirect(payment.orderId, "review");
    }

    const expectedRial = Number(payment.amount) * 10;
    if (verified.result !== 100 || verified.amount !== expectedRial) {
      await prisma.payment.updateMany({
        where: { id: payment.id, status: "PENDING" },
        data: { status: "FAILED" },
      });
      return orderRedirect(payment.orderId, "failed");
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
          transactionId: verified.refNumber == null ? null : String(verified.refNumber),
          paidAt: verified.paidAt ? new Date(verified.paidAt) : new Date(),
        },
      });
      if (updatedPayment.count !== 1) return false;

      await tx.order.updateMany({
        where: { id: current.orderId, status: "PENDING" },
        data: { status: "CONFIRMED" },
      });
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
