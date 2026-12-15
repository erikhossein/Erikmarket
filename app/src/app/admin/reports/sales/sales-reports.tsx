"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type Report = {
  range: { from: string; to: string; days: number };
  summary: { totalOrders: number; deliveredOrders: number; deliveredRevenue: string; pendingOrders: number; cancelledOrders: number; refundedOrders: number };
  statuses: Record<string, number>;
  daily: Array<{ date: string; orders: number; deliveredOrders: number; deliveredRevenue: string }>;
  trendTruncated: boolean;
  trendSampleSize: number;
};

const faNumber = new Intl.NumberFormat("fa-IR");
const money = (value: string | number) => faNumber.format(Number(value || 0));
const statusLabels: Record<string, string> = {
  PENDING: "در انتظار پرداخت/تأیید",
  CONFIRMED: "تأییدشده",
  PROCESSING: "در حال آماده‌سازی",
  SHIPPED: "ارسال‌شده",
  DELIVERED: "تحویل‌شده",
  CANCELLED: "لغوشده",
  REFUNDED: "مرجوع/بازپرداخت‌شده",
};

function utcDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

export default function SalesReports() {
  const [to, setTo] = useState(() => utcDate(new Date()));
  const [from, setFrom] = useState(() => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - 29);
    return utcDate(date);
  });
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ from, to });
      const response = await fetch(`/api/admin/reports/sales?${params}`, { credentials: "include", cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "دریافت گزارش ناموفق بود");
      setReport(result);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "خطا در دریافت گزارش");
      setReport(null);
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => { void load(); }, [load]);

  const maxOrders = useMemo(() => Math.max(1, ...((report?.daily || []).map(day => day.orders))), [report]);
  const statusEntries = useMemo(() => Object.entries(report?.statuses || {}).sort((a, b) => b[1] - a[1]), [report]);

  return (
    <section dir="rtl" className="space-y-6">
      <header>
        <p className="text-sm font-bold text-rose-700">گزارش‌گیری و تحلیل فروش</p>
        <h1 className="mt-1 text-2xl font-black text-slate-900">گزارش فروش و سفارش‌ها</h1>
        <p className="mt-2 text-sm text-slate-500">آمار سفارش‌ها و مبالغ سفارش‌های تحویل‌شده در بازه انتخابی.</p>
      </header>

      <form className="grid gap-3 rounded-2xl border bg-white p-4 sm:grid-cols-[1fr_1fr_auto]" onSubmit={event => { event.preventDefault(); void load(); }}>
        <label className="space-y-1 text-xs font-bold text-slate-600">از تاریخ
          <input required type="date" value={from} max={to} onChange={event => setFrom(event.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" />
        </label>
        <label className="space-y-1 text-xs font-bold text-slate-600">تا تاریخ
          <input required type="date" value={to} min={from} onChange={event => setTo(event.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" />
        </label>
        <button type="submit" disabled={loading || !from || !to || from > to} className="self-end rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{loading ? "در حال دریافت..." : "اعمال بازه"}</button>
      </form>

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
      {loading && !report && <div className="rounded-2xl border bg-white p-8 text-center text-sm text-slate-500">در حال آماده‌سازی گزارش...</div>}

      {report && <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="کل سفارش‌های ثبت‌شده" value={money(report.summary.totalOrders)} detail="در بازه انتخاب‌شده" />
          <Metric label="سفارش‌های تحویل‌شده" value={money(report.summary.deliveredOrders)} detail="وضعیت نهایی تحویل" />
          <Metric label="مبلغ سفارش‌های تحویل‌شده" value={money(report.summary.deliveredRevenue)} detail="تومان؛ فروش ناخالص تحویل‌شده" />
          <Metric label="سفارش‌های در انتظار" value={money(report.summary.pendingOrders)} detail="نیازمند پیگیری" />
        </div>

        <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
          <section className="rounded-2xl border bg-white p-4 sm:p-5">
            <h2 className="font-black">روند روزانه سفارش‌ها</h2>
            <p className="mt-1 text-xs text-slate-500">تعداد کل سفارش‌های ایجادشده در هر روز</p>
            <div className="mt-6 flex h-48 items-end gap-1 overflow-x-auto pb-2">
              {report.daily.map(day => <div key={day.date} title={`${day.date}: ${day.orders} سفارش`} className="flex h-full min-w-2 flex-1 flex-col justify-end">
                <div className="w-full rounded-t-md bg-rose-500" style={{ height: `${Math.max(day.orders ? 4 : 0, day.orders / maxOrders * 100)}%` }} />
              </div>)}
            </div>
            <div className="mt-2 flex justify-between text-[10px] text-slate-400"><span>{report.range.from}</span><span>{report.range.to}</span></div>
          </section>

          <section className="rounded-2xl border bg-white p-4 sm:p-5">
            <h2 className="font-black">تفکیک وضعیت سفارش‌ها</h2>
            <div className="mt-4 space-y-3">
              {statusEntries.length ? statusEntries.map(([status, count]) => <div key={status} className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2 last:border-0">
                <span className="text-sm text-slate-600">{statusLabels[status] || status}</span>
                <span className="font-black tabular-nums">{money(count)}</span>
              </div>) : <p className="text-sm text-slate-500">سفارشی در این بازه ثبت نشده است.</p>}
            </div>
          </section>
        </div>

        <section className="rounded-2xl border bg-white p-4 sm:p-5">
          <h2 className="font-black">خلاصه پیگیری</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-amber-50 p-4"><p className="text-xs text-amber-800">سفارش‌های لغوشده</p><p className="mt-2 text-xl font-black text-amber-950">{money(report.summary.cancelledOrders)}</p></div>
            <div className="rounded-xl bg-sky-50 p-4"><p className="text-xs text-sky-800">سفارش‌های بازپرداخت‌شده</p><p className="mt-2 text-xl font-black text-sky-950">{money(report.summary.refundedOrders)}</p></div>
          </div>
          {report.trendTruncated && <p className="mt-4 text-xs leading-6 text-amber-700">برای نمودار روزانه فقط {money(report.trendSampleSize)} سفارش نخست پردازش شده است؛ شمار کل و مبالغ خلاصه از پایگاه داده به‌صورت کامل محاسبه شده‌اند.</p>}
          <p className="mt-4 text-xs leading-6 text-slate-400">مبلغ تحویل‌شده بر اساس totalAmount سفارش‌های دارای وضعیت تحویل‌شده محاسبه شده و معادل تسویه بانکی یا سود خالص پلتفرم نیست.</p>
        </section>
      </>}
    </section>
  );
}

function Metric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <div className="rounded-2xl border bg-white p-4 shadow-sm"><p className="text-xs text-slate-500">{label}</p><p className="mt-2 break-words text-2xl font-black text-slate-900">{value}</p><p className="mt-1 text-xs text-slate-400">{detail}</p></div>;
}
