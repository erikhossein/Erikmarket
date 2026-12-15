import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { requestTorobPayPayment, tomanToTorobPayRial } from "@/lib/torobpay";

async function readBody(request: Request): Promise<Record<string, unknown> | null> {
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
    if (!session?.userId) return NextResponse.json({ error: "ابتدا وارد حساب کاربری شوید." }, { status: 401 });
    const body = await readBody(request);
    if (!body || typeof body.orderId !== "string" || !body.orderId.trim() || body.orderId.length > 64) {
      return NextResponse.json({ error: "شناسه سفارش معتبر نیست." }, { status: 400 });
    }
    const appUrl = process.env.APP_URL?.trim();
    if (!appUrl) return NextResponse.json({ error: "نشانی اصلی سایت برای درگاه تنظیم نشده است." }, { status: 503 });
    const callbackBase = new URL(appUrl);
    if (callbackBase.protocol !== "https:" && process.env.NODE_ENV === "production") {
      return NextResponse.json({ error: "نشانی بازگشت درگاه باید HTTPS باشد." }, { status: 503 });
    }

    const prepared = await prisma.$transaction(async (tx) => {
      const gateway = await tx.paymentGateway.findUnique({ where: { code: "TOROBPAY" }, select: { isActive: true } });
      if (!gateway?.isActive) return { error: "درگاه ترب‌پی در تنظیمات فروشگاه فعال نیست.", status: 503 as const };
      const order = await tx.order.findFirst({
        where: { id: body.orderId as string, userId: session.userId },
        include: {
          payments: { orderBy: { createdAt: "desc" } },
          items: true,
          shippingAddress: true,
        },
      });
      if (!order) return { error: "سفارش پیدا نشد.", status: 404 as const };
      if (order.status !== "PENDING") return { error: "این سفارش در وضعیت قابل پرداخت نیست.", status: 409 as const };
      if (order.payments.some((payment) => payment.status === "SUCCESS")) return { error: "این سفارش قبلاً پرداخت شده است.", status: 409 as const };
      const address = order.shippingAddress;
      if (!address?.phone) return { error: "شماره همراه گیرنده برای پرداخت ترب‌پی ثبت نشده است.", status: 400 as const };
      const pending = order.payments.find((payment) => payment.status === "PENDING");
      if (pending && !pending.amount.equals(order.totalAmount)) return { error: "مبلغ تلاش پرداخت با مبلغ سفارش یکسان نیست.", status: 409 as const };
      if (pending?.gateway === "TOROBPAY" && pending.referenceId) {
        return { error: "برای این سفارش قبلاً درخواست ترب‌پی ایجاد شده است؛ وضعیت آن باید بررسی شود.", status: 409 as const };
      }
      if (pending?.gateway === "TOROBPAY_REQUESTING") {
        return { error: "نتیجه درخواست قبلی ترب‌پی هنوز مشخص نیست؛ برای جلوگیری از پرداخت تکراری با پشتیبانی تماس بگیرید.", status: 409 as const };
      }
      if (pending?.gateway) return { error: "تلاش پرداخت قبلی هنوز قابل استفاده نیست؛ با پشتیبانی تماس بگیرید.", status: 409 as const };

      let paymentId: string;
      if (pending) {
        const claimed = await tx.payment.updateMany({
          where: { id: pending.id, status: "PENDING", gateway: null },
          data: { gateway: "TOROBPAY_REQUESTING" },
        });
        if (claimed.count !== 1) return { error: "درخواست پرداخت هم‌زمان دیگری ثبت شده است.", status: 409 as const };
        paymentId = pending.id;
      } else {
        const created = await tx.payment.create({
          data: { orderId: order.id, amount: order.totalAmount, status: "PENDING", gateway: "TOROBPAY_REQUESTING" },
        });
        paymentId = created.id;
      }
      return {
        paymentId,
        orderNumber: order.orderNumber,
        transactionId: `${Date.now()}_${order.id}`,
        amountRial: tomanToTorobPayRial(Number(order.totalAmount)),
        subtotalRial: tomanToTorobPayRial(Number(order.subtotal)),
        shippingRial: Number(order.shippingAmount) > 0 ? tomanToTorobPayRial(Number(order.shippingAmount)) : 0,
        address,
        items: order.items.map((item) => ({
          id: item.productId,
          name: item.productName,
          count: item.quantity,
          amountRial: tomanToTorobPayRial(Number(item.unitPrice)),
        })),
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if ("error" in prepared) return NextResponse.json({ error: prepared.error }, { status: prepared.status });

    try {
      const callbackUrl = new URL("/api/payments/torobpay/callback", callbackBase).toString();
      const payment = await requestTorobPayPayment({
        amountRial: prepared.amountRial,
        orderNumber: prepared.orderNumber,
        transactionId: prepared.transactionId,
        subtotalRial: prepared.subtotalRial,
        shippingRial: prepared.shippingRial,
        callbackUrl,
        mobile: prepared.address.phone,
        fullName: prepared.address.recipient,
        province: prepared.address.province,
        city: prepared.address.city,
        address: prepared.address.addressLine,
        postalCode: prepared.address.postalCode || "",
        items: prepared.items,
      });
      const updated = await prisma.payment.updateMany({
        where: { id: prepared.paymentId, status: "PENDING", gateway: "TOROBPAY_REQUESTING" },
        data: { gateway: "TOROBPAY", referenceId: payment.paymentToken, transactionId: prepared.transactionId },
      });
      if (updated.count !== 1) {
        return NextResponse.json({ error: "ثبت شناسه پرداخت ترب‌پی ناموفق بود؛ با پشتیبانی تماس بگیرید." }, { status: 500 });
      }
      return NextResponse.json({ success: true, paymentUrl: payment.paymentUrl });
    } catch (error) {
      // The provider may have created a token even when the response was lost.
      // Keep the attempt locked until it is reconciled; never retry blindly.
      console.error("TOROBPAY_REQUEST_UNCERTAIN:", error instanceof Error ? error.message : "unknown");
      return NextResponse.json({ error: "نتیجه درخواست ترب‌پی مشخص نیست. دوباره تلاش نکنید و با پشتیبانی تماس بگیرید." }, { status: 503 });
    }
  } catch (error) {
    const conflict = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034";
    console.error("TOROBPAY_PAYMENT_REQUEST_ERROR:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: conflict ? "درخواست پرداخت هم‌زمان ثبت شده است." : "ایجاد درخواست پرداخت ترب‌پی ناموفق بود." }, { status: conflict ? 409 : 502 });
  }
}
