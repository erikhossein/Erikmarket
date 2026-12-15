import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getAdminApiErrorStatus } from "@/lib/admin-api-errors.mjs";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RANGE_DAYS = 366;
const TREND_LIMIT = 10000;

function parseDate(value: string | null): Date | null {
  if (!value || !/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

export async function GET(request: Request) {
  try {
    await requirePermission("orders.view");
    const params = new URL(request.url).searchParams;
    const now = new Date();
    const defaultTo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const defaultFrom = new Date(defaultTo.getTime() - 29 * DAY_MS);
    const from = params.has("from") ? parseDate(params.get("from")) : defaultFrom;
    const toDate = params.has("to") ? parseDate(params.get("to")) : defaultTo;

    if (!from || !toDate || from > toDate) {
      return NextResponse.json({ success: false, message: "بازه تاریخ نامعتبر است؛ تاریخ‌ها را به قالب صحیح وارد کنید." }, { status: 400 });
    }
    const toExclusive = new Date(toDate.getTime() + DAY_MS);
    const rangeDays = Math.floor((toExclusive.getTime() - from.getTime()) / DAY_MS);
    if (rangeDays > MAX_RANGE_DAYS) {
      return NextResponse.json({ success: false, message: "بازه گزارش حداکثر می‌تواند ۳۶۶ روز باشد." }, { status: 400 });
    }

    const where = { createdAt: { gte: from, lt: toExclusive } };
    const [totalOrders, statusGroups, delivered, trendOrders] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.groupBy({ by: ["status"], where, _count: { _all: true } }),
      prisma.order.aggregate({ where: { ...where, status: "DELIVERED" }, _count: { _all: true }, _sum: { totalAmount: true } }),
      prisma.order.findMany({
        where,
        select: { createdAt: true, status: true, totalAmount: true },
        orderBy: { createdAt: "asc" },
        take: TREND_LIMIT,
      }),
    ]);

    const statuses = Object.fromEntries(statusGroups.map(row => [row.status, row._count._all]));
    const daily = new Map<string, { orders: number; deliveredOrders: number; deliveredRevenue: number }>();
    for (let offset = 0; offset < rangeDays; offset += 1) {
      const key = new Date(from.getTime() + offset * DAY_MS).toISOString().slice(0, 10);
      daily.set(key, { orders: 0, deliveredOrders: 0, deliveredRevenue: 0 });
    }
    for (const order of trendOrders) {
      const key = order.createdAt.toISOString().slice(0, 10);
      const bucket = daily.get(key);
      if (!bucket) continue;
      bucket.orders += 1;
      if (order.status === "DELIVERED") {
        bucket.deliveredOrders += 1;
        bucket.deliveredRevenue += Number(order.totalAmount);
      }
    }

    return NextResponse.json({
      success: true,
      range: { from: from.toISOString().slice(0, 10), to: toDate.toISOString().slice(0, 10), days: rangeDays },
      summary: {
        totalOrders,
        deliveredOrders: delivered._count._all,
        deliveredRevenue: (delivered._sum.totalAmount ?? 0).toString(),
        pendingOrders: statuses.PENDING || 0,
        cancelledOrders: statuses.CANCELLED || 0,
        refundedOrders: statuses.REFUNDED || 0,
      },
      statuses,
      daily: [...daily.entries()].map(([date, values]) => ({ date, ...values })),
      trendTruncated: totalOrders > trendOrders.length,
      trendSampleSize: trendOrders.length,
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json(
      { success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : "تهیه گزارش فروش ناموفق بود" },
      { status, headers: { "Cache-Control": "private, no-store, max-age=0" } },
    );
  }
}
