import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { Prisma } from "@/generated/prisma/client";
import { parseCheckoutItems } from "@/lib/checkout-validation.mjs";
import { normalizeCheckoutToken } from "@/lib/checkout-idempotency.mjs";
import { calculateCouponDiscountCents, normalizeCouponCode } from "@/lib/coupon-discount.mjs";

async function readLimitedRequestText(request: Request, maxBytes: number): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function POST(request: Request) {
  let idempotencyContext: { userId: string; checkoutToken: string } | null = null;
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "ابتدا وارد حساب کاربری شوید." }, { status: 401 });
    }

    const rawBody = await readLimitedRequestText(request, 64 * 1024);
    if (rawBody === null) {
      return NextResponse.json({ error: "حجم اطلاعات سفارش بیش از حد مجاز است." }, { status: 413 });
    }

    let body: unknown;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "ساختار اطلاعات سفارش معتبر نیست." }, { status: 400 });
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "اطلاعات سفارش نامعتبر است." }, { status: 400 });
    }

    const input = body as Record<string, unknown>;
    const addressId = typeof input.addressId === "string" ? input.addressId : "";
    const shippingId = typeof input.shippingId === "string" ? input.shippingId : "";
    const checkoutToken = normalizeCheckoutToken(input.checkoutToken);
    const rawCouponCode = input.couponCode;
    const couponCode = normalizeCouponCode(rawCouponCode);
    if (rawCouponCode !== undefined && rawCouponCode !== null &&
      (typeof rawCouponCode !== "string" || (rawCouponCode.trim().length > 0 && !couponCode))) {
      return NextResponse.json({ error: "کد تخفیف معتبر نیست." }, { status: 400 });
    }

    if (!checkoutToken) {
      return NextResponse.json({ error: "شناسه یکتای ثبت سفارش معتبر نیست." }, { status: 400 });
    }
    idempotencyContext = { userId: session.userId, checkoutToken };

    // Resolve a previously committed attempt before validating mutable checkout
    // options or cart contents. A retry must return its original order even if
    // an address or shipping method has since changed or been deactivated.
    const previousOrder = await prisma.order.findFirst({
      where: { userId: session.userId, checkoutToken },
      select: { id: true, orderNumber: true, totalAmount: true },
    });
    if (previousOrder) {
      return NextResponse.json({
        success: true,
        message: "این سفارش قبلاً ثبت شده است.",
        order: previousOrder,
      });
    }

    if (!addressId || !shippingId) {
      return NextResponse.json({ error: "آدرس و روش ارسال را انتخاب کنید." }, { status: 400 });
    }

    const quantities = parseCheckoutItems(input.items);
    if (!quantities) {
      return NextResponse.json(
        { error: "سبد خرید نامعتبر است؛ شناسه و تعداد محصولات را بررسی کنید." },
        { status: 400 }
      );
    }

    const address = await prisma.address.findFirst({
      where: { id: addressId, userId: session.userId },
    });
    if (!address) {
      return NextResponse.json({ error: "آدرس انتخاب‌شده معتبر نیست." }, { status: 400 });
    }

    const shipping = await prisma.shippingMethod.findFirst({
      where: { id: shippingId, isActive: true },
    });
    if (!shipping) {
      return NextResponse.json({ error: "روش ارسال معتبر نیست." }, { status: 400 });
    }

    const order = await prisma.$transaction(async (tx) => {
      const existingOrder = await tx.order.findFirst({
        where: { userId: session.userId, checkoutToken },
        select: { id: true, orderNumber: true, totalAmount: true },
      });
      if (existingOrder) return existingOrder;

      const products = await tx.product.findMany({
        where: {
          id: { in: Array.from(quantities.keys()) },
          status: "APPROVED",
          seller: { status: "APPROVED", user: { status: "ACTIVE" } },
          category: { isActive: true },
        },
        include: { seller: true },
      });

      if (products.length !== quantities.size) {
        throw new Error("یکی از محصولات دیگر قابل سفارش نیست.");
      }

      let subtotal = new Prisma.Decimal(0);
      const orderItems = [];

      for (const product of products) {
        const quantity = quantities.get(product.id)!;

        if (product.stock < quantity) {
          throw new Error(`موجودی محصول ${product.name} کافی نیست.`);
        }

        const price = new Prisma.Decimal(product.price.toString());
        const commission = new Prisma.Decimal(product.seller.commissionRate.toString());

        if (!price.isFinite() || price.lte(0)) {
          throw new Error(`قیمت محصول ${product.name} معتبر نیست.`);
        }
        if (!commission.isFinite() || commission.lt(0) || commission.gt(100)) {
          throw new Error(`درصد کمیسیون فروشنده محصول ${product.name} معتبر نیست.`);
        }
        const itemTotal = price.mul(quantity);
        const sellerAmount = itemTotal.mul(
          new Prisma.Decimal(100).sub(commission)
        ).div(100);

        subtotal = subtotal.add(itemTotal);

        orderItems.push({
          productId: product.id,
          sellerId: product.sellerId,
          productName: product.name,
          quantity,
          unitPrice: price,
          commissionRate: commission,
          sellerAmount,
        });
      }

      let couponId: string | null = null;
      let discountAmount = new Prisma.Decimal(0);
      if (couponCode) {
        const now = new Date();
        const coupon = await tx.coupon.findFirst({
          where: {
            code: couponCode,
            isActive: true,
            AND: [
              { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
              { OR: [{ expiresAt: null }, { expiresAt: { gte: now } }] },
            ],
          },
        });
        if (!coupon || (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit)) {
          throw new Error("کد تخفیف معتبر نیست، منقضی شده یا سقف استفاده از آن تکمیل شده است.");
        }
        const discountCents = calculateCouponDiscountCents({
          subtotalCents: subtotal.mul(100).toFixed(0),
          type: coupon.type,
          valueCents: coupon.value.mul(100).toFixed(0),
        });
        if (discountCents === null) throw new Error("محاسبه تخفیف برای این سفارش امکان‌پذیر نیست.");
        const reservedCoupon = await tx.coupon.updateMany({
          where: {
            id: coupon.id,
            usedCount: coupon.usedCount,
            isActive: true,
            startsAt: coupon.startsAt,
            expiresAt: coupon.expiresAt,
            usageLimit: coupon.usageLimit,
          },
          data: { usedCount: { increment: 1 } },
        });
        if (reservedCoupon.count !== 1) {
          throw new Error("کد تخفیف هم‌زمان استفاده یا تغییر کرده است؛ دوباره تلاش کنید.");
        }
        couponId = coupon.id;
        discountAmount = new Prisma.Decimal(discountCents).div(100);
      }

      for (const item of orderItems) {
        const updated = await tx.product.updateMany({
          where: {
            id: item.productId,
            stock: { gte: item.quantity },
            status: "APPROVED",
            seller: { status: "APPROVED", user: { status: "ACTIVE" } },
            category: { isActive: true },
          },
          data: { stock: { decrement: item.quantity } },
        });

        if (updated.count !== 1) {
          throw new Error("موجودی یکی از محصولات تغییر کرده است. دوباره تلاش کنید.");
        }
      }

      const shippingAmount = new Prisma.Decimal(shipping.price.toString());
      if (!shippingAmount.isFinite() || shippingAmount.lt(0)) {
        throw new Error("هزینه ارسال معتبر نیست.");
      }
      const totalAmount = subtotal.sub(discountAmount).add(shippingAmount);
      const orderNumber = `EM-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

      const createdOrder = await tx.order.create({
        data: {
          orderNumber,
          checkoutToken,
          couponId,
          userId: session.userId,
          shippingAddressId: address.id,
          subtotal,
          discountAmount,
          shippingAmount,
          shippingMethod: shipping.name,
          totalAmount,
          items: { create: orderItems },
          payments: {
            create: {
              amount: totalAmount,
              status: "PENDING",
            },
          },
        },
        select: {
          id: true,
          orderNumber: true,
          totalAmount: true,
        },
      });

      for (const item of orderItems) {
        // Read the stock after our conditional decrement inside this transaction.
        // Using the earlier product snapshot could record stale movement balances
        // when multiple checkouts compete for the same product.
        const currentProduct = await tx.product.findUnique({
          where: { id: item.productId },
          select: { stock: true },
        });
        if (!currentProduct) {
          throw new Error("اطلاعات موجودی محصول برای ثبت گردش انبار پیدا نشد.");
        }

        const previousStock = currentProduct.stock + item.quantity;
        if (!Number.isSafeInteger(previousStock)) {
          throw new Error("مقدار گردش انبار معتبر نیست.");
        }

        await tx.stockMovement.create({
          data: {
            productId: item.productId,
            actorId: session.userId,
            type: "OUT",
            quantity: item.quantity,
            previousStock,
            newStock: currentProduct.stock,
            reason: "ثبت سفارش",
            note: createdOrder.orderNumber,
          },
        });
      }

      return createdOrder;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({
      success: true,
      message: "سفارش با موفقیت ثبت شد.",
      order,
    });
  } catch (error) {
    console.error("CHECKOUT_ERROR:", error);
    const isPrismaConflict =
      error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === "P2034" || error.code === "P2002");

    if (idempotencyContext && isPrismaConflict) {
      try {
        const existingOrder = await prisma.order.findFirst({
          where: {
            userId: idempotencyContext.userId,
            checkoutToken: idempotencyContext.checkoutToken,
          },
          select: { id: true, orderNumber: true, totalAmount: true },
        });
        if (existingOrder) {
          return NextResponse.json({
            success: true,
            message: "این سفارش قبلاً ثبت شده است.",
            order: existingOrder,
          });
        }
      } catch (lookupError) {
        console.error("CHECKOUT_IDEMPOTENCY_LOOKUP:", lookupError);
      }
    }

    const isConflict =
      error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034";
    return NextResponse.json(
      {
        error: isConflict
          ? "موجودی هم‌زمان تغییر کرده است. لطفاً سبد خرید را تازه‌سازی و دوباره تلاش کنید."
          : error instanceof Error
            ? error.message
            : "ثبت سفارش ناموفق بود.",
      },
      { status: isConflict ? 409 : 400 }
    );
  }
}
