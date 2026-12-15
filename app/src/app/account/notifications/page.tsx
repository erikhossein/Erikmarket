"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Notification = { id: string; title: string; body: string; href: string | null; readAt: string | null; createdAt: string };

export default function NotificationsPage() {
  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const response = await fetch("/api/account/notifications", { credentials: "include", cache: "no-store" });
    const data = await response.json();
    if (response.status === 401) { window.location.href = "/login"; return; }
    if (!response.ok) throw new Error(data.error || "دریافت اعلان‌ها ناموفق بود.");
    setItems(data.notifications || []);
    setUnread(data.unreadCount || 0);
  }
  useEffect(() => { load().catch(e => setError(e.message)).finally(() => setLoading(false)); }, []);

  async function markRead(notificationId?: string) {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/account/notifications", { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(notificationId ? { notificationId } : { markAll: true }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "ثبت وضعیت اعلان ناموفق بود.");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "عملیات ناموفق بود."); }
    finally { setBusy(false); }
  }

  return <main dir="rtl" className="min-h-screen bg-neutral-50 px-4 py-8 text-neutral-900 sm:px-6">
    <div className="mx-auto max-w-4xl">
      <Link href="/account" className="text-sm text-neutral-500 hover:underline">← بازگشت به حساب کاربری</Link>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-black">اعلان‌های من</h1><p className="mt-1 text-sm text-neutral-500">{unread.toLocaleString("fa-IR")} اعلان خوانده‌نشده</p></div>
        <button disabled={busy || unread === 0} onClick={() => markRead()} className="rounded-xl border border-neutral-300 bg-white px-4 py-2 text-sm font-bold disabled:opacity-40">خواندن همه</button>
      </div>
      {error && <p role="alert" className="mt-4 text-sm text-rose-600">{error}</p>}
      <section className="mt-6 space-y-3">
        {loading ? <p className="text-sm text-neutral-500">در حال بارگذاری...</p> : items.length === 0 ? <div className="rounded-2xl border border-dashed border-neutral-300 bg-white p-10 text-center text-sm text-neutral-500">هنوز اعلانی ندارید.</div> : items.map(item => <article key={item.id} className={item.readAt ? "rounded-2xl border border-neutral-200 bg-white p-5" : "rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5"}>
          <div className="flex items-start justify-between gap-3"><div><h2 className="font-bold">{item.title}</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-neutral-700">{item.body}</p><time className="mt-3 block text-xs text-neutral-400">{new Date(item.createdAt).toLocaleString("fa-IR")}</time></div>{!item.readAt && <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-600" aria-label="خوانده‌نشده" />}</div>
          <div className="mt-4 flex flex-wrap gap-3">{item.href && <Link href={item.href} onClick={() => { if (!item.readAt) void markRead(item.id); }} className="text-sm font-bold text-emerald-800 hover:underline">مشاهده جزئیات</Link>}{!item.readAt && <button disabled={busy} onClick={() => markRead(item.id)} className="text-sm text-neutral-500 hover:underline">علامت‌گذاری به‌عنوان خوانده‌شده</button>}</div>
        </article>)}
      </section>
    </div>
  </main>;
}
