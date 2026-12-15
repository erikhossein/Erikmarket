"use client";

import { useEffect, useMemo, useState } from "react";

type Product = { id: string; name: string; sku: string | null; stock: number; status: string; category?: { name: string } };
type Movement = { id: string; type: string; quantity: number; previousStock: number; newStock: number; reason: string; createdAt: string; product: { name: string; sku: string | null }; actor?: { name: string | null; email: string | null } };
type Payload = { products: Product[]; movements: Movement[]; summary: { totalProducts: number; outOfStock: number; lowStock: number; totalStock: number } };

const number = new Intl.NumberFormat("fa-IR");
const movementLabels: Record<string, string> = { IN: "ورود", OUT: "خروج", ADJUSTMENT: "اصلاح موجودی" };

export default function InventoryReports() {
  const [data, setData] = useState<Payload | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/inventory", { credentials: "include", cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "دریافت گزارش انبار ناموفق بود");
      setData(result);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "خطا در دریافت گزارش");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const products = useMemo(() => (data?.products || []).filter(product => {
    const matches = [product.name, product.sku || "", product.category?.name || ""].join(" ").toLowerCase().includes(query.trim().toLowerCase());
    const matchesFilter = filter === "ALL" || (filter === "OUT" ? product.stock <= 0 : filter === "LOW" ? product.stock > 0 && product.stock <= 5 : product.stock > 5);
    return matches && matchesFilter;
  }).sort((a, b) => a.stock - b.stock), [data, query, filter]);

  function exportCsv() {
    if (!data) return;
    const rows = [["نام محصول", "SKU", "دسته‌بندی", "موجودی", "وضعیت"], ...products.map(p => [p.name, p.sku || "", p.category?.name || "", String(p.stock), p.status])];
    const csv = "\uFEFF" + rows.map(row => row.map(value => '"' + value.replaceAll('"', '""') + '"').join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "eriksport-inventory-report.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section dir="rtl" className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-sm font-bold text-rose-700">گزارش‌گیری عملیات</p><h1 className="mt-1 text-2xl font-black">گزارش موجودی و گردش انبار</h1><p className="mt-2 text-sm text-slate-500">نمای کلی موجودی محصولات، اقلام کم‌موجود و آخرین گردش‌های ثبت‌شده.</p></div>
        <div className="flex gap-2"><button onClick={() => void load()} disabled={loading} className="rounded-xl border bg-white px-4 py-2.5 text-sm font-bold disabled:opacity-50">بروزرسانی</button><button onClick={exportCsv} disabled={!data} className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">خروجی CSV</button></div>
      </header>
      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
      {loading && !data && <div className="rounded-2xl border bg-white p-8 text-center text-sm text-slate-500">در حال دریافت اطلاعات انبار...</div>}
      {data && <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="تعداد محصولات" value={data.summary.totalProducts} />
          <Metric label="مجموع واحدهای موجود" value={data.summary.totalStock} />
          <Metric label="محصولات ناموجود" value={data.summary.outOfStock} />
          <Metric label="موجودی کم (۱ تا ۵)" value={data.summary.lowStock} />
        </div>
        <section className="space-y-3 rounded-2xl border bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-black">وضعیت موجودی محصولات</h2><span className="text-xs text-slate-500">{number.format(products.length)} مورد</span></div>
          <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="جست‌وجوی محصول، SKU یا دسته‌بندی" className="w-full rounded-xl border px-3 py-2.5 text-sm" />
            <select value={filter} onChange={e => setFilter(e.target.value)} className="rounded-xl border px-3 py-2.5 text-sm"><option value="ALL">همه محصولات</option><option value="OUT">ناموجود</option><option value="LOW">موجودی کم</option><option value="AVAILABLE">موجودی کافی</option></select>
          </div>
          <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-right text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="p-3">محصول</th><th className="p-3">SKU</th><th className="p-3">دسته‌بندی</th><th className="p-3">موجودی</th><th className="p-3">وضعیت محصول</th></tr></thead><tbody>{products.map(p => <tr key={p.id} className="border-t"><td className="p-3 font-bold">{p.name}</td><td className="p-3" dir="ltr">{p.sku || "—"}</td><td className="p-3">{p.category?.name || "—"}</td><td className="p-3 font-black">{number.format(p.stock)}</td><td className="p-3">{p.stock <= 0 ? <span className="text-rose-700">ناموجود</span> : p.stock <= 5 ? <span className="text-amber-700">کم‌موجود</span> : <span className="text-emerald-700">موجود</span>}</td></tr>)}</tbody></table></div>
          {products.length === 0 && <p className="p-6 text-center text-sm text-slate-500">محصولی با این فیلتر پیدا نشد.</p>}
        </section>
        <section className="space-y-3 rounded-2xl border bg-white p-4"><div className="flex items-center justify-between"><h2 className="font-black">آخرین گردش‌های انبار</h2><span className="text-xs text-slate-500">حداکثر ۱۰۰ رویداد اخیر</span></div>
          <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-right text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="p-3">زمان</th><th className="p-3">محصول</th><th className="p-3">نوع عملیات</th><th className="p-3">تغییر موجودی</th><th className="p-3">دلیل</th><th className="p-3">ثبت‌کننده</th></tr></thead><tbody>{data.movements.map(m => <tr key={m.id} className="border-t"><td className="p-3 whitespace-nowrap">{new Date(m.createdAt).toLocaleString("fa-IR")}</td><td className="p-3 font-bold">{m.product.name}</td><td className="p-3">{movementLabels[m.type] || m.type}</td><td className="p-3" dir="ltr">{number.format(m.previousStock)} ← {number.format(m.newStock)}</td><td className="p-3">{m.reason}</td><td className="p-3">{m.actor?.name || m.actor?.email || "—"}</td></tr>)}</tbody></table></div>
          {data.movements.length === 0 && <p className="p-6 text-center text-sm text-slate-500">گردشی ثبت نشده است.</p>}
        </section>
      </>}
    </section>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return <div className="rounded-2xl border bg-white p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-2 text-2xl font-black">{number.format(value)}</p></div>;
}
