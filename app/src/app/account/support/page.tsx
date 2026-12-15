"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Message = { id: string; body: string; isStaff: boolean; createdAt: string; author: { name: string } };
type Ticket = { id: string; subject: string; status: string; createdAt: string; messages: Message[] };

const labels: Record<string, string> = { OPEN: "باز", WAITING_CUSTOMER: "منتظر پاسخ شما", RESOLVED: "پاسخ داده‌شده", CLOSED: "بسته‌شده" };

export default function SupportPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    const response = await fetch("/api/account/support", { credentials: "include", cache: "no-store" });
    const data = await response.json();
    if (response.status === 401) { window.location.href = "/login"; return; }
    if (!response.ok) throw new Error(data.error || "دریافت درخواست‌ها ناموفق بود.");
    setTickets(data.tickets || []);
  }
  useEffect(() => { load().catch(e => setError(e.message)).finally(() => setLoading(false)); }, []);

  async function submit(url: string, payload: Record<string, string>, method = "POST") {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "عملیات ناموفق بود.");
      setNotice("پیام شما ثبت شد.");
      await load();
      return true;
    } catch (e) { setError(e instanceof Error ? e.message : "عملیات ناموفق بود."); return false; }
    finally { setBusy(false); }
  }

  return <main dir="rtl" className="min-h-screen bg-neutral-50 px-4 py-8 text-neutral-900 sm:px-6">
    <div className="mx-auto max-w-4xl">
      <Link href="/account" className="text-sm text-neutral-500 hover:underline">← بازگشت به حساب کاربری</Link>
      <h1 className="mt-4 text-2xl font-black">پشتیبانی و تیکت‌ها</h1>
      <p className="mt-2 text-sm text-neutral-500">درخواست خود را ثبت کنید؛ پاسخ تیم پشتیبانی همین‌جا نمایش داده می‌شود.</p>
      <form onSubmit={async e => { e.preventDefault(); if (await submit("/api/account/support", { subject, message })) { setSubject(""); setMessage(""); } }} className="mt-6 grid gap-3 rounded-2xl border border-neutral-200 bg-white p-5">
        <h2 className="font-bold">ثبت درخواست جدید</h2>
        <input value={subject} onChange={e => setSubject(e.target.value)} minLength={4} maxLength={120} required placeholder="موضوع درخواست" className="rounded-xl border border-neutral-200 p-3 text-sm" />
        <textarea value={message} onChange={e => setMessage(e.target.value)} minLength={10} maxLength={4000} required rows={4} placeholder="شرح درخواست خود را بنویسید..." className="rounded-xl border border-neutral-200 p-3 text-sm" />
        <button disabled={busy} className="w-full rounded-xl bg-neutral-950 px-5 py-3 text-sm font-bold text-white disabled:opacity-50 sm:w-fit">{busy ? "در حال ارسال..." : "ثبت تیکت"}</button>
      </form>
      {error && <p role="alert" className="mt-4 text-sm text-rose-600">{error}</p>}
      {notice && <p role="status" className="mt-4 text-sm text-emerald-700">{notice}</p>}
      <section className="mt-7 space-y-4">
        <h2 className="font-bold">درخواست‌های قبلی</h2>
        {loading ? <p className="text-sm text-neutral-500">در حال بارگذاری...</p> : tickets.length === 0 ? <p className="rounded-2xl border border-dashed border-neutral-300 p-8 text-center text-sm text-neutral-500">هنوز تیکتی ثبت نکرده‌اید.</p> : tickets.map(ticket => <article key={ticket.id} className="rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">{ticket.subject}</h3><span className="rounded-full bg-neutral-100 px-3 py-1 text-xs">{labels[ticket.status] || ticket.status}</span></div>
          <div className="mt-4 space-y-3">{ticket.messages.map(item => <div key={item.id} className={item.isStaff ? "rounded-xl bg-emerald-50 p-4" : "rounded-xl bg-neutral-50 p-4"}>
            <div className="flex justify-between gap-2 text-xs text-neutral-500"><b>{item.isStaff ? "پشتیبانی Eriksport" : "شما"}</b><time>{new Date(item.createdAt).toLocaleString("fa-IR")}</time></div>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-7">{item.body}</p>
          </div>)}</div>
          {ticket.status !== "CLOSED" && <form onSubmit={async e => { e.preventDefault(); if (await submit(`/api/account/support/${ticket.id}`, { message: replies[ticket.id] || "" })) setReplies(old => ({ ...old, [ticket.id]: "" })); }} className="mt-4 flex flex-col gap-2 sm:flex-row">
            <input value={replies[ticket.id] || ""} onChange={e => setReplies(old => ({ ...old, [ticket.id]: e.target.value }))} minLength={2} maxLength={4000} required placeholder="پیام جدید..." className="min-w-0 flex-1 rounded-xl border border-neutral-200 p-3 text-sm" />
            <button disabled={busy} className="rounded-xl border border-neutral-300 px-5 py-3 text-sm font-bold disabled:opacity-50">ارسال پاسخ</button>
          </form>}
        </article>)}
      </section>
    </div>
  </main>;
}
