import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { Prisma } from "@prisma/client";

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "ابتدا وارد حساب کاربری شوید." }, { status: 401 });
    }

    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "اطلاعات سفارش نامعتبر است." }, { status: 400 });
    }

    const input = body as Record<string, unknown>;
    const addressId = typeof input.addressId === "string" ? input.addressId : "";
    const shippingId = typeof input.shippingId === "string" ? input.shippingId : "";

    if (!addressId || !shippingId || !Array.isArray(input.items) || !input.items.length) {
      return NextResponse.json({ error: "اطلاعات سفارش ناقص است." }, { status: 400 });
    }

    const quantities = new Map<string, number>();
    for (const item of input.items) {
      if (
        !item ||
        typeof item !== "object" ||
        typeof item.productId !== "string" ||
        !item.productId.trim() ||
        !Number.isSafeInteger(item.quantity) ||
        item.quantity < 1 ||
        item.quantity > 99
      ) {
        return NextResponse.json({ error: "تعداد یا شناسه محصول نامعتبر است." }, { status: 400 });
      }

      const nextQuantity = (quantities.get(item.productId) || 0) + item.quantity;
      if (!Number.isSafeInteger(nextQuantity) || nextQuantity > 99) {
        return NextResponse.json({ error: "تعداد محصول بیش از حد مجاز است." }, { status: 400 });
      }
      quantities.set(item.productId, nextQuantity);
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
      const totalAmount = subtotal.add(shippingAmount);
      const orderNumber = `EM-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

      const createdOrder = await tx.order.create({
        data: {
          orderNumber,
          userId: session.userId,
          shippingAddressId: address.id,
          subtotal,
          discountAmount: new Prisma.Decimal(0),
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
        const previousProduct = products.find(product => product.id === item.productId);
        if (!previousProduct) {
          throw new Error("اطلاعات موجودی محصول برای ثبت گردش انبار پیدا نشد.");
        }

        await tx.stockMovement.create({
          data: {
            productId: item.productId,
            actorId: session.userId,
            type: "OUT",
            quantity: item.quantity,
            previousStock: previousProduct.stock,
            newStock: previousProduct.stock - item.quantity,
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
