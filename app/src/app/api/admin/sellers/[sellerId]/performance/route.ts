import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getAdminApiErrorStatus } from "@/lib/admin-api-errors.mjs";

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

    const [items, payouts, refunds] = await Promise.all([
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
      }),
      prisma.sellerRefund.aggregate({
        where: { sellerId },
        _sum: { amount: true }
      })
    ]);

    const uniqueOrders = new Set(items.map(item => item.orderId));
    const zero = new Prisma.Decimal(0);
    const grossSales = items.reduce(
      (sum, item) => sum.add(new Prisma.Decimal(item.unitPrice.toString()).mul(item.quantity)),
      zero
    );
    const sellerEarnings = items.reduce(
      (sum, item) => sum.add(new Prisma.Decimal(item.sellerAmount.toString())),
      zero
    );
    const sellerRefunded = refunds._sum.amount ?? zero;
    const netSellerEarnings = sellerEarnings.sub(sellerRefunded);
    const commissionTotal = grossSales.sub(sellerEarnings);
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
        grossSales: grossSales.toString(),
        commissionTotal: commissionTotal.toString(),
        sellerEarnings: sellerEarnings.toString(),
        sellerRefunded: sellerRefunded.toString(),
        netSellerEarnings: netSellerEarnings.toString(),
        averageOrderValue: uniqueOrders.size ? grossSales.div(uniqueOrders.size).toString() : "0",
        orderStatuses,
        payouts: payoutSummary
      }
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("ADMIN_SELLER_PERFORMANCE_GET:", error);
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : status === 404 ? "فروشنده پیدا نشد" : "دریافت عملکرد فروشنده ناموفق بود" }, { status });
  }
}
