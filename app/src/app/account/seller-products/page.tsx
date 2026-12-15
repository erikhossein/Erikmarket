"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

type Attribute = { id: string; name: string; type: string; isRequired: boolean; options: unknown };
type Category = { id: string; name: string; attributes: Attribute[] };
type Brand = { id: string; name: string };
type Product = { id: string; name: string; slug: string; sku: string | null; description: string | null; price: string | number; compareAtPrice: string | number | null; stock: number; status: string; category: { id: string; name: string }; brand: { name: string } | null; images: { url: string }[]; attributeValues: { attributeId: string; value: string }[]; revisions: { id: string }[] };

const statusLabels: Record<string, string> = { DRAFT: "پیش‌نویس", PENDING_REVIEW: "در انتظار بررسی", APPROVED: "تأیید و منتشرشده", REJECTED: "ردشده", ARCHIVED: "بایگانی" };
const money = (value: string | number) => Number(value || 0).toLocaleString("fa-IR") + " تومان";
const slugify = (value: string) => value.trim().toLowerCase().replace(/[\u200c\s]+/g, "-").replace(/[^a-z0-9-]/g, "").replace(/-+/g, "-").replace(/^-|-$/g, "");

export default function SellerProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [sku, setSku] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [brandId, setBrandId] = useState("");
  const [price, setPrice] = useState("");
  const [compareAtPrice, setCompareAtPrice] = useState("");
  const [stock, setStock] = useState("0");
  const [description, setDescription] = useState("");
  const [imageUrls, setImageUrls] = useState("");
  const [attributeValues, setAttributeValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  const selectedCategory = useMemo(() => categories.find((item) => item.id === categoryId), [categories, categoryId]);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch(editingId ? "/api/seller/products/" + editingId : "/api/seller/products", { credentials: "include", cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "دریافت محصولات ناموفق بود.");
      setProducts(Array.isArray(data.products) ? data.products : []);
      setCategories(Array.isArray(data.categories) ? data.categories : []);
      setBrands(Array.isArray(data.brands) ? data.brands : []);
    } catch (e) { setError(e instanceof Error ? e.message : "خطا در دریافت اطلاعات."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  function startEdit(product: Product) {
    setEditingId(product.id);
    setName(product.name); setSlug(product.slug); setSku(product.sku || "");
    setCategoryId(product.category.id); setBrandId(""); setPrice(String(product.price));
    setCompareAtPrice(product.compareAtPrice == null ? "" : String(product.compareAtPrice));
    setStock(String(product.stock)); setDescription(product.description || "");
    setImageUrls(""); setAttributeValues(Object.fromEntries(product.attributeValues.map((item) => [item.attributeId, item.value])));
    setNotice(""); setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    const images = imageUrls.split(/\r?\n/).map((url) => url.trim()).filter(Boolean).map((url) => ({ url }));
    try {
      const response = await fetch("/api/seller/products", {
        method: editingId ? "PATCH" : "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, slug, sku, categoryId, brandId, price, compareAtPrice, stock, description, images, attributes: Object.entries(attributeValues).map(([attributeId, value]) => ({ attributeId, value })) }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "ثبت محصول ناموفق بود.");
      setNotice(data.message || (editingId ? "درخواست ویرایش ثبت شد." : "محصول ثبت و برای بررسی ارسال شد."));
      setEditingId(null);
      setName(""); setSlug(""); setSku(""); setCategoryId(""); setBrandId(""); setPrice(""); setCompareAtPrice(""); setStock("0"); setDescription(""); setImageUrls(""); setAttributeValues({});
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "ثبت محصول ناموفق بود."); }
    finally { setSaving(false); }
  }

  return (
    <main dir="rtl" className="min-h-screen bg-slate-50 px-3 py-6 text-slate-900 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-950 p-5 text-white sm:p-7">
          <div><Link href="/account/seller" className="text-xs text-rose-200 hover:underline">بازگشت به پنل فروشنده</Link><h1 className="mt-3 text-2xl font-black">مدیریت محصولات</h1><p className="mt-2 text-sm text-slate-300">ثبت کالا و پیگیری وضعیت بررسی محصولات فروشگاه</p></div>
          <button type="button" onClick={() => void load()} className="rounded-xl border border-white/30 px-4 py-2 text-sm">به‌روزرسانی</button>
        </header>
        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
        {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</div>}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <h2 className="text-lg font-black">{editingId ? "ویرایش محصول" : "ثبت محصول جدید"}</h2>
          <p className="mt-1 text-xs text-slate-500">محصول پس از ثبت برای تأیید مدیر ارسال می‌شود و تا آن زمان در فروشگاه نمایش داده نمی‌شود.</p>
          <form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-semibold">نام محصول<input required maxLength={180} value={name} onChange={(e) => { setName(e.target.value); setSlug(slugify(e.target.value)); }} className="rounded-xl border border-slate-300 p-3 font-normal" /></label>
            {!editingId && <label className="grid gap-1 text-sm font-semibold">نامک انگلیسی<input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={180} value={slug} onChange={(e) => setSlug(e.target.value)} className="rounded-xl border border-slate-300 p-3 font-normal" dir="ltr" /></label>}
            {!editingId && <label className="grid gap-1 text-sm font-semibold">کد کالا (SKU)<input value={sku} onChange={(e) => setSku(e.target.value)} maxLength={100} className="rounded-xl border border-slate-300 p-3 font-normal" dir="ltr" /></label>}
            <label className="grid gap-1 text-sm font-semibold">دسته‌بندی<select required value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setAttributeValues({}); }} className="rounded-xl border border-slate-300 bg-white p-3 font-normal"><option value="">انتخاب دسته‌بندی</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            {!editingId && <label className="grid gap-1 text-sm font-semibold">برند<select value={brandId} onChange={(e) => setBrandId(e.target.value)} className="rounded-xl border border-slate-300 bg-white p-3 font-normal"><option value="">بدون برند</option>{brands.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
            <label className="grid gap-1 text-sm font-semibold">قیمت فروش (تومان)<input required type="number" min="1" step="1" value={price} onChange={(e) => setPrice(e.target.value)} className="rounded-xl border border-slate-300 p-3 font-normal" /></label>
            <label className="grid gap-1 text-sm font-semibold">قیمت قبل از تخفیف (اختیاری)<input type="number" min="0" step="1" value={compareAtPrice} onChange={(e) => setCompareAtPrice(e.target.value)} className="rounded-xl border border-slate-300 p-3 font-normal" /></label>
            <label className="grid gap-1 text-sm font-semibold">موجودی<input required type="number" min="0" max="1000000" step="1" value={stock} onChange={(e) => setStock(e.target.value)} className="rounded-xl border border-slate-300 p-3 font-normal" /></label>
            {selectedCategory?.attributes.map((attribute) => <label key={attribute.id} className="grid gap-1 text-sm font-semibold">{attribute.name}{attribute.isRequired ? " *" : ""}{attribute.type === "SELECT" && Array.isArray(attribute.options) ? <select required={attribute.isRequired} value={attributeValues[attribute.id] || ""} onChange={(e) => setAttributeValues((old) => ({ ...old, [attribute.id]: e.target.value }))} className="rounded-xl border border-slate-300 bg-white p-3 font-normal"><option value="">انتخاب کنید</option>{attribute.options.filter((v): v is string => typeof v === "string").map((v) => <option key={v} value={v}>{v}</option>)}</select> : <input required={attribute.isRequired} type={attribute.type === "NUMBER" ? "number" : "text"} value={attributeValues[attribute.id] || ""} onChange={(e) => setAttributeValues((old) => ({ ...old, [attribute.id]: e.target.value }))} className="rounded-xl border border-slate-300 p-3 font-normal" />}</label>)}
            <label className="grid gap-1 text-sm font-semibold sm:col-span-2">توضیحات<textarea rows={4} maxLength={20000} value={description} onChange={(e) => setDescription(e.target.value)} className="rounded-xl border border-slate-300 p-3 font-normal" /></label>
            {!editingId && <label className="grid gap-1 text-sm font-semibold sm:col-span-2">نشانی تصاویر (هر تصویر در یک خط)<textarea rows={3} value={imageUrls} onChange={(e) => setImageUrls(e.target.value)} placeholder="https://example.com/image.jpg" dir="ltr" className="rounded-xl border border-slate-300 p-3 font-normal" /></label>}
            <div className="sm:col-span-2"><button disabled={saving || loading} className="min-h-12 rounded-xl bg-rose-600 px-6 py-3 font-bold text-white disabled:opacity-50">{saving ? "در حال ثبت..." : editingId ? "ذخیره تغییرات" : "ثبت و ارسال برای بررسی"}</button>{editingId && <button type="button" onClick={() => { setEditingId(null); setName(""); setSlug(""); setSku(""); setCategoryId(""); setBrandId(""); setPrice(""); setCompareAtPrice(""); setStock("0"); setDescription(""); setImageUrls(""); setAttributeValues({}); }} className="mr-2 rounded-xl border border-slate-300 px-5 py-3 text-sm">انصراف</button>}</div>
          </form>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-black">محصولات فروشگاه</h2><span className="text-xs text-slate-500">{products.length.toLocaleString("fa-IR")} کالا</span></div>
          {loading ? <p className="py-10 text-center text-sm text-slate-500">در حال بارگذاری...</p> : products.length === 0 ? <p className="py-10 text-center text-sm text-slate-500">هنوز محصولی ثبت نکرده‌اید.</p> : <div className="mt-4 divide-y divide-slate-100">{products.map((product) => <article key={product.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="min-w-0"><h3 className="font-bold">{product.name}</h3><p className="mt-1 text-xs text-slate-500">{product.category.name}{product.brand ? " · " + product.brand.name : ""} · موجودی {product.stock.toLocaleString("fa-IR")}</p><p className="mt-1 text-sm font-semibold">{money(product.price)}</p></div><div className="flex items-center gap-2"><span className="rounded-full bg-slate-100 px-3 py-2 text-xs">{statusLabels[product.status] || product.status}</span>{product.revisions.length > 0 && <span className="text-xs text-amber-700">ویرایش در انتظار بررسی</span>}<button type="button" disabled={product.status === "PENDING_REVIEW" || product.status === "ARCHIVED" || product.revisions.length > 0} onClick={() => startEdit(product)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold disabled:opacity-40">ویرایش</button></div></article>)}</div>}
        </section>
      </div>
    </main>
  );
}
