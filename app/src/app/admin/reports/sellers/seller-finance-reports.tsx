"use client";

import { useEffect, useMemo, useState } from "react";

type SellerRow = {
  sellerId: string; storeName: string; status: string; commissionRate: string;
  deliveredOrderItems: number; deliveredQuantity: number; sellerEarnings: string;
  sellerRefunds: string; netSellerEarnings: string; approvedPayouts: string;
  paidPayouts: string; rejectedPayouts: string;
};
type Report = { range: { from: string; to: string; days: number }; totals: Record<string, string | number>; sellers: SellerRow[] };
const fmt = new Intl.NumberFormat("fa-IR");
const money = (value: string | number) => fmt.format(Number(value || 0)) + " تومان";
const labels: Record<string, string> = { APPROVED: "تأییدشده", PAID: "پرداخت‌شده", REJECTED: "ردشده" };

export default function SellerFinanceReports() {
  const [report, setReport] = useState<Report | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function load(start = from, end = to) {
    setLoading(true); setError("");
    try {
      const query = new URLSearchParams();
      if (start) query.set("from", start);
      if (end) query.set("to", end);
      const response = await fetch("/api/admin/reports/sellers?" + query.toString(), { cache: "no-store", credentials: "include" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "دریافت گزارش ناموفق بود");
      setReport(result); setFrom(result.range.from); setTo(result.range.to);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "خطا در دریافت گزارش"); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load("", ""); }, []);

  const filtered = useMemo(() => (report?.sellers || []).filter(s => s.storeName.toLowerCase().includes(search.trim().toLowerCase())), [report, search]);
  function exportCsv() {
    if (!report) return;
    const rows = [
      ["فروشگاه", "وضعیت", "کمیسیون", "تعداد ردیف کالای تحویل‌شده", "تعداد واحد", "سهم فروشنده", "بازپرداخت", "درآمد خالص کالا", "تسویه تأییدشده", "تسویه پرداخت‌شده", "تسویه ردشده"],
      ...filtered.map(s => [s.storeName, s.status, s.commissionRate, s.deliveredOrderItems, s.deliveredQuantity, s.sellerEarnings, s.sellerRefunds, s.netSellerEarnings, s.approvedPayouts, s.paidPayouts, s.rejectedPayouts].map(String))
    ];
    const csv = "\uFEFF" + rows.map(row => row.map(v => '"' + v.replaceAll('"', '""') + '"').join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "eriksport-seller-finance-report.csv"; anchor.click(); URL.revokeObjectURL(url);
  }
  const metrics = report?.totals;
  return <section dir="rtl" className="space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm font-bold text-rose-700">گزارش‌های مالی</p><h1 className="mt-1 text-2xl font-black">عملکرد مالی فروشندگان</h1><p className="mt-2 text-sm text-slate-500">مبالغ بر پایه کالاهای تحویل‌شده با پرداخت موفق و بازپرداخت‌های ثبت‌شده در بازه انتخابی.</p></div><button onClick={exportCsv} disabled={!report} className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">خروجی CSV</button></header>
    <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]"><label className="text-xs text-slate-600">از تاریخ<input type="date" value={from} onChange={e => setFrom(e.target.value)} className="mt-1 block w-full rounded-xl border bg-white p-3 text-sm"/></label><label className="text-xs text-slate-600">تا تاریخ<input type="date" value={to} onChange={e => setTo(e.target.value)} className="mt-1 block w-full rounded-xl border bg-white p-3 text-sm"/></label><button onClick={() => void load()} disabled={loading} className="self-end rounded-xl bg-rose-600 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">اعمال بازه</button></div>
    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
    {loading && !report && <p className="rounded-xl border bg-white p-6 text-center">در حال دریافت گزارش...</p>}
    {metrics && <><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Metric label="سهم فروشندگان" value={money(metrics.sellerEarnings)}/><Metric label="بازپرداخت سهم فروشنده" value={money(metrics.sellerRefunds)}/><Metric label="خالص سهم فروشندگان" value={money(metrics.netSellerEarnings)}/><Metric label="تسویه پرداخت‌شده" value={money(metrics.paidPayouts)}/>
      <Metric label="ردیف کالای تحویل‌شده" value={fmt.format(Number(metrics.deliveredOrderItems))}/><Metric label="تعداد واحد تحویل‌شده" value={fmt.format(Number(metrics.deliveredQuantity))}/><Metric label="تسویه تأییدشده" value={money(metrics.approvedPayouts)}/><Metric label="تسویه ردشده" value={money(metrics.rejectedPayouts)}/>
    </div><section className="space-y-3 rounded-2xl border bg-white p-4"><div className="flex flex-wrap justify-between gap-2"><h2 className="font-black">تفکیک فروشندگان</h2><span className="text-xs text-slate-500">{fmt.format(filtered.length)} فروشگاه</span></div><input value={search} onChange={e => setSearch(e.target.value)} placeholder="جست‌وجوی نام فروشگاه" className="w-full rounded-xl border p-3 text-sm"/><div className="overflow-x-auto"><table className="w-full min-w-[980px] text-right text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr>{["فروشگاه","وضعیت","کمیسیون","سهم فروشنده","بازپرداخت","خالص سهم","تسویه تأییدشده","تسویه پرداخت‌شده"].map(v=><th key={v} className="p-3">{v}</th>)}</tr></thead><tbody>{filtered.map(s=><tr key={s.sellerId} className="border-t"><td className="p-3 font-bold">{s.storeName}</td><td className="p-3">{s.status}</td><td className="p-3">{fmt.format(Number(s.commissionRate))}٪</td><td className="p-3">{money(s.sellerEarnings)}</td><td className="p-3">{money(s.sellerRefunds)}</td><td className="p-3 font-bold">{money(s.netSellerEarnings)}</td><td className="p-3">{money(s.approvedPayouts)}</td><td className="p-3">{money(s.paidPayouts)}</td></tr>)}</tbody></table></div>{filtered.length===0 && <p className="p-5 text-center text-sm text-slate-500">فروشنده‌ای یافت نشد.</p>}</section></>}
    <p className="text-xs leading-6 text-slate-500">نکته: گزارش تسویه‌ها بر اساس زمان پردازش وضعیت نهایی (تأیید، پرداخت یا رد) محاسبه می‌شود. «خالص سهم فروشنده» پس از کسر بازپرداخت‌های همان بازه است و به‌تنهایی به معنی مانده قابل برداشت نیست.</p>
  </section>;
}
function Metric({ label, value }: {label: string; value: string}) { return <div className="rounded-2xl border bg-white p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-2 text-lg font-black">{value}</p></div>; }
