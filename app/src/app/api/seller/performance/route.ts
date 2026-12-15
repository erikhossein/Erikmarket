import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const session = await getSession();
    if (!session?.userId) return NextResponse.json({ success: false, message: "ابتدا وارد حساب کاربری شوید." }, { status: 401 });

    const seller = await prisma.sellerProfile.findFirst({
      where: { userId: session.userId, status: "APPROVED", user: { status: "ACTIVE" } },
      select: { id: true, storeName: true, commissionRate: true },
    });
    if (!seller) return NextResponse.json({ success: false, message: "دسترسی فروشنده تأییدشده لازم است." }, { status: 403 });

    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const validOrderItemWhere: Prisma.OrderItemWhereInput = {
      sellerId: seller.id,
      order: {
        status: { notIn: ["CANCELLED", "REFUNDED"] },
        payments: { some: { status: "SUCCESS" } },
      },
    };

    const [allItems, recentItems, productStatuses, reviewStats, unansweredQuestions, returnCount, payouts, refunds] = await Promise.all([
      prisma.orderItem.findMany({
        where: validOrderItemWhere,
        select: { orderId: true, quantity: true, unitPrice: true, sellerAmount: true, order: { select: { status: true } } },
      }),
      prisma.orderItem.findMany({
        where: { ...validOrderItemWhere, createdAt: { gte: since } },
        select: { orderId: true, quantity: true, unitPrice: true, sellerAmount: true },
      }),
      prisma.product.groupBy({ by: ["status"], where: { sellerId: seller.id }, _count: { _all: true } }),
      prisma.productReview.aggregate({
        where: { product: { sellerId: seller.id, status: "APPROVED" } },
        _avg: { rating: true },
        _count: { _all: true },
      }),
      prisma.productQuestion.count({ where: { sellerId: seller.id, answer: null } }),
      prisma.returnRequest.count({ where: { items: { some: { orderItem: { sellerId: seller.id } } } } }),
      prisma.sellerPayout.groupBy({ by: ["status"], where: { sellerId: seller.id }, _sum: { amount: true }, _count: { _all: true } }),
      prisma.sellerRefund.aggregate({ where: { sellerId: seller.id }, _sum: { amount: true } }),
    ]);

    const zero = new Prisma.Decimal(0);
    const gross = (items: { unitPrice: Prisma.Decimal; quantity: number }[]) => items.reduce(
      (sum, item) => sum.add(new Prisma.Decimal(item.unitPrice.toString()).mul(item.quantity)), zero,
    );
    const earnings = (items: { sellerAmount: Prisma.Decimal }[]) => items.reduce(
      (sum, item) => sum.add(new Prisma.Decimal(item.sellerAmount.toString())), zero,
    );
    const orderCount = new Set(allItems.map((item) => item.orderId)).size;
    const recentOrderCount = new Set(recentItems.map((item) => item.orderId)).size;
    const productCounts = Object.fromEntries(productStatuses.map((item) => [item.status, item._count._all]));
    const payoutSummary = Object.fromEntries(payouts.map((item) => [item.status, {
      amount: (item._sum.amount ?? zero).toString(),
      count: item._count._all,
    }]));

    return NextResponse.json({
      success: true,
      seller: { storeName: seller.storeName },
      period: { days: 30, since: since.toISOString() },
      metrics: {
        orderCount,
        itemCount: allItems.length,
        quantitySold: allItems.reduce((sum, item) => sum + item.quantity, 0),
        grossSales: gross(allItems).toString(),
        sellerEarnings: earnings(allItems).toString(),
        commissionTotal: gross(allItems).sub(earnings(allItems)).toString(),
        recentOrderCount,
        recentGrossSales: gross(recentItems).toString(),
        recentSellerEarnings: earnings(recentItems).toString(),
        productCounts,
        reviewCount: reviewStats._count._all,
        averageRating: reviewStats._avg.rating ?? 0,
        unansweredQuestions,
        returnRequestCount: returnCount,
        refundedAmount: (refunds._sum.amount ?? zero).toString(),
        payouts: payoutSummary,
      },
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("SELLER_PERFORMANCE_GET:", error);
    return NextResponse.json({ success: false, message: "دریافت گزارش عملکرد فروشگاه ناموفق بود." }, { status: 500 });
  }
}
