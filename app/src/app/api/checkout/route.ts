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

    const body = await request.json();
    const addressId = body.addressId;
    const shippingId = body.shippingId;

    if (!addressId || !shippingId || !Array.isArray(body.items) || !body.items.length) {
      return NextResponse.json({ error: "اطلاعات سفارش ناقص است." }, { status: 400 });
    }

    const quantities = new Map<string, number>();
    for (const item of body.items) {
      if (!item.productId || !Number.isInteger(item.quantity) || item.quantity < 1) {
        return NextResponse.json({ error: "تعداد یا شناسه محصول نامعتبر است." }, { status: 400 });
      }
      quantities.set(item.productId, (quantities.get(item.productId) || 0) + item.quantity);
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
          seller: { status: "APPROVED" },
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
          },
          data: { stock: { decrement: item.quantity } },
        });

        if (updated.count !== 1) {
          throw new Error("موجودی یکی از محصولات تغییر کرده است. دوباره تلاش کنید.");
        }
      }

      const shippingAmount = new Prisma.Decimal(shipping.price.toString());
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

      return createdOrder;
    });

    return NextResponse.json({
      success: true,
      message: "سفارش با موفقیت ثبت شد.",
      order,
    });
  } catch (error) {
    console.error("CHECKOUT_ERROR:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "ثبت سفارش ناموفق بود." },
      { status: 400 }
    );
  }
}
