import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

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
          where: { sellerId: seller.id },
          select: {
            id: true,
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

    return NextResponse.json({
      success: true,
      orders,
      total: orders.length,
    }, {
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    });
  } catch (error) {
    console.error("SELLER_ORDERS_GET:", error);
    return NextResponse.json({ success: false, message: "دریافت سفارش‌های فروشنده ناموفق بود." }, { status: 500 });
  }
}
