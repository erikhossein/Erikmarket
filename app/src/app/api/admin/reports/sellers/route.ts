import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getAdminApiErrorStatus } from "@/lib/admin-api-errors.mjs";

const DAY_MS = 86_400_000;
const MAX_RANGE_DAYS = 366;
function parseDate(value: string | null): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? parsed : null;
}
const zero = new Prisma.Decimal(0);
const amount = (value: Prisma.Decimal | null | undefined) => (value ?? zero).toString();

export async function GET(request: Request) {
  try {
    await requirePermission("finance.view");
    const params = new URL(request.url).searchParams;
    const today = new Date();
    const toDefault = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    const fromDefault = new Date(toDefault.getTime() - 29 * DAY_MS);
    const from = params.has("from") ? parseDate(params.get("from")) : fromDefault;
    const to = params.has("to") ? parseDate(params.get("to")) : toDefault;
    if (!from || !to || from > to) {
      return NextResponse.json({ success: false, message: "بازه تاریخ نامعتبر است." }, { status: 400 });
    }
    const toExclusive = new Date(to.getTime() + DAY_MS);
    const days = Math.floor((toExclusive.getTime() - from.getTime()) / DAY_MS);
    if (days > MAX_RANGE_DAYS) {
      return NextResponse.json({ success: false, message: "بازه گزارش حداکثر ۳۶۶ روز است." }, { status: 400 });
    }

    const [sellers, earnings, refunds, payouts] = await Promise.all([
      prisma.sellerProfile.findMany({
        select: { id: true, storeName: true, status: true, commissionRate: true },
        orderBy: { storeName: "asc" },
      }),
      prisma.orderItem.groupBy({
        by: ["sellerId"],
        where: {
          order: {
            status: { in: ["DELIVERED", "REFUNDED"] },
            deliveredAt: { gte: from, lt: toExclusive },
            payments: { some: { status: "SUCCESS" } },
          },
        },
        _sum: { quantity: true, unitPrice: true, sellerAmount: true },
        _count: { _all: true },
      }),
      prisma.sellerRefund.groupBy({
        by: ["sellerId"],
        where: { createdAt: { gte: from, lt: toExclusive } },
        _sum: { amount: true },
      }),
      prisma.sellerPayout.groupBy({
        by: ["sellerId", "status"],
        where: {
          processedAt: { gte: from, lt: toExclusive },
          status: { in: ["APPROVED", "PAID", "REJECTED"] },
        },
        _sum: { amount: true },
        _count: { _all: true },
      }),
    ]);

    const earningsBySeller = new Map(earnings.map(row => [row.sellerId, row]));
    const refundsBySeller = new Map(refunds.map(row => [row.sellerId, row._sum.amount ?? zero]));
    const payoutsBySeller = new Map<string, { approved: Prisma.Decimal; paid: Prisma.Decimal; rejected: Prisma.Decimal }>();
    for (const row of payouts) {
      const current = payoutsBySeller.get(row.sellerId) ?? { approved: zero, paid: zero, rejected: zero };
      current[row.status.toLowerCase() as "approved" | "paid" | "rejected"] = row._sum.amount ?? zero;
      payoutsBySeller.set(row.sellerId, current);
    }
    const rows = sellers.map(seller => {
      const earned = earningsBySeller.get(seller.id);
      const refund = refundsBySeller.get(seller.id) ?? zero;
      const payout = payoutsBySeller.get(seller.id) ?? { approved: zero, paid: zero, rejected: zero };
      const gross = (earned?._sum.sellerAmount ?? zero);
      return {
        sellerId: seller.id,
        storeName: seller.storeName,
        status: seller.status,
        commissionRate: seller.commissionRate.toString(),
        deliveredOrderItems: earned?._count._all ?? 0,
        deliveredQuantity: earned?._sum.quantity ?? 0,
        sellerEarnings: gross.toString(),
        sellerRefunds: refund.toString(),
        netSellerEarnings: gross.sub(refund).toString(),
        approvedPayouts: payout.approved.toString(),
        paidPayouts: payout.paid.toString(),
        rejectedPayouts: payout.rejected.toString(),
      };
    });
    const totals = rows.reduce((acc, row) => ({
      deliveredOrderItems: acc.deliveredOrderItems + row.deliveredOrderItems,
      deliveredQuantity: acc.deliveredQuantity + row.deliveredQuantity,
      sellerEarnings: acc.sellerEarnings.add(row.sellerEarnings),
      sellerRefunds: acc.sellerRefunds.add(row.sellerRefunds),
      approvedPayouts: acc.approvedPayouts.add(row.approvedPayouts),
      paidPayouts: acc.paidPayouts.add(row.paidPayouts),
      rejectedPayouts: acc.rejectedPayouts.add(row.rejectedPayouts),
    }), {
      deliveredOrderItems: 0, deliveredQuantity: 0,
      sellerEarnings: zero, sellerRefunds: zero, approvedPayouts: zero, paidPayouts: zero, rejectedPayouts: zero,
    });

    return NextResponse.json({
      success: true,
      range: { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10), days },
      totals: {
        deliveredOrderItems: totals.deliveredOrderItems,
        deliveredQuantity: totals.deliveredQuantity,
        sellerEarnings: amount(totals.sellerEarnings),
        sellerRefunds: amount(totals.sellerRefunds),
        netSellerEarnings: amount(totals.sellerEarnings.sub(totals.sellerRefunds)),
        approvedPayouts: amount(totals.approvedPayouts),
        paidPayouts: amount(totals.paidPayouts),
        rejectedPayouts: amount(totals.rejectedPayouts),
      },
      sellers: rows,
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json(
      { success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : "تهیه گزارش مالی فروشندگان ناموفق بود" },
      { status, headers: { "Cache-Control": "private, no-store, max-age=0" } },
    );
  }
}
