"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

type Product = { id: string; name: string; sku: string | null; stock: number; status: string };
type Movement = {
  id: string;
  type: "IN" | "OUT" | "ADJUSTMENT";
  quantity: number;
  previousStock: number;
  newStock: number;
  reason: string;
  note: string | null;
  createdAt: string;
  product: { id: string; name: string; sku: string | null };
  actor: { name: string };
};

const typeLabels: Record<Movement["type"], string> = { IN: "ورود موجودی", OUT: "خروج موجودی", ADJUSTMENT: "اصلاح موجودی" };

export default function SellerInventoryPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [productFilter, setProductFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/seller/inventory", { credentials: "include", cache: "no-store" });
      const data = await response.json();
      if (response.status === 401) {
        window.location.href = "/login";
        return;
      }
      if (!response.ok || !data.success) throw new Error(data.message || "دریافت تاریخچه ناموفق بود.");
      setProducts(Array.isArray(data.products) ? data.products : []);
      setMovements(Array.isArray(data.movements) ? data.movements : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در دریافت تاریخچه موجودی");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const lowStock = products.filter((product) => product.stock <= 5 && product.status === "APPROVED").length;
  const filtered = useMemo(() => movements.filter((movement) => productFilter === "ALL" || movement.product.id === productFilter), [movements, productFilter]);

  return (
    <main dir="rtl" className="min-h-screen bg-slate-50 px-3 py-6 text-slate-900 sm:px-4 sm:py-9">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/account/seller" className="text-sm font-semibold text-rose-700 hover:underline">← بازگشت به پنل فروشنده</Link>
            <h1 className="mt-3 text-2xl font-black">موجودی و تاریخچه انبار</h1>
            <p className="mt-2 text-sm leading-7 text-slate-500">موجودی فعلی کالاها و تغییرات ثبت‌شده برای محصولات فروشگاه خود را بررسی کنید.</p>
          </div>
          <button type="button" onClick={() => void load()} className="min-h-11 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold">به‌روزرسانی</button>
        </header>

        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}

        <section className="grid gap-3 sm:grid-cols-3">
          <article className="rounded-2xl border bg-white p-4"><div className="text-sm text-slate-500">تعداد کالاها</div><div className="mt-2 text-2xl font-black">{products.length.toLocaleString("fa-IR")}</div></article>
          <article className="rounded-2xl border bg-white p-4"><div className="text-sm text-slate-500">کالاهای با موجودی کم (۵ یا کمتر)</div><div className="mt-2 text-2xl font-black text-amber-700">{lowStock.toLocaleString("fa-IR")}</div></article>
          <article className="rounded-2xl border bg-white p-4"><div className="text-sm text-slate-500">تغییرات ثبت‌شده</div><div className="mt-2 text-2xl font-black">{movements.length.toLocaleString("fa-IR")}</div></article>
        </section>

        <section className="overflow-hidden rounded-2xl border bg-white">
          <div className="border-b p-4">
            <h2 className="font-black">موجودی فعلی محصولات</h2>
            <p className="mt-1 text-xs text-slate-500">برای اصلاح تعداد موجودی، از بخش مدیریت محصولات استفاده کنید.</p>
          </div>
          {loading ? <div role="status" className="p-8 text-center text-sm text-slate-500">در حال بارگذاری...</div> : products.length === 0 ? <div className="p-8 text-center text-sm text-slate-500">محصولی ثبت نشده است.</div> : (
            <div className="divide-y">
              {products.map((product) => (
                <div key={product.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0"><div className="font-bold">{product.name}</div><div className="mt-1 text-xs text-slate-500">{product.sku || "بدون SKU"} · {product.status}</div></div>
                  <div className={product.stock <= 5 ? "rounded-xl bg-amber-50 px-4 py-2 text-sm font-black text-amber-800" : "rounded-xl bg-slate-100 px-4 py-2 text-sm font-black"}>{product.stock.toLocaleString("fa-IR")} عدد</div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="overflow-hidden rounded-2xl border bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
            <div><h2 className="font-black">تاریخچه تغییرات موجودی</h2><p className="mt-1 text-xs text-slate-500">حداکثر ۲۰۰ تغییر آخر نمایش داده می‌شود.</p></div>
            <select aria-label="فیلتر محصول" value={productFilter} onChange={(event) => setProductFilter(event.target.value)} className="min-h-10 max-w-full rounded-xl border px-3 text-sm">
              <option value="ALL">همه محصولات</option>
              {products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
            </select>
          </div>
          {loading ? <div role="status" className="p-8 text-center text-sm text-slate-500">در حال بارگذاری...</div> : filtered.length === 0 ? <div className="p-8 text-center text-sm text-slate-500">تغییری برای نمایش وجود ندارد.</div> : (
            <div className="divide-y">
              {filtered.map((movement) => (
                <article key={movement.id} className="space-y-2 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="font-bold">{movement.product.name}</div>
                    <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs">{typeLabels[movement.type]}</span>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
                    <span>قبل: {movement.previousStock.toLocaleString("fa-IR")}</span>
                    <span>تغییر: {movement.quantity.toLocaleString("fa-IR")}</span>
                    <span>بعد: {movement.newStock.toLocaleString("fa-IR")}</span>
                  </div>
                  <p className="text-sm">{movement.reason}{movement.note ? " · " + movement.note : ""}</p>
                  <div className="text-xs text-slate-400">{new Date(movement.createdAt).toLocaleString("fa-IR")} · ثبت‌کننده: {movement.actor.name}</div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
