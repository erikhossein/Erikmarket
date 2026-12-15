import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const session = await getSession();
    if (!session?.userId) return NextResponse.json({ success: false, message: "ابتدا وارد حساب کاربری شوید." }, { status: 401 });

    const seller = await prisma.sellerProfile.findFirst({
      where: { userId: session.userId, status: "APPROVED", user: { status: "ACTIVE" } },
      select: { id: true },
    });
    if (!seller) return NextResponse.json({ success: false, message: "دسترسی فروشنده تأییدشده لازم است." }, { status: 403 });

    const requests = await prisma.returnRequest.findMany({
      where: { items: { some: { orderItem: { sellerId: seller.id } } } },
      select: {
        id: true,
        reason: true,
        description: true,
        status: true,
        adminNote: true,
        createdAt: true,
        updatedAt: true,
        order: { select: { orderNumber: true } },
        items: {
          where: { orderItem: { sellerId: seller.id } },
          select: {
            id: true,
            quantity: true,
            orderItem: { select: { productName: true, quantity: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return NextResponse.json({
      success: true,
      requests: requests.map((request) => ({
        id: request.id,
        reason: request.reason,
        description: request.description,
        status: request.status,
        adminNote: request.adminNote,
        createdAt: request.createdAt,
        updatedAt: request.updatedAt,
        orderNumber: request.order.orderNumber,
        items: request.items.map((item) => ({
          id: item.id,
          productName: item.orderItem.productName,
          quantity: item.quantity,
          purchasedQuantity: item.orderItem.quantity,
        })),
      })),
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("SELLER_RETURNS_GET:", error);
    return NextResponse.json({ success: false, message: "دریافت درخواست‌های مرجوعی ناموفق بود." }, { status: 500 });
  }
}
