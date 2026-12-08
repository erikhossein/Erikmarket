"use client";

import { useEffect, useState } from "react";

type Brand = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  isActive: boolean;
  sortOrder: number;
  _count?: { products: number };
};

const emptyForm = { name: "", slug: "", description: "", logoUrl: "", sortOrder: "0" };

export default function BrandManager() {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load() {
    const response = await fetch("/api/admin/brands", { cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "دریافت برندها ناموفق بود");
    setBrands(Array.isArray(data.brands) ? data.brands : []);
  }

  useEffect(() => {
    load()
      .catch(error => setMessage(error instanceof Error ? error.message : "خطا در دریافت اطلاعات"))
      .finally(() => setLoading(false));
  }, []);

  function edit(brand: Brand) {
    setEditing(brand.id);
    setForm({
      name: brand.name,
      slug: brand.slug,
      description: brand.description || "",
      logoUrl: brand.logoUrl || "",
      sortOrder: String(brand.sortOrder)
    });
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/brands", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editing ? { id: editing, isActive: brands.find(item => item.id === editing)?.isActive ?? true } : {}),
          ...form,
          sortOrder: Number(form.sortOrder)
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "ذخیره برند ناموفق بود");
      setForm(emptyForm);
      setEditing("");
      setMessage("اطلاعات برند ذخیره شد");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "خطا در ذخیره برند");
    } finally {
      setBusy(false);
    }
  }

  async function toggle(brand: Brand) {
    setBusy(true);
    try {
      const response = await fetch("/api/admin/brands", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: brand.id, action: "TOGGLE", isActive: !brand.isActive })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تغییر وضعیت ناموفق بود");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "خطا");
    } finally {
      setBusy(false);
    }
  }

  async function remove(brand: Brand) {
    if (!confirm("برند حذف شود؟")) return;
    setBusy(true);
    try {
      const response = await fetch("/api/admin/brands", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: brand.id })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "حذف برند ناموفق بود");
      setMessage("برند حذف شد");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "خطا");
    } finally {
      setBusy(false);
    }
  }

  const field = "w-full rounded-xl border border-slate-300 bg-white p-3";
  return (
    <section dir="rtl" aria-busy={loading || busy} className="space-y-6">
      <header>
        <h1 className="text-2xl font-black">مدیریت برندها</h1>
        <p className="mt-1 text-sm text-slate-600">ثبت، ویرایش، فعال‌سازی و مدیریت برندهای محصولات</p>
      </header>
      {message && <p role="status" aria-live="polite" className="rounded-xl bg-slate-100 p-3 text-sm">{message}</p>}
      {loading && <p role="status" className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">در حال دریافت برندها...</p>}
      <form onSubmit={submit} className="grid gap-3 rounded-2xl border bg-white p-5 md:grid-cols-2">
        <h2 className="font-bold md:col-span-2">{editing ? "ویرایش برند" : "افزودن برند جدید"}</h2>
        <label className="sr-only" htmlFor="brand-name">نام برند</label>
        <input id="brand-name" className={field} placeholder="نام برند" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} minLength={2} maxLength={100} required />
        <label className="sr-only" htmlFor="brand-slug">نامک انگلیسی برند</label>
        <input id="brand-slug" className={field} placeholder="نامک انگلیسی، مانند nike" value={form.slug} onChange={e => setForm({ ...form, slug: e.target.value })} pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={120} required />
        <label className="sr-only" htmlFor="brand-logo">آدرس لوگو</label>
        <input id="brand-logo" className={field} placeholder="آدرس لوگو (اختیاری)" type="url" value={form.logoUrl} onChange={e => setForm({ ...form, logoUrl: e.target.value })} />
        <label className="sr-only" htmlFor="brand-sort">ترتیب نمایش</label>
        <input id="brand-sort" className={field} placeholder="ترتیب نمایش" type="number" min="0" max="100000" value={form.sortOrder} onChange={e => setForm({ ...form, sortOrder: e.target.value })} />
        <label className="sr-only md:col-span-2" htmlFor="brand-description">توضیحات برند</label>
        <textarea id="brand-description" className={field + " md:col-span-2"} placeholder="توضیحات برند" maxLength={1000} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
        <div className="flex flex-wrap gap-2 md:col-span-2">
          <button disabled={busy} className="rounded-xl bg-slate-900 px-5 py-3 font-bold text-white disabled:opacity-50">{busy ? "در حال ذخیره..." : editing ? "ذخیره تغییرات" : "ثبت برند"}</button>
          {editing && <button type="button" disabled={busy} onClick={() => { setEditing(""); setForm(emptyForm); }} className="rounded-xl border px-5 py-3">انصراف</button>}
        </div>
      </form>
      <div className="space-y-3">
        {brands.map(brand => (
          <article key={brand.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-4">
            <div className="min-w-0">
              <h3 className="font-bold">{brand.name}</h3>
              <p className="text-sm text-slate-500">/{brand.slug} · {brand._count?.products || 0} محصول · ترتیب {brand.sortOrder}</p>
              {brand.description && <p className="mt-1 text-sm text-slate-600">{brand.description}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => edit(brand)} className="rounded-lg border px-3 py-2 text-sm">ویرایش</button>
              <button type="button" disabled={busy} onClick={() => toggle(brand)} className="rounded-lg border px-3 py-2 text-sm">{brand.isActive ? "غیرفعال‌سازی" : "فعال‌سازی"}</button>
              <button type="button" disabled={busy} onClick={() => remove(brand)} className="rounded-lg border border-red-300 px-3 py-2 text-sm text-red-700">حذف</button>
            </div>
          </article>
        ))}
        {!loading && brands.length === 0 && <p className="rounded-xl bg-white p-5 text-sm text-slate-500">هنوز برندی ثبت نشده است.</p>}
      </div>
    </section>
  );
}
