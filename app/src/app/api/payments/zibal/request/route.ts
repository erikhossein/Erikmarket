import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { requestZibalPayment, tomanToRial, ZibalRequestRejectedError } from "@/lib/zibal";
import { parseZibalTrackId } from "@/lib/zibal-track-id.mjs";


async function readRequestBody(request: Request): Promise<Record<string, unknown> | null> {
  const reader = request.body?.getReader();
  if (!reader) return null;

  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 16 * 1024) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }

  try {
    const raw = Buffer.concat(chunks).toString("utf8");
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === "object" && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}
export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "ابتدا وارد حساب کاربری شوید." }, { status: 401 });
    }

    const body = await readRequestBody(request);
    if (!body || typeof body.orderId !== "string") {
      return NextResponse.json({ error: "شناسه سفارش معتبر نیست." }, { status: 400 });
    }

    const orderId = body.orderId.trim();
    if (!orderId || orderId.length > 64) {
      return NextResponse.json({ error: "شناسه سفارش معتبر نیست." }, { status: 400 });
    }
    const appUrl = process.env.APP_URL?.trim();
    if (!appUrl) {
      return NextResponse.json({ error: "نشانی اصلی سایت برای درگاه تنظیم نشده است." }, { status: 503 });
    }

    let callbackBase: URL;
    try {
      callbackBase = new URL(appUrl);
    } catch {
      return NextResponse.json({ error: "تنظیم APP_URL معتبر نیست." }, { status: 503 });
    }
    if (callbackBase.protocol !== "https:" && process.env.NODE_ENV === "production") {
      return NextResponse.json({ error: "نشانی بازگشت درگاه باید HTTPS باشد." }, { status: 503 });
    }

    const prepared = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, userId: session.userId },
        include: { payments: { orderBy: { createdAt: "desc" } } },
      });

      if (!order) return { error: "سفارش پیدا نشد.", status: 404 as const };
      if (order.status !== "PENDING") return { error: "این سفارش در وضعیت قابل پرداخت نیست.", status: 409 as const };
      if (order.payments.some((payment) => payment.status === "SUCCESS")) {
        return { error: "این سفارش قبلاً پرداخت شده است.", status: 409 as const };
      }

      const pending = order.payments.find((payment) => payment.status === "PENDING");
      if (pending && !pending.amount.equals(order.totalAmount)) {
        return { error: "مبلغ تلاش پرداخت با مبلغ سفارش یکسان نیست؛ برای بررسی با پشتیبانی تماس بگیرید.", status: 409 as const };
      }
      if (pending?.gateway === "ZIBAL") {
        const existingTrackId = parseZibalTrackId(pending.referenceId);
        if (!existingTrackId) {
          return { error: "شناسه پیگیری ذخیره‌شده معتبر نیست؛ این پرداخت باید دستی بررسی شود.", status: 409 as const };
        }
        return {
          paymentId: pending.id,
          orderNumber: order.orderNumber,
          amountRial: tomanToRial(Number(pending.amount)),
          trackId: existingTrackId,
        };
      }
      if (pending?.gateway === "ZIBAL_REQUESTING") {
        return { error: "درخواست پرداخت قبلی هنوز در حال پردازش است.", status: 409 as const };
      }

      let paymentId: string;
      let amountRial: number;
      if (pending) {
        if (pending.gateway) return { error: "وضعیت تلاش پرداخت قابل استفاده نیست.", status: 409 as const };
        amountRial = tomanToRial(Number(pending.amount));
        const claimed = await tx.payment.updateMany({
          where: { id: pending.id, status: "PENDING", gateway: null },
          data: { gateway: "ZIBAL_REQUESTING" },
        });
        if (claimed.count !== 1) return { error: "درخواست پرداخت هم‌زمان دیگری ثبت شده است.", status: 409 as const };
        paymentId = pending.id;
      } else {
        amountRial = tomanToRial(Number(order.totalAmount));
        const created = await tx.payment.create({
          data: {
            orderId: order.id,
            amount: order.totalAmount,
            status: "PENDING",
            gateway: "ZIBAL_REQUESTING",
          },
        });
        paymentId = created.id;
      }

      return { paymentId, orderNumber: order.orderNumber, amountRial };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if ("error" in prepared) {
      return NextResponse.json({ error: prepared.error }, { status: prepared.status });
    }

    if ("trackId" in prepared) {
      return NextResponse.json({
        success: true,
        paymentUrl: `https://gateway.zibal.ir/start/${prepared.trackId}`,
      });
    }

    try {
      const callbackUrl = new URL("/api/payments/zibal/callback", callbackBase).toString();
      const payment = await requestZibalPayment({
        amountRial: prepared.amountRial,
        callbackUrl,
        description: `پرداخت سفارش ${prepared.orderNumber}`,
        orderId: prepared.orderNumber,
      });

      const updated = await prisma.payment.updateMany({
        where: { id: prepared.paymentId, status: "PENDING", gateway: "ZIBAL_REQUESTING" },
        data: { gateway: "ZIBAL", referenceId: String(payment.trackId) },
      });
      if (updated.count !== 1) {
        return NextResponse.json({ error: "ثبت شناسه پرداخت ناموفق بود؛ با پشتیبانی تماس بگیرید." }, { status: 500 });
      }

      return NextResponse.json({ success: true, paymentUrl: payment.paymentUrl });
    } catch (gatewayError) {
      if (gatewayError instanceof ZibalRequestRejectedError) {
        // Only a structured rejection is safe to mark failed. A timeout,
        // connection reset, or malformed response may hide a created trackId.
        await prisma.payment.updateMany({
          where: { id: prepared.paymentId, status: "PENDING", gateway: "ZIBAL_REQUESTING" },
          data: { status: "FAILED", gateway: "ZIBAL" },
        });
        return NextResponse.json(
          { error: "زیبال درخواست پرداخت را نپذیرفت. در صورت کسر وجه با پشتیبانی تماس بگیرید." },
          { status: 502 }
        );
      }

      console.error("ZIBAL_PAYMENT_REQUEST_UNCERTAIN:", gatewayError);
      // Keep ZIBAL_REQUESTING + PENDING to block duplicate payment attempts
      // until an operator reconciles the provider using its inquiry tools.
      return NextResponse.json(
        { error: "نتیجه درخواست پرداخت مشخص نیست. دوباره تلاش نکنید و با پشتیبانی تماس بگیرید." },
        { status: 503 }
      );
    }
  } catch (error) {
    const conflict = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034";
    console.error("ZIBAL_PAYMENT_REQUEST_ERROR:", error);
    return NextResponse.json(
      { error: conflict ? "درخواست پرداخت هم‌زمان ثبت شده است؛ دوباره تلاش کنید." : "ایجاد درخواست پرداخت ناموفق بود؛ کمی بعد دوباره بررسی کنید." },
      { status: conflict ? 409 : 502 }
    );
  }
}
