"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Metrics = {
  orderCount: number;
  itemCount: number;
  quantitySold: number;
  grossSales: string;
  sellerEarnings: string;
  commissionTotal: string;
  recentOrderCount: number;
  recentGrossSales: string;
  recentSellerEarnings: string;
  productCounts: Record<string, number>;
  reviewCount: number;
  averageRating: number;
  unansweredQuestions: number;
  returnRequestCount: number;
  refundedAmount: string;
  payouts: Record<string, { amount: string; count: number }>;
};

const money = (value: string | number) => `${Number(value || 0).toLocaleString("fa-IR")} تومان`;
const productLabels: Record<string, string> = {
  DRAFT: "پیش‌نویس",
  PENDING_REVIEW: "در انتظار تأیید",
  APPROVED: "تأییدشده",
  REJECTED: "ردشده",
  ARCHIVED: "بایگانی‌شده",
};
const payoutLabels: Record<string, string> = {
  PENDING: "در انتظار بررسی",
  APPROVED: "تأییدشده",
  PAID: "پرداخت‌شده",
  REJECTED: "ردشده",
};

export default function SellerPerformancePage() {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [storeName, setStoreName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/seller/performance", { credentials: "include", cache: "no-store" });
      const data = await response.json();
      if (response.status === 401) {
        window.location.href = "/login";
        return;
      }
      if (!response.ok || !data.success) throw new Error(data.message || "دریافت گزارش عملکرد ناموفق بود.");
      setMetrics(data.metrics);
      setStoreName(data.seller?.storeName || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در دریافت گزارش عملکرد");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return (
    <main dir="rtl" className="min-h-screen bg-slate-50 px-3 py-6 text-slate-900 sm:px-4 sm:py-9">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/account/seller" className="text-sm font-semibold text-rose-700 hover:underline">← بازگشت به پنل فروشنده</Link>
            <h1 className="mt-3 text-2xl font-black">گزارش عملکرد فروشگاه</h1>
            <p className="mt-2 text-sm text-slate-500">{storeName ? `گزارش آماری ${storeName}` : "آمار فروش، درآمد و وضعیت محصولات شما"}</p>
          </div>
          <button type="button" onClick={() => void load()} className="min-h-11 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold">به‌روزرسانی</button>
        </header>

        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
        {loading ? <div role="status" className="rounded-2xl border bg-white p-12 text-center text-slate-500">در حال دریافت گزارش...</div> : !metrics ? (
          <div className="rounded-2xl border bg-white p-10 text-center text-slate-500">اطلاعاتی برای نمایش وجود ندارد.</div>
        ) : (
          <>
            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="شاخص‌های اصلی فروشگاه">
              <article className="rounded-2xl border bg-white p-4"><div className="text-sm text-slate-500">کل سفارش‌های معتبر</div><div className="mt-2 text-2xl font-black">{metrics.orderCount.toLocaleString("fa-IR")}</div></article>
              <article className="rounded-2xl border bg-white p-4"><div className="text-sm text-slate-500">تعداد کالای فروخته‌شده</div><div className="mt-2 text-2xl font-black">{metrics.quantitySold.toLocaleString("fa-IR")}</div></article>
              <article className="rounded-2xl border bg-white p-4"><div className="text-sm text-slate-500">فروش ناخالص</div><div className="mt-2 text-xl font-black">{money(metrics.grossSales)}</div></article>
              <article className="rounded-2xl border bg-white p-4"><div className="text-sm text-slate-500">سهم فروشنده قبل از بازپرداخت</div><div className="mt-2 text-xl font-black text-emerald-700">{money(metrics.sellerEarnings)}</div></article>
            </section>

            <section className="rounded-2xl border bg-white p-5">
              <h2 className="font-black">عملکرد ۳۰ روز اخیر</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-slate-50 p-4"><div className="text-sm text-slate-500">سفارش‌ها</div><div className="mt-2 text-xl font-black">{metrics.recentOrderCount.toLocaleString("fa-IR")}</div></div>
                <div className="rounded-xl bg-slate-50 p-4"><div className="text-sm text-slate-500">فروش ناخالص</div><div className="mt-2 text-lg font-black">{money(metrics.recentGrossSales)}</div></div>
                <div className="rounded-xl bg-slate-50 p-4"><div className="text-sm text-slate-500">سهم فروشنده</div><div className="mt-2 text-lg font-black">{money(metrics.recentSellerEarnings)}</div></div>
              </div>
            </section>

            <section className="grid gap-4 md:grid-cols-2">
              <article className="rounded-2xl border bg-white p-5">
                <h2 className="font-black">وضعیت محصولات</h2>
                <div className="mt-3 divide-y">
                  {Object.entries(metrics.productCounts).map(([status, count]) => <div key={status} className="flex justify-between gap-3 py-3 text-sm"><span>{productLabels[status] || status}</span><b>{count.toLocaleString("fa-IR")}</b></div>)}
                  {Object.keys(metrics.productCounts).length === 0 && <p className="py-3 text-sm text-slate-500">محصولی ثبت نشده است.</p>}
                </div>
              </article>
              <article className="rounded-2xl border bg-white p-5">
                <h2 className="font-black">تعامل مشتریان</h2>
                <div className="mt-3 divide-y">
                  <div className="flex justify-between py-3 text-sm"><span>تعداد دیدگاه محصولات</span><b>{metrics.reviewCount.toLocaleString("fa-IR")}</b></div>
                  <div className="flex justify-between py-3 text-sm"><span>میانگین امتیاز</span><b>{metrics.averageRating ? metrics.averageRating.toLocaleString("fa-IR", { maximumFractionDigits: 2 }) + " از ۵" : "بدون امتیاز"}</b></div>
                  <div className="flex justify-between py-3 text-sm"><span>پرسش‌های بی‌پاسخ</span><b>{metrics.unansweredQuestions.toLocaleString("fa-IR")}</b></div>
                  <div className="flex justify-between py-3 text-sm"><span>درخواست‌های مرجوعی</span><b>{metrics.returnRequestCount.toLocaleString("fa-IR")}</b></div>
                </div>
              </article>
            </section>

            <section className="rounded-2xl border bg-white p-5">
              <h2 className="font-black">وضعیت تسویه‌ها</h2>
              <div className="mt-3 divide-y">
                {Object.entries(metrics.payouts).map(([status, payout]) => <div key={status} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span>{payoutLabels[status] || status} ({payout.count.toLocaleString("fa-IR")})</span><b>{money(payout.amount)}</b></div>)}
                {Object.keys(metrics.payouts).length === 0 && <p className="py-3 text-sm text-slate-500">درخواستی برای تسویه ثبت نشده است.</p>}
                <div className="flex justify-between gap-3 py-3 text-sm"><span>مجموع بازپرداخت ثبت‌شده</span><b>{money(metrics.refundedAmount)}</b></div>
              </div>
              <p className="mt-3 text-xs leading-6 text-slate-500">این گزارش آماری است؛ مبلغ قابل برداشت نهایی در بخش امور مالی و تسویه نمایش داده می‌شود.</p>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
