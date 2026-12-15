"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Product = {
  id: string;
  name: string;
  slug: string;
  price: number | string;
  images?: { url: string; altText?: string | null }[];
};

const STORAGE_KEY = "eriksport_recently_viewed_v1";

export default function RecentlyViewedPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        const ids = Array.isArray(parsed)
          ? [...new Set(parsed.filter((value): value is string => typeof value === "string" && value.length > 0))].slice(0, 12)
          : [];
        if (!ids.length) {
          if (active) setProducts([]);
          return;
        }
        const response = await fetch(`/api/products?ids=${encodeURIComponent(ids.join(","))}`, { cache: "no-store" });
        if (!response.ok) throw new Error("دریافت محصولات بازدیدشده ناموفق بود.");
        const data = await response.json();
        const byId = new Map<string, Product>((data.products || []).map((product: Product) => [product.id, product] as const));
        if (active) setProducts(ids.map((id) => byId.get(id)).filter((product): product is Product => Boolean(product)));
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "خطا در دریافت اطلاعات");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  function clearHistory() {
    try { window.localStorage.removeItem(STORAGE_KEY); } catch { /* ignore unavailable storage */ }
    setProducts([]);
  }

  return (
    <main dir="rtl" className="min-h-screen bg-[#f7f7f7] px-4 py-8 text-[#171717] sm:px-6">
      <div className="mx-auto max-w-7xl">
        <Link href="/account" className="text-sm font-bold text-[#666] hover:text-[#e11d48]">← بازگشت به حساب کاربری</Link>
        <div className="my-7 flex flex-wrap items-center justify-between gap-3">
          <div><h1 className="text-2xl font-black">بازدیدهای اخیر</h1><p className="mt-2 text-sm text-[#737373]">۱۲ محصول آخری که در این مرورگر مشاهده کرده‌اید.</p></div>
          {products.length > 0 ? <button onClick={clearHistory} className="rounded-xl border border-[#e5e5e5] bg-white px-4 py-2.5 text-xs font-bold hover:border-[#e11d48] hover:text-[#e11d48]">پاک‌کردن تاریخچه</button> : null}
        </div>
        {loading ? <p className="py-12 text-center text-sm text-[#737373]">در حال بارگذاری...</p> : error ? <p role="alert" className="rounded-2xl bg-rose-50 p-5 text-sm text-rose-700">{error}</p> : products.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
            {products.map((product) => (
              <Link key={product.id} href={`/products/${product.slug}`} className="overflow-hidden rounded-2xl border border-[#e7e7e7] bg-white transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="aspect-square bg-[#f1f1f1]">{product.images?.[0]?.url ? <img src={product.images[0].url} alt={product.images[0].altText || product.name} className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-xs text-[#888]">بدون تصویر</div>}</div>
                <div className="p-3 sm:p-4"><h2 className="line-clamp-2 min-h-12 text-sm font-bold leading-6">{product.name}</h2><p className="mt-2 text-sm font-black">{Number(product.price).toLocaleString("fa-IR")} تومان</p></div>
              </Link>
            ))}
          </div>
        ) : <section className="rounded-3xl border border-dashed border-[#ddd] bg-white px-6 py-16 text-center"><div className="text-4xl">◷</div><h2 className="mt-4 font-black">هنوز محصولی بازدید نکرده‌اید</h2><p className="mt-2 text-sm text-[#737373]">با مشاهده محصولات، آن‌ها در این فهرست نمایش داده می‌شوند.</p><Link href="/products" className="mt-5 inline-flex rounded-xl bg-[#171717] px-5 py-3 text-xs font-bold text-white">رفتن به فروشگاه</Link></section>}
      </div>
    </main>
  );
}
