import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";
import { readLimitedJsonObject } from "@/lib/read-limited-json.mjs";

export async function GET() {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json({ success: false, message: "ابتدا وارد حساب کاربری شوید." }, { status: 401 });
    }

    const seller = await prisma.sellerProfile.findFirst({
      where: {
        userId: session.userId,
        status: "APPROVED",
        user: { status: "ACTIVE" },
      },
      select: { id: true },
    });

    if (!seller) {
      return NextResponse.json({ success: false, message: "دسترسی فروشنده تأییدشده لازم است." }, { status: 403 });
    }

    const orders = await prisma.order.findMany({
      where: { items: { some: { sellerId: seller.id } } },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        createdAt: true,
        shippingMethod: true,
        shippingProvider: true,
        trackingCode: true,
        shippedAt: true,
        deliveredAt: true,
        shippingAddress: {
          select: {
            recipient: true,
            phone: true,
            province: true,
            city: true,
            postalCode: true,
            addressLine: true,
          },
        },
        payments: {
          select: { status: true, paidAt: true },
        },
        items: {
          select: {
            id: true,
            sellerId: true,
            productId: true,
            productName: true,
            quantity: true,
            unitPrice: true,
            sellerAmount: true,
            product: {
              select: {
                images: {
                  where: { isPrimary: true },
                  take: 1,
                  select: { url: true, altText: true },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    const safeOrders = orders.map((order) => {
      const sellerCanManage =
        order.items.length > 0 &&
        order.items.every((item) => item.sellerId === seller.id) &&
        ["CONFIRMED", "PROCESSING"].includes(order.status);

      return {
        ...order,
        // Do not expose the customer's full shipping address for mixed-seller
        // orders: sellers cannot fulfill or manage those shared order records.
        shippingAddress: sellerCanManage ? order.shippingAddress : null,
        sellerCanManage,
        items: order.items
          .filter((item) => item.sellerId === seller.id)
          .map(({ sellerId: _sellerId, ...item }) => item),
      };
    });

    return NextResponse.json({
      success: true,
      orders: safeOrders,
      total: safeOrders.length,
    }, {
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    });
  } catch (error) {
    console.error("SELLER_ORDERS_GET:", error);
    return NextResponse.json({ success: false, message: "دریافت سفارش‌های فروشنده ناموفق بود." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await getSession();
    if (!session?.userId) return NextResponse.json({ success: false, message: "ابتدا وارد حساب کاربری شوید." }, { status: 401 });
    const seller = await prisma.sellerProfile.findFirst({ where: { userId: session.userId, status: "APPROVED", user: { status: "ACTIVE" } }, select: { id: true } });
    if (!seller) return NextResponse.json({ success: false, message: "دسترسی فروشنده تأییدشده لازم است." }, { status: 403 });
    const body = await readLimitedJsonObject(request, 16 * 1024);
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ success: false, message: "اطلاعات درخواست نامعتبر است." }, { status: 400 });
    const input = body;
    const orderId = typeof input.orderId === "string" ? input.orderId : "";
    const status = typeof input.status === "string" ? input.status : "";
    const shippingProvider = typeof input.shippingProvider === "string" ? input.shippingProvider.trim() : "";
    const trackingCode = typeof input.trackingCode === "string" ? input.trackingCode.trim() : "";
    if (!orderId || !["PROCESSING", "SHIPPED"].includes(status)) return NextResponse.json({ success: false, message: "شناسه یا وضعیت سفارش معتبر نیست." }, { status: 400 });
    if (shippingProvider.length > 100 || trackingCode.length > 100) return NextResponse.json({ success: false, message: "اطلاعات ارسال بیش از حد طولانی است." }, { status: 400 });
    const updated = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({ where: { id: orderId, items: { some: { sellerId: seller.id } } }, select: { id: true, status: true, items: { select: { sellerId: true } } } });
      if (!order) throw new Error("ORDER_NOT_FOUND");
      if (!order.items.length || order.items.some((item) => item.sellerId !== seller.id)) throw new Error("MIXED_SELLER_ORDER");
      const expectedStatus = status === "PROCESSING" ? "CONFIRMED" : "PROCESSING";
      if (order.status !== expectedStatus) throw new Error("INVALID_ORDER_TRANSITION");
      const changed = await tx.order.updateMany({ where: { id: orderId, status: expectedStatus }, data: { status: status as "PROCESSING" | "SHIPPED", ...(status === "SHIPPED" ? { shippingProvider: shippingProvider || null, trackingCode: trackingCode || null, shippedAt: new Date() } : {}) } });
      if (changed.count !== 1) throw new Error("INVALID_ORDER_TRANSITION");
      const updatedOrder = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        select: { id: true, orderNumber: true, userId: true, status: true, shippingProvider: true, trackingCode: true, shippedAt: true },
      });
      await tx.notification.create({
        data: {
          userId: updatedOrder.userId,
          title: status === "SHIPPED" ? "سفارش شما ارسال شد" : "سفارش شما در حال آماده‌سازی است",
          body: "وضعیت سفارش " + updatedOrder.orderNumber + " توسط فروشنده به‌روزرسانی شد.",
          href: "/account/orders",
        },
      });
      return updatedOrder;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ success: true, message: "وضعیت سفارش به‌روزرسانی شد.", order: updated });
  } catch (error) {
    if (error instanceof Error && error.message === "ORDER_NOT_FOUND") return NextResponse.json({ success: false, message: "سفارش متعلق به فروشگاه شما نیست یا پیدا نشد." }, { status: 404 });
    if (error instanceof Error && error.message === "MIXED_SELLER_ORDER") return NextResponse.json({ success: false, message: "این سفارش چندفروشنده‌ای است و تغییر وضعیت آن باید توسط مدیر انجام شود." }, { status: 409 });
    if (error instanceof Error && error.message === "INVALID_ORDER_TRANSITION") return NextResponse.json({ success: false, message: "این تغییر وضعیت مجاز نیست یا سفارش هم‌زمان تغییر کرده است." }, { status: 409 });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ success: false, message: "سفارش هم‌زمان تغییر کرده است؛ دوباره تلاش کنید." }, { status: 409 });
    console.error("SELLER_ORDERS_PATCH:", error);
    return NextResponse.json({ success: false, message: "به‌روزرسانی سفارش ناموفق بود." }, { status: 500 });
  }
}
