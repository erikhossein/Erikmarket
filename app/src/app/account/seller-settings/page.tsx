"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";

export default function SellerSettingsPage() {
  const [storeName, setStoreName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/seller/profile", { credentials: "include", cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "دریافت اطلاعات فروشگاه ناموفق بود.");
      setStoreName(data.seller.storeName);
      setSlug(data.seller.slug);
      setDescription(data.seller.description || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در دریافت اطلاعات فروشگاه");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/seller/profile", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeName, slug, description }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "ذخیره اطلاعات ناموفق بود.");
      setMessage(data.message || "اطلاعات فروشگاه ذخیره شد.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "ذخیره اطلاعات ناموفق بود.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main dir="rtl" className="min-h-screen bg-slate-50 px-3 py-6 text-slate-900 sm:px-4 sm:py-10">
      <div className="mx-auto max-w-3xl space-y-6">
        <header>
          <Link href="/account/seller" className="text-sm text-rose-700 hover:underline">← بازگشت به پنل فروشنده</Link>
          <h1 className="mt-4 text-2xl font-black">تنظیمات فروشگاه</h1>
          <p className="mt-2 text-sm leading-7 text-slate-500">نام، نشانی عمومی و معرفی فروشگاه خود را مدیریت کنید.</p>
        </header>
        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
        {message && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{message}</div>}
        {loading ? <div role="status" className="rounded-2xl border bg-white p-10 text-center text-slate-500">در حال دریافت اطلاعات...</div> : (
          <form onSubmit={save} className="space-y-4 rounded-2xl border bg-white p-5 shadow-sm sm:p-7">
            <label className="block text-sm font-semibold">نام فروشگاه
              <input required minLength={2} maxLength={80} value={storeName} onChange={(event) => setStoreName(event.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 px-4 py-3 font-normal" />
            </label>
            <label className="block text-sm font-semibold">نشانی انگلیسی فروشگاه
              <input required dir="ltr" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={80} value={slug} onChange={(event) => setSlug(event.target.value.toLowerCase())} className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 px-4 py-3 text-left font-normal" />
              <span className="mt-1 block text-xs font-normal text-slate-500">نشانی عمومی: /sellers/{slug || "store"}</span>
            </label>
            <label className="block text-sm font-semibold">معرفی فروشگاه
              <textarea rows={5} maxLength={1000} value={description} onChange={(event) => setDescription(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 p-4 font-normal" />
            </label>
            <button type="submit" disabled={saving} className="min-h-12 rounded-xl bg-neutral-900 px-6 py-3 font-bold text-white disabled:opacity-50">{saving ? "در حال ذخیره..." : "ذخیره تغییرات"}</button>
          </form>
        )}
      </div>
    </main>
  );
}
