"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Review = {
  id: string;
  rating: number;
  title: string | null;
  comment: string;
  sellerReply: string | null;
  sellerRepliedAt: string | null;
  createdAt: string;
  user: { name: string };
  product: { id: string; name: string; slug: string };
};

export default function SellerReviewsPage() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<"ALL" | "UNANSWERED" | "ANSWERED">("ALL");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/seller/reviews", { credentials: "include", cache: "no-store" });
      const data = await response.json();
      if (response.status === 401) { window.location.href = "/login"; return; }
      if (!response.ok || !data.success) throw new Error(data.message || "دریافت دیدگاه‌ها ناموفق بود.");
      setReviews(Array.isArray(data.reviews) ? data.reviews : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در دریافت دیدگاه‌ها");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function submitReply(reviewId: string) {
    const reply = (replies[reviewId] || "").trim();
    if (reply.length < 2 || reply.length > 1500) { setError("پاسخ باید بین ۲ تا ۱۵۰۰ نویسه باشد."); return; }
    setSavingId(reviewId); setError(""); setMessage("");
    try {
      const response = await fetch("/api/seller/reviews", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewId, reply }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "ثبت پاسخ ناموفق بود.");
      setMessage(data.message || "پاسخ ثبت شد.");
      setReplies((current) => ({ ...current, [reviewId]: "" }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ثبت پاسخ ناموفق بود.");
    } finally { setSavingId(""); }
  }

  const visible = reviews.filter((review) => filter === "ALL" || (filter === "ANSWERED" ? Boolean(review.sellerReply) : !review.sellerReply));
  const unanswered = reviews.filter((review) => !review.sellerReply).length;

  return (
    <main dir="rtl" className="min-h-screen bg-slate-50 px-3 py-6 text-slate-900 sm:px-4 sm:py-9">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/account/seller" className="text-sm font-semibold text-rose-700 hover:underline">← بازگشت به پنل فروشنده</Link>
            <h1 className="mt-3 text-2xl font-black">مدیریت دیدگاه خریداران</h1>
            <p className="mt-2 text-sm text-slate-500">به دیدگاه‌های محصولات فروشگاه پاسخ دهید؛ پاسخ شما در صفحه محصول نمایش داده می‌شود.</p>
          </div>
          <button type="button" onClick={() => void load()} className="min-h-11 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold">به‌روزرسانی</button>
        </header>

        <section className="grid gap-3 sm:grid-cols-3">
          <article className="rounded-2xl border bg-white p-4"><div className="text-sm text-slate-500">کل دیدگاه‌ها</div><div className="mt-2 text-2xl font-black">{reviews.length.toLocaleString("fa-IR")}</div></article>
          <article className="rounded-2xl border bg-white p-4"><div className="text-sm text-slate-500">پاسخ‌داده‌نشده</div><div className="mt-2 text-2xl font-black text-amber-700">{unanswered.toLocaleString("fa-IR")}</div></article>
          <article className="rounded-2xl border bg-white p-4"><div className="text-sm text-slate-500">پاسخ‌داده‌شده</div><div className="mt-2 text-2xl font-black text-emerald-700">{(reviews.length - unanswered).toLocaleString("fa-IR")}</div></article>
        </section>

        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
        {message && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{message}</div>}

        <div className="flex flex-wrap gap-2" aria-label="فیلتر دیدگاه‌ها">
          {([["ALL", "همه"], ["UNANSWERED", "پاسخ‌داده‌نشده"], ["ANSWERED", "پاسخ‌داده‌شده"]] as const).map(([value, label]) => (
            <button key={value} type="button" onClick={() => setFilter(value)} aria-pressed={filter === value} className={filter === value ? "min-h-10 rounded-xl bg-neutral-900 px-4 py-2 text-sm font-bold text-white" : "min-h-10 rounded-xl border bg-white px-4 py-2 text-sm font-bold text-slate-700"}>{label}</button>
          ))}
        </div>

        {loading ? <div role="status" className="rounded-2xl border bg-white p-10 text-center text-slate-500">در حال دریافت دیدگاه‌ها...</div> : visible.length === 0 ? (
          <div className="rounded-2xl border bg-white p-10 text-center text-slate-500">دیدگاهی در این بخش وجود ندارد.</div>
        ) : (
          <section className="space-y-4">
            {visible.map((review) => (
              <article key={review.id} className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><h2 className="font-black">{review.product.name}</h2><p className="mt-1 text-xs text-slate-500">خریدار: {review.user.name} · {new Date(review.createdAt).toLocaleDateString("fa-IR")}</p></div>
                  <span className="text-lg font-black text-amber-500" aria-label={`امتیاز ${review.rating} از ۵`}>{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</span>
                </div>
                {review.title && <h3 className="mt-4 font-bold">{review.title}</h3>}
                <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-700">{review.comment}</p>
                {review.sellerReply ? (
                  <div className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50 p-4">
                    <div className="text-xs font-bold text-emerald-800">پاسخ ثبت‌شده فروشگاه</div>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-emerald-950">{review.sellerReply}</p>
                    {review.sellerRepliedAt && <div className="mt-2 text-xs text-emerald-700">{new Date(review.sellerRepliedAt).toLocaleDateString("fa-IR")}</div>}
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    <label className="block text-sm font-bold" htmlFor={`review-reply-${review.id}`}>پاسخ فروشگاه</label>
                    <textarea id={`review-reply-${review.id}`} value={replies[review.id] || ""} onChange={(event) => setReplies((current) => ({ ...current, [review.id]: event.target.value }))} maxLength={1500} rows={3} placeholder="پاسخ محترمانه و مفید خود را بنویسید..." className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-rose-400" />
                    <button type="button" disabled={savingId === review.id} onClick={() => void submitReply(review.id)} className="min-h-10 rounded-xl bg-neutral-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{savingId === review.id ? "در حال ثبت..." : "ثبت پاسخ و اطلاع به خریدار"}</button>
                  </div>
                )}
              </article>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}
