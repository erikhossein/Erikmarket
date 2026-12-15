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
        sellerShipments: {
          where: { sellerId: seller.id },
          take: 1,
          select: { id: true, status: true, shippingProvider: true, trackingCode: true, shippedAt: true, deliveredAt: true },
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
        order.items.some((item) => item.sellerId === seller.id) &&
        order.payments.some((payment) => payment.status === "SUCCESS") &&
        !["PENDING", "CANCELLED", "REFUNDED"].includes(order.status);

      return {
        ...order,
        shippingAddress: sellerCanManage ? order.shippingAddress : null,
        sellerCanManage,
        sellerShipment: order.sellerShipments[0] ?? null,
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
    const seller = await prisma.sellerProfile.findFirst({
      where: { userId: session.userId, status: "APPROVED", user: { status: "ACTIVE" } },
      select: { id: true, storeName: true },
    });
    if (!seller) return NextResponse.json({ success: false, message: "دسترسی فروشنده تأییدشده لازم است." }, { status: 403 });
    const body = await readLimitedJsonObject(request, 16 * 1024);
    if (!body) return NextResponse.json({ success: false, message: "اطلاعات درخواست نامعتبر است." }, { status: 400 });

    const orderId = typeof body.orderId === "string" ? body.orderId : "";
    const status = typeof body.status === "string" ? body.status : "";
    const shippingProvider = typeof body.shippingProvider === "string" ? body.shippingProvider.trim() : "";
    const trackingCode = typeof body.trackingCode === "string" ? body.trackingCode.trim() : "";
    if (!orderId || !["PROCESSING", "SHIPPED"].includes(status)) return NextResponse.json({ success: false, message: "شناسه یا وضعیت مرسوله معتبر نیست." }, { status: 400 });
    if (shippingProvider.length > 100 || trackingCode.length > 100) return NextResponse.json({ success: false, message: "اطلاعات ارسال بیش از حد طولانی است." }, { status: 400 });
    if (status === "SHIPPED" && (!shippingProvider || !trackingCode)) return NextResponse.json({ success: false, message: "ثبت شرکت حمل و کد رهگیری برای ارسال الزامی است." }, { status: 400 });

    const updated = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, items: { some: { sellerId: seller.id } } },
        select: {
          id: true, orderNumber: true, userId: true, status: true,
          payments: { where: { status: "SUCCESS" }, select: { id: true }, take: 1 },
        },
      });
      if (!order) throw new Error("ORDER_NOT_FOUND");
      if (!order.payments.length || ["PENDING", "CANCELLED", "REFUNDED"].includes(order.status)) throw new Error("ORDER_NOT_FULFILLABLE");

      const current = await tx.sellerShipment.findUnique({
        where: { orderId_sellerId: { orderId, sellerId: seller.id } },
        select: { id: true, status: true },
      });

      if (status === "PROCESSING") {
        if (current && current.status !== "PROCESSING") throw new Error("INVALID_SHIPMENT_TRANSITION");
        const shipment = await tx.sellerShipment.upsert({
          where: { orderId_sellerId: { orderId, sellerId: seller.id } },
          create: { orderId, sellerId: seller.id, status: "PROCESSING" },
          update: {},
          select: { id: true, status: true, shippingProvider: true, trackingCode: true, shippedAt: true },
        });
        return shipment;
      }

      if (!current || current.status !== "PROCESSING") throw new Error("INVALID_SHIPMENT_TRANSITION");
      const changed = await tx.sellerShipment.updateMany({
        where: { id: current.id, sellerId: seller.id, status: "PROCESSING" },
        data: { status: "SHIPPED", shippingProvider, trackingCode, shippedAt: new Date() },
      });
      if (changed.count !== 1) throw new Error("INVALID_SHIPMENT_TRANSITION");
      const shipment = await tx.sellerShipment.findUniqueOrThrow({
        where: { id: current.id },
        select: { id: true, status: true, shippingProvider: true, trackingCode: true, shippedAt: true },
      });
      await tx.notification.create({
        data: {
          userId: order.userId,
          title: "مرسوله بخشی از سفارش شما ارسال شد",
          body: "فروشگاه «" + seller.storeName + "» سفارش " + order.orderNumber + " را ارسال کرد. کد رهگیری: " + trackingCode,
          href: "/account/orders",
        },
      });
      return shipment;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({ success: true, message: status === "SHIPPED" ? "مرسوله فروشگاه شما ثبت و ارسال شد." : "آماده‌سازی مرسوله آغاز شد.", shipment: updated });
  } catch (error) {
    if (error instanceof Error && error.message === "ORDER_NOT_FOUND") return NextResponse.json({ success: false, message: "سفارشی با کالای متعلق به فروشگاه شما پیدا نشد." }, { status: 404 });
    if (error instanceof Error && error.message === "ORDER_NOT_FULFILLABLE") return NextResponse.json({ success: false, message: "سفارش پرداخت نشده یا در وضعیت قابل ارسال نیست." }, { status: 409 });
    if (error instanceof Error && error.message === "INVALID_SHIPMENT_TRANSITION") return NextResponse.json({ success: false, message: "تغییر وضعیت مرسوله مجاز نیست یا قبلاً ثبت شده است." }, { status: 409 });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ success: false, message: "مرسوله هم‌زمان تغییر کرده است؛ دوباره تلاش کنید." }, { status: 409 });
    console.error("SELLER_ORDERS_PATCH:", error);
    return NextResponse.json({ success: false, message: "به‌روزرسانی مرسوله ناموفق بود." }, { status: 500 });
  }
}
