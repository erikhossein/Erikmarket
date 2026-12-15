"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getInternalNotificationHref } from "@/lib/notification-href.mjs";
import { filterAdminNotifications } from "@/lib/admin-notification-filter.mjs";

type AdminNotification = {
  id: string;
  title: string;
  body: string;
  href: string | null;
  readAt: string | null;
  createdAt: string;
};

export default function AdminNotificationsManager() {
  const [items, setItems] = useState<AdminNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const response = await fetch("/api/account/notifications", {
      credentials: "include",
      cache: "no-store",
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "دریافت اعلان‌ها ناموفق بود.");
    }
    setItems(Array.isArray(data.notifications) ? data.notifications : []);
    setUnreadCount(Number(data.unreadCount) || 0);
  }, []);

  useEffect(() => {
    let active = true;
    load()
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "دریافت اعلان‌ها ناموفق بود.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [load]);

  async function markRead(notificationId?: string) {
    setBusy(notificationId || "all");
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/account/notifications", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(notificationId ? { notificationId } : { markAll: true }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "ثبت وضعیت اعلان ناموفق بود.");
      await load();
      setNotice(notificationId ? "اعلان خوانده‌شده علامت‌گذاری شد." : "همه اعلان‌ها خوانده‌شده علامت‌گذاری شدند.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "عملیات ناموفق بود.");
    } finally {
      setBusy("");
    }
  }

  const visibleItems = filterAdminNotifications(items, filter);

  return (
    <section dir="rtl" className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-sm font-bold text-rose-700">مرکز پیام‌های سیستم</div>
          <h1 className="mt-2 text-2xl font-black md:text-3xl">اعلان‌های مدیریتی</h1>
          <p className="mt-2 text-sm text-slate-600">رویدادهای مهم فروشگاه و درخواست‌های جدید را از این بخش پیگیری کنید.</p>
        </div>
        <div className="rounded-2xl border border-rose-100 bg-white px-5 py-3">
          <div className="text-2xl font-black text-rose-700">{unreadCount.toLocaleString("fa-IR")}</div>
          <div className="text-xs text-slate-500">خوانده‌نشده</div>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-3">
        <div className="flex gap-2">
          <button type="button" onClick={() => setFilter("all")} className={filter === "all" ? "rounded-xl bg-slate-950 px-4 py-2 text-sm font-bold text-white" : "rounded-xl bg-slate-100 px-4 py-2 text-sm"}>همه اعلان‌ها</button>
          <button type="button" onClick={() => setFilter("unread")} className={filter === "unread" ? "rounded-xl bg-slate-950 px-4 py-2 text-sm font-bold text-white" : "rounded-xl bg-slate-100 px-4 py-2 text-sm"}>خوانده‌نشده‌ها</button>
        </div>
        <button type="button" disabled={busy !== "" || unreadCount === 0} onClick={() => void markRead()} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold disabled:opacity-40">خواندن همه</button>
      </div>

      {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}

      {loading ? <div className="rounded-2xl border bg-white p-10 text-center text-sm text-slate-500">در حال دریافت اعلان‌ها...</div>
        : visibleItems.length === 0 ? <div className="rounded-2xl border border-dashed bg-white p-12 text-center text-sm text-slate-500">{filter === "unread" ? "اعلان خوانده‌نشده‌ای وجود ندارد." : "هنوز اعلانی برای این حساب ثبت نشده است."}</div>
        : <div className="space-y-3">
          {visibleItems.map((item) => {
            const internalHref = getInternalNotificationHref(item.href);
            return (
              <article key={item.id} className={item.readAt ? "rounded-2xl border border-slate-200 bg-white p-5" : "rounded-2xl border border-rose-200 bg-rose-50/50 p-5"}>
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-bold">{item.title}</h2>
                      {!item.readAt && <span className="rounded-full bg-rose-100 px-2 py-1 text-[11px] font-bold text-rose-700">جدید</span>}
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-700">{item.body}</p>
                    <time className="mt-3 block text-xs text-slate-400">{new Date(item.createdAt).toLocaleString("fa-IR")}</time>
                  </div>
                  {!item.readAt && <span aria-label="خوانده‌نشده" className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-rose-600" />}
                </div>
                <div className="mt-4 flex flex-wrap gap-4">
                  {internalHref && <Link href={internalHref} onClick={() => { if (!item.readAt) void markRead(item.id); }} className="text-sm font-bold text-rose-700 hover:underline">رفتن به بخش مربوط ←</Link>}
                  {!item.readAt && <button type="button" disabled={busy !== ""} onClick={() => void markRead(item.id)} className="text-sm text-slate-500 hover:underline disabled:opacity-40">{busy === item.id ? "در حال ثبت..." : "علامت‌گذاری به‌عنوان خوانده‌شده"}</button>}
                </div>
              </article>
            );
          })}
        </div>}
      <p className="text-xs leading-6 text-slate-500">اعلان‌ها فقط متعلق به حساب مدیریتی واردشده هستند و وضعیت خواندن هر مدیر مستقل ذخیره می‌شود.</p>
    </section>
  );
}
