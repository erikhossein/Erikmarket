"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";

type SellerApplication = {
  id: string;
  storeName: string;
  slug: string;
  description: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
  rejectionReason: string | null;
  reviewedAt: string | null;
};

const statusLabels: Record<SellerApplication["status"], string> = {
  PENDING: "در انتظار بررسی",
  APPROVED: "تأیید شده",
  REJECTED: "نیازمند اصلاح و ارسال مجدد",
  SUSPENDED: "تعلیق شده",
};

export default function SellerApplicationPage() {
  const [seller, setSeller] = useState<SellerApplication | null>(null);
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
      const response = await fetch("/api/account/seller-application", { credentials: "include", cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "دریافت وضعیت درخواست ناموفق بود.");
      if (data.seller) {
        setSeller(data.seller);
        setStoreName(data.seller.storeName);
        setSlug(data.seller.slug);
        setDescription(data.seller.description || "");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در دریافت اطلاعات");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/account/seller-application", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeName, slug, description }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "ثبت درخواست ناموفق بود.");
      setMessage(data.message || "درخواست فروشندگی ثبت شد.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ثبت درخواست ناموفق بود.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main dir="rtl" className="min-h-screen bg-slate-50 px-3 py-6 text-slate-900 sm:px-4 sm:py-10">
      <div className="mx-auto max-w-3xl space-y-6">
        <header>
          <Link href="/account" className="text-sm text-rose-700 hover:underline">← بازگشت به حساب کاربری</Link>
          <h1 className="mt-4 text-2xl font-black">درخواست همکاری به‌عنوان فروشنده</h1>
          <p className="mt-2 text-sm leading-7 text-slate-500">اطلاعات فروشگاه را ثبت کنید. پس از بررسی و تأیید مدیریت، پنل فروشندگی برای حساب شما فعال می‌شود.</p>
        </header>

        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
        {message && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{message}</div>}

        {loading ? <div role="status" className="rounded-2xl border bg-white p-10 text-center text-slate-500">در حال دریافت وضعیت درخواست...</div> : (
          <>
            {seller && (
              <section className="rounded-2xl border bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500">وضعیت درخواست فعلی</div>
                    <div className="mt-1 text-lg font-black">{statusLabels[seller.status]}</div>
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-2 text-xs">{seller.storeName}</span>
                </div>
                {seller.rejectionReason && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-sm leading-7 text-rose-800">دلیل رد: {seller.rejectionReason}</p>}
                {seller.status === "APPROVED" && <Link href="/account/seller" className="mt-4 inline-flex rounded-xl bg-neutral-900 px-5 py-3 text-sm font-bold text-white">ورود به پنل فروشنده</Link>}
              </section>
            )}

            {(!seller || seller.status === "REJECTED") && (
              <form onSubmit={submit} className="space-y-4 rounded-2xl border bg-white p-5 shadow-sm sm:p-7">
                <label className="block text-sm font-semibold">نام فروشگاه
                  <input required minLength={2} maxLength={80} value={storeName} onChange={(event) => setStoreName(event.target.value)} placeholder="مثلاً فروشگاه اریک" className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 px-4 py-3 font-normal" />
                </label>
                <label className="block text-sm font-semibold">نشانی انگلیسی فروشگاه
                  <input required dir="ltr" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={80} value={slug} onChange={(event) => setSlug(event.target.value.toLowerCase())} placeholder="erik-fashion" className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 px-4 py-3 text-left font-normal" />
                  <span className="mt-1 block text-xs font-normal text-slate-500">این نشانی در صفحه عمومی فروشگاه استفاده می‌شود.</span>
                </label>
                <label className="block text-sm font-semibold">معرفی فروشگاه
                  <textarea rows={4} maxLength={1000} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="درباره کالاها و فعالیت فروشگاه توضیح دهید..." className="mt-2 w-full rounded-xl border border-slate-300 p-4 font-normal" />
                </label>
                <button type="submit" disabled={saving} className="min-h-12 rounded-xl bg-neutral-900 px-6 py-3 font-bold text-white disabled:opacity-50">{saving ? "در حال ثبت..." : seller ? "ارسال مجدد برای بررسی" : "ثبت درخواست فروشندگی"}</button>
              </form>
            )}
          </>
        )}
      </div>
    </main>
  );
}
