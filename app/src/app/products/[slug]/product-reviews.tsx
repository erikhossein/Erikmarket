"use client";

import { useEffect, useState } from "react";

type Review = {
  id: string;
  rating: number;
  title: string | null;
  comment: string;
  sellerReply: string | null;
  sellerRepliedAt: string | null;
  createdAt: string;
  user: { name: string };
};

type Summary = { averageRating: number; totalReviews: number };

export default function ProductReviews({ productId }: { productId: string }) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [summary, setSummary] = useState<Summary>({ averageRating: 0, totalReviews: 0 });
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadReviews() {
    try {
      const response = await fetch(`/api/products/${encodeURIComponent(productId)}/reviews`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "دریافت دیدگاه‌ها ناموفق بود.");
      setReviews(data.reviews || []);
      setSummary(data.summary || { averageRating: 0, totalReviews: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در دریافت دیدگاه‌ها");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadReviews(); }, [productId]);

  async function submitReview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/products/${encodeURIComponent(productId)}/reviews`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, title, comment }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "ثبت دیدگاه ناموفق بود.");
      setComment("");
      setTitle("");
      setMessage("دیدگاه شما ثبت شد.");
      await loadReviews();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ثبت دیدگاه ناموفق بود.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section id="reviews" dir="rtl" className="mx-auto mt-8 max-w-7xl rounded-3xl border border-neutral-200 bg-white p-5 sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-neutral-100 pb-5">
        <div>
          <h2 className="text-xl font-black text-neutral-900">دیدگاه خریداران</h2>
          <p className="mt-1 text-sm text-neutral-500">ثبت دیدگاه فقط برای خریداران محصول پس از تحویل سفارش فعال است.</p>
        </div>
        <div className="text-left">
          <div className="text-2xl font-black text-neutral-900">{summary.totalReviews ? summary.averageRating.toFixed(1) : "—"} <span className="text-amber-500">★</span></div>
          <div className="text-xs text-neutral-500">{summary.totalReviews.toLocaleString("fa-IR")} دیدگاه</div>
        </div>
      </div>

      <form onSubmit={submitReview} className="mt-6 grid gap-4 rounded-2xl bg-neutral-50 p-4 sm:p-5">
        <h3 className="font-bold text-neutral-800">تجربه خریدت را بنویس</h3>
        <label className="grid gap-2 text-sm font-medium text-neutral-700">
          امتیاز شما
          <select value={rating} onChange={(event) => setRating(Number(event.target.value))} className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-3 outline-none focus:border-neutral-500 sm:w-48">
            <option value={5}>۵ - عالی</option>
            <option value={4}>۴ - خوب</option>
            <option value={3}>۳ - معمولی</option>
            <option value={2}>۲ - ضعیف</option>
            <option value={1}>۱ - خیلی ضعیف</option>
          </select>
        </label>
        <label className="grid gap-2 text-sm font-medium text-neutral-700">
          عنوان (اختیاری)
          <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={100} placeholder="خلاصه تجربه شما" className="rounded-xl border border-neutral-200 bg-white px-3 py-3 outline-none focus:border-neutral-500" />
        </label>
        <label className="grid gap-2 text-sm font-medium text-neutral-700">
          متن دیدگاه
          <textarea value={comment} onChange={(event) => setComment(event.target.value)} minLength={10} maxLength={2000} required rows={4} placeholder="از کیفیت، کاربرد و تجربه استفاده از محصول بنویسید..." className="resize-y rounded-xl border border-neutral-200 bg-white px-3 py-3 outline-none focus:border-neutral-500" />
        </label>
        {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
        {message && <p role="status" className="text-sm text-emerald-700">{message}</p>}
        <button disabled={submitting} className="w-full rounded-xl bg-neutral-950 px-5 py-3 text-sm font-bold text-white transition hover:bg-rose-600 disabled:cursor-not-allowed disabled:opacity-50 sm:w-fit">
          {submitting ? "در حال ثبت..." : "ثبت دیدگاه"}
        </button>
      </form>

      <div className="mt-6 space-y-4">
        {loading ? <p className="py-6 text-center text-sm text-neutral-500">در حال دریافت دیدگاه‌ها...</p> :
          reviews.length === 0 ? <p className="py-8 text-center text-sm text-neutral-500">هنوز دیدگاهی برای این محصول ثبت نشده است.</p> :
          reviews.map((review) => (
            <article key={review.id} className="rounded-2xl border border-neutral-100 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-neutral-800">{review.user.name}</div>
                <div className="text-sm font-bold text-amber-500" aria-label={`امتیاز ${review.rating} از ۵`}>{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</div>
              </div>
              {review.title && <h4 className="mt-3 font-bold text-neutral-900">{review.title}</h4>}
              <p className="mt-2 whitespace-pre-line text-sm leading-7 text-neutral-600">{review.comment}</p>
              {review.sellerReply && (
                <div className="mt-4 rounded-xl border border-rose-100 bg-rose-50 p-4">
                  <div className="text-xs font-black text-rose-800">پاسخ فروشگاه</div>
                  <p className="mt-2 whitespace-pre-line text-sm leading-7 text-rose-950">{review.sellerReply}</p>
                  {review.sellerRepliedAt && <time className="mt-2 block text-xs text-rose-700/70" dateTime={review.sellerRepliedAt}>{new Date(review.sellerRepliedAt).toLocaleDateString("fa-IR")}</time>}
                </div>
              )}
              <time className="mt-3 block text-xs text-neutral-400" dateTime={review.createdAt}>{new Date(review.createdAt).toLocaleDateString("fa-IR")}</time>
            </article>
          ))
        }
      </div>
    </section>
  );
}
