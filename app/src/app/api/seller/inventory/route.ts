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

    const [movements, products] = await Promise.all([
      prisma.stockMovement.findMany({
        where: { product: { sellerId: seller.id } },
        select: {
          id: true,
          type: true,
          quantity: true,
          previousStock: true,
          newStock: true,
          reason: true,
          note: true,
          createdAt: true,
          product: { select: { id: true, name: true, sku: true } },
          actor: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
      prisma.product.findMany({
        where: { sellerId: seller.id },
        select: { id: true, name: true, sku: true, stock: true, status: true },
        orderBy: { updatedAt: "desc" },
        take: 200,
      }),
    ]);

    return NextResponse.json({
      success: true,
      movements,
      products,
      totalMovements: movements.length,
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("SELLER_INVENTORY_HISTORY_GET:", error);
    return NextResponse.json({ success: false, message: "دریافت تاریخچه موجودی ناموفق بود." }, { status: 500 });
  }
}
