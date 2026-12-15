"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

type ReturnItem = { id: string; productName: string; quantity: number; purchasedQuantity: number };
type ReturnRequest = {
  id: string;
  reason: string;
  description: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "RECEIVED" | "REFUNDED";
  adminNote: string | null;
  sellerNote: string | null;
  sellerNoteUpdatedAt: string | null;
  createdAt: string;
  updatedAt: string;
  orderNumber: string;
  items: ReturnItem[];
};

const statusLabels: Record<ReturnRequest["status"], string> = {
  PENDING: "در انتظار بررسی مدیریت",
  APPROVED: "درخواست تأیید شده",
  REJECTED: "درخواست رد شده",
  RECEIVED: "کالا دریافت شده",
  REFUNDED: "بازپرداخت انجام شده",
};

const reasonLabels: Record<string, string> = {
  DAMAGED: "کالای آسیب‌دیده",
  WRONG_ITEM: "کالای اشتباه",
  NOT_AS_DESCRIBED: "مغایرت با توضیحات",
  SIZE_ISSUE: "مشکل سایز",
  OTHER: "سایر موارد",
};

export default function SellerReturnsPage() {
  const [requests, setRequests] = useState<ReturnRequest[]>([]);
  const [filter, setFilter] = useState<"ALL" | ReturnRequest["status"]>("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/seller/returns", { credentials: "include", cache: "no-store" });
      const data = await response.json();
      if (response.status === 401) {
        window.location.href = "/login";
        return;
      }
      if (!response.ok || !data.success) throw new Error(data.message || "دریافت درخواست‌ها ناموفق بود.");
      setRequests(Array.isArray(data.requests) ? data.requests : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در دریافت درخواست‌های مرجوعی");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);
  async function saveSellerNote(returnRequestId: string, currentNote: string | null) {
    const note = (noteDrafts[returnRequestId] ?? currentNote ?? "").trim();
    if (note.length < 5 || note.length > 2000) {
      setError("توضیحات باید بین ۵ تا ۲۰۰۰ نویسه باشد.");
      return;
    }
    setSavingId(returnRequestId);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/seller/returns", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ returnRequestId, note }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "ثبت توضیحات ناموفق بود.");
      setMessage(data.message || "توضیحات ثبت شد.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ثبت توضیحات ناموفق بود.");
    } finally {
      setSavingId("");
    }
  }


  const counts = useMemo(() => ({
    pending: requests.filter((request) => request.status === "PENDING").length,
    approved: requests.filter((request) => request.status === "APPROVED").length,
    completed: requests.filter((request) => ["RECEIVED", "REFUNDED"].includes(request.status)).length,
  }), [requests]);

  const visible = requests.filter((request) => filter === "ALL" || request.status === filter);

  return (
    <main dir="rtl" className="min-h-screen bg-slate-50 px-3 py-6 text-slate-900 sm:px-4 sm:py-9">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/account/seller" className="text-sm font-semibold text-rose-700 hover:underline">← بازگشت به پنل فروشنده</Link>
            <h1 className="mt-3 text-2xl font-black">مرجوعی محصولات فروشگاه</h1>
            <p className="mt-2 text-sm leading-7 text-slate-500">درخواست‌هایی را ببینید که شامل کالاهای فروشگاه شما هستند. بررسی و تصمیم نهایی مرجوعی توسط مدیریت انجام می‌شود.</p>
          </div>
          <button type="button" onClick={() => void load()} className="min-h-11 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold">به‌روزرسانی</button>
        </header>

        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
        {message && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{message}</div>}

        <section className="grid gap-3 sm:grid-cols-3">
          <article className="rounded-2xl border bg-white p-4"><div className="text-sm text-slate-500">در انتظار بررسی</div><div className="mt-2 text-2xl font-black text-amber-700">{counts.pending.toLocaleString("fa-IR")}</div></article>
          <article className="rounded-2xl border bg-white p-4"><div className="text-sm text-slate-500">تأییدشده</div><div className="mt-2 text-2xl font-black text-sky-700">{counts.approved.toLocaleString("fa-IR")}</div></article>
          <article className="rounded-2xl border bg-white p-4"><div className="text-sm text-slate-500">دریافت یا بازپرداخت‌شده</div><div className="mt-2 text-2xl font-black text-emerald-700">{counts.completed.toLocaleString("fa-IR")}</div></article>
        </section>

        <div className="flex flex-wrap gap-2" aria-label="فیلتر وضعیت مرجوعی">
          {([
            ["ALL", "همه"],
            ["PENDING", "در انتظار بررسی"],
            ["APPROVED", "تأییدشده"],
            ["REJECTED", "ردشده"],
            ["RECEIVED", "دریافت‌شده"],
            ["REFUNDED", "بازپرداخت‌شده"],
          ] as const).map(([value, label]) => (
            <button key={value} type="button" onClick={() => setFilter(value)} aria-pressed={filter === value} className={filter === value ? "min-h-10 rounded-xl bg-neutral-900 px-4 py-2 text-sm font-bold text-white" : "min-h-10 rounded-xl border bg-white px-4 py-2 text-sm font-bold text-slate-700"}>{label}</button>
          ))}
        </div>

        {loading ? <div role="status" className="rounded-2xl border bg-white p-10 text-center text-slate-500">در حال دریافت درخواست‌ها...</div> : visible.length === 0 ? (
          <div className="rounded-2xl border bg-white p-10 text-center text-slate-500">درخواستی در این بخش وجود ندارد.</div>
        ) : (
          <section className="space-y-4" aria-label="فهرست درخواست‌های مرجوعی">
            {visible.map((request) => (
              <article key={request.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="font-black">سفارش {request.orderNumber}</div>
                    <div className="mt-1 text-xs text-slate-500">ثبت درخواست: {new Date(request.createdAt).toLocaleString("fa-IR")}</div>
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-2 text-xs font-semibold">{statusLabels[request.status]}</span>
                </div>
                <div className="mt-4 rounded-xl bg-slate-50 p-4">
                  <div className="text-xs font-bold text-slate-500">دلیل مرجوعی</div>
                  <div className="mt-1 text-sm font-bold">{reasonLabels[request.reason] || request.reason}</div>
                  {request.description && <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-700">{request.description}</p>}
                </div>
                <div className="mt-4">
                  <h2 className="text-sm font-bold">اقلام مربوط به فروشگاه شما</h2>
                  <div className="mt-2 divide-y rounded-xl border">
                    {request.items.map((item) => (
                      <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                        <span className="font-semibold">{item.productName}</span>
                        <span className="text-slate-500">تعداد مرجوعی: {item.quantity.toLocaleString("fa-IR")} از {item.purchasedQuantity.toLocaleString("fa-IR")}</span>
                      </div>
                    ))}
                  </div>
                </div>
                {request.sellerNote && <div className="mt-4 rounded-xl border border-amber-100 bg-amber-50 p-4 text-sm leading-7 text-amber-950"><div className="mb-1 text-xs font-bold">توضیحات ثبت‌شده فروشگاه</div>{request.sellerNote}{request.sellerNoteUpdatedAt && <div className="mt-2 text-xs text-amber-800">{new Date(request.sellerNoteUpdatedAt).toLocaleString("fa-IR")}</div>}</div>}
                {["PENDING", "APPROVED"].includes(request.status) && (
                  <div className="mt-4 rounded-xl border border-slate-200 p-4">
                    <label htmlFor={`seller-return-note-${request.id}`} className="block text-sm font-bold">توضیحات فروشگاه برای مدیریت</label>
                    <p className="mt-1 text-xs leading-6 text-slate-500">می‌توانید درباره وضعیت کالا، بسته‌بندی، ارسال یا سوابق سفارش توضیح دهید. تصمیم نهایی مرجوعی با مدیریت است.</p>
                    <textarea id={`seller-return-note-${request.id}`} rows={3} maxLength={2000} value={noteDrafts[request.id] ?? request.sellerNote ?? ""} onChange={(event) => setNoteDrafts((current) => ({ ...current, [request.id]: event.target.value }))} className="mt-3 w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-rose-400" placeholder="توضیحات خود را بنویسید..." />
                    <button type="button" disabled={savingId === request.id} onClick={() => void saveSellerNote(request.id, request.sellerNote)} className="mt-3 min-h-10 rounded-xl bg-neutral-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{savingId === request.id ? "در حال ثبت..." : request.sellerNote ? "به‌روزرسانی توضیحات" : "ارسال توضیحات برای مدیریت"}</button>
                  </div>
                )}
                {request.adminNote && <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm leading-7 text-blue-900"><div className="mb-1 text-xs font-bold">یادداشت مدیریت</div>{request.adminNote}</div>}
              </article>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}
