"use client";

import { useEffect, useMemo, useState } from "react";

type SeoPage = {
  id: string;
  title: string;
  slug: string;
  status: string;
  seoTitle: string | null;
  seoDescription: string | null;
  updatedAt: string;
};

const inputClass = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-rose-500 focus:ring-2 focus:ring-rose-100";

export default function SeoManager() {
  const [pages, setPages] = useState<SeoPage[]>([]);
  const [drafts, setDrafts] = useState<Record<string, { seoTitle: string; seoDescription: string }>>({});
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/pages", { credentials: "include", cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "دریافت صفحات ناموفق بود");
      const rows = (result.pages || []) as SeoPage[];
      setPages(rows);
      setDrafts(Object.fromEntries(rows.map(page => [page.id, {
        seoTitle: page.seoTitle || "",
        seoDescription: page.seoDescription || "",
      }])));
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "خطا در دریافت اطلاعات سئو");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const filtered = useMemo(() => pages.filter(page => {
    const matchesQuery = [page.title, page.slug].join(" ").toLowerCase().includes(query.trim().toLowerCase());
    return matchesQuery && (status === "ALL" || page.status === status);
  }), [pages, query, status]);

  async function save(page: SeoPage) {
    if (saving) return;
    const draft = drafts[page.id] || { seoTitle: "", seoDescription: "" };
    if (draft.seoTitle.length > 180 || draft.seoDescription.length > 500) {
      setMessage("عنوان سئو حداکثر ۱۸۰ و توضیحات حداکثر ۵۰۰ نویسه باشد.");
      return;
    }
    setSaving(page.id);
    setMessage("");
    try {
      const response = await fetch("/api/admin/pages", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: page.id, seoTitle: draft.seoTitle, seoDescription: draft.seoDescription }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "ذخیره اطلاعات سئو ناموفق بود");
      setPages(current => current.map(item => item.id === page.id ? { ...item, seoTitle: result.page.seoTitle, seoDescription: result.page.seoDescription, updatedAt: result.page.updatedAt } : item));
      setMessage("اطلاعات سئو ذخیره شد.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "خطا در ذخیره سئو");
    } finally {
      setSaving("");
    }
  }

  return (
    <section dir="rtl" className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-rose-700">بهینه‌سازی موتور جست‌وجو</p>
          <h1 className="mt-1 text-2xl font-black text-slate-900">مدیریت سئو صفحات</h1>
          <p className="mt-2 text-sm text-slate-500">عنوان و توضیحات متای صفحات منتشرشده و پیش‌نویس را مدیریت کنید.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold disabled:opacity-50">بروزرسانی</button>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border bg-white p-4"><p className="text-xs text-slate-500">کل صفحات</p><p className="mt-2 text-2xl font-black">{pages.length}</p></div>
        <div className="rounded-2xl border bg-white p-4"><p className="text-xs text-slate-500">منتشرشده</p><p className="mt-2 text-2xl font-black">{pages.filter(p => p.status === "PUBLISHED").length}</p></div>
        <div className="rounded-2xl border bg-white p-4"><p className="text-xs text-slate-500">بدون عنوان سئو</p><p className="mt-2 text-2xl font-black">{pages.filter(p => !p.seoTitle?.trim()).length}</p></div>
      </div>

      {message && <div role="status" aria-live="polite" className="rounded-xl border border-slate-200 bg-white p-3 text-sm">{message}</div>}

      <div className="grid gap-3 rounded-2xl border bg-white p-4 sm:grid-cols-[1fr_220px]">
        <label className="space-y-1 text-xs font-bold text-slate-600">
          جست‌وجوی صفحه
          <input className={inputClass} value={query} onChange={event => setQuery(event.target.value)} placeholder="عنوان یا نشانی صفحه..." />
        </label>
        <label className="space-y-1 text-xs font-bold text-slate-600">
          وضعیت انتشار
          <select className={inputClass} value={status} onChange={event => setStatus(event.target.value)}>
            <option value="ALL">همه صفحات</option>
            <option value="PUBLISHED">منتشرشده</option>
            <option value="DRAFT">پیش‌نویس</option>
          </select>
        </label>
      </div>

      {loading && pages.length === 0 ? <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500">در حال دریافت صفحات...</div> : null}
      {!loading && filtered.length === 0 ? <div className="rounded-2xl border bg-white p-8 text-center text-sm text-slate-500">صفحه‌ای با این فیلتر پیدا نشد.</div> : null}

      <div className="space-y-4">
        {filtered.map(page => {
          const draft = drafts[page.id] || { seoTitle: "", seoDescription: "" };
          return (
            <article key={page.id} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-black text-slate-900">{page.title}</h2>
                  <p className="mt-1 text-xs text-slate-500" dir="ltr">/p/{page.slug}</p>
                </div>
                <span className={page.status === "PUBLISHED" ? "rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700" : "rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700"}>{page.status === "PUBLISHED" ? "منتشرشده" : "پیش‌نویس"}</span>
              </div>
              <label className="block space-y-1 text-xs font-bold text-slate-600">
                عنوان سئو
                <input className={inputClass} maxLength={180} value={draft.seoTitle} onChange={event => setDrafts(old => ({ ...old, [page.id]: { ...draft, seoTitle: event.target.value } }))} placeholder={page.title} />
                <span className="block text-left font-normal text-slate-400" dir="ltr">{draft.seoTitle.length}/180</span>
              </label>
              <label className="block space-y-1 text-xs font-bold text-slate-600">
                توضیحات متا
                <textarea className={inputClass + " min-h-24 resize-y"} maxLength={500} value={draft.seoDescription} onChange={event => setDrafts(old => ({ ...old, [page.id]: { ...draft, seoDescription: event.target.value } }))} placeholder="خلاصه دقیق و جذاب محتوای این صفحه..." />
                <span className="block text-left font-normal text-slate-400" dir="ltr">{draft.seoDescription.length}/500</span>
              </label>
              <div className="flex justify-end">
                <button type="button" onClick={() => void save(page)} disabled={saving === page.id || Boolean(saving)} className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{saving === page.id ? "در حال ذخیره..." : "ذخیره اطلاعات سئو"}</button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
