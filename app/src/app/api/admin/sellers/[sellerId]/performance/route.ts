import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";

type RouteContext = { params: Promise<{ sellerId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requirePermission("sellers.view");
    const { sellerId } = await context.params;
    if (!sellerId || sellerId.length > 128) {
      return NextResponse.json({ success: false, message: "شناسه فروشنده نامعتبر است" }, { status: 400 });
    }

    const seller = await prisma.sellerProfile.findUnique({
      where: { id: sellerId },
      select: { id: true, storeName: true, commissionRate: true }
    });
    if (!seller) {
      return NextResponse.json({ success: false, message: "فروشنده پیدا نشد" }, { status: 404 });
    }

    const [items, payouts] = await Promise.all([
      prisma.orderItem.findMany({
        where: {
          sellerId,
          order: { status: { notIn: ["CANCELLED", "REFUNDED"] } }
        },
        select: {
          orderId: true,
          quantity: true,
          unitPrice: true,
          commissionRate: true,
          sellerAmount: true,
          order: { select: { status: true, createdAt: true } }
        }
      }),
      prisma.sellerPayout.groupBy({
        by: ["status"],
        where: { sellerId },
        _sum: { amount: true },
        _count: { _all: true }
      })
    ]);

    const uniqueOrders = new Set(items.map(item => item.orderId));
    const grossSales = items.reduce((sum, item) => sum + Number(item.unitPrice) * item.quantity, 0);
    const sellerEarnings = items.reduce((sum, item) => sum + Number(item.sellerAmount), 0);
    const commissionTotal = items.reduce((sum, item) => {
      return sum + Number(item.unitPrice) * item.quantity - Number(item.sellerAmount);
    }, 0);
    const quantitySold = items.reduce((sum, item) => sum + item.quantity, 0);
    const orderStatuses = items.reduce<Record<string, number>>((acc, item) => {
      acc[item.order.status] = (acc[item.order.status] || 0) + 1;
      return acc;
    }, {});
    const payoutSummary = payouts.map(item => ({
      status: item.status,
      amount: Number(item._sum.amount || 0),
      count: item._count._all
    }));

    return NextResponse.json({
      success: true,
      seller: { id: seller.id, storeName: seller.storeName },
      metrics: {
        orderCount: uniqueOrders.size,
        itemCount: items.length,
        quantitySold,
        grossSales,
        commissionTotal,
        sellerEarnings,
        averageOrderValue: uniqueOrders.size ? grossSales / uniqueOrders.size : 0,
        orderStatuses,
        payouts: payoutSummary
      }
    });
  } catch (error) {
    console.error("ADMIN_SELLER_PERFORMANCE_GET:", error);
    return NextResponse.json({ success: false, message: "دریافت عملکرد فروشنده ناموفق بود" }, { status: 403 });
  }
}
