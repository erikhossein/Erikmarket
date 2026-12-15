"use client";

import { useEffect, useState } from "react";

type Message = { id: string; body: string; isStaff: boolean; createdAt: string; author: { name: string } };
type Ticket = { id: string; subject: string; status: string; createdAt: string; user: { name: string; email: string | null; phone: string | null }; messages: Message[] };
const statuses = [{ value: "OPEN", label: "باز" }, { value: "WAITING_CUSTOMER", label: "منتظر مشتری" }, { value: "RESOLVED", label: "پاسخ داده‌شده" }, { value: "CLOSED", label: "بسته‌شده" }];

export default function SupportManager() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [status, setStatus] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [nextStatus, setNextStatus] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    const response = await fetch(`/api/admin/support-tickets${status ? `?status=${status}` : ""}`, { credentials: "include", cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "دریافت تیکت‌ها ناموفق بود.");
    setTickets(data.tickets || []);
  }
  useEffect(() => { load().catch(e => setError(e.message)); }, [status]);

  async function update(ticket: Ticket) {
    setBusy(ticket.id); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/support-tickets", { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ticketId: ticket.id, message: drafts[ticket.id] || "", status: nextStatus[ticket.id] || (drafts[ticket.id] ? "WAITING_CUSTOMER" : ticket.status) }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "ثبت تغییرات ناموفق بود.");
      setDrafts(old => ({ ...old, [ticket.id]: "" }));
      setNotice("پاسخ و وضعیت تیکت به‌روزرسانی شد.");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "عملیات ناموفق بود."); }
    finally { setBusy(""); }
  }

  return <div dir="rtl" className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-black">مرکز پشتیبانی</h1><p className="mt-1 text-sm text-neutral-500">مدیریت درخواست‌ها و پاسخ‌گویی به مشتریان</p></div>
      <select value={status} onChange={e => setStatus(e.target.value)} className="rounded-xl border border-neutral-200 bg-white p-3 text-sm"><option value="">همه وضعیت‌ها</option>{statuses.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}</select>
    </div>
    {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}{notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
    {tickets.length === 0 ? <div className="rounded-2xl border border-dashed border-neutral-300 p-10 text-center text-sm text-neutral-500">درخواستی برای نمایش وجود ندارد.</div> : tickets.map(ticket => <article key={ticket.id} className="rounded-2xl border border-neutral-200 bg-white p-5">
      <div className="flex flex-wrap justify-between gap-3"><div><h2 className="font-bold">{ticket.subject}</h2><p className="mt-1 text-xs text-neutral-500">{ticket.user.name} · {ticket.user.email || ticket.user.phone || "بدون راه ارتباطی"} · {new Date(ticket.createdAt).toLocaleString("fa-IR")}</p></div><span className="rounded-full bg-neutral-100 px-3 py-1 text-xs">{statuses.find(s => s.value === ticket.status)?.label || ticket.status}</span></div>
      <div className="mt-4 space-y-3">{ticket.messages.map(m => <div key={m.id} className={m.isStaff ? "rounded-xl bg-emerald-50 p-4" : "rounded-xl bg-neutral-50 p-4"}><div className="text-xs font-bold text-neutral-500">{m.isStaff ? "پشتیبانی" : ticket.user.name} · {new Date(m.createdAt).toLocaleString("fa-IR")}</div><p className="mt-2 whitespace-pre-wrap text-sm leading-7">{m.body}</p></div>)}</div>
      <div className="mt-4 grid gap-3"><textarea value={drafts[ticket.id] || ""} onChange={e => setDrafts(old => ({ ...old, [ticket.id]: e.target.value }))} maxLength={4000} rows={3} placeholder="پاسخ برای مشتری (اختیاری)" className="rounded-xl border border-neutral-200 p-3 text-sm" /><div className="flex flex-wrap items-center justify-between gap-3"><select value={nextStatus[ticket.id] || (drafts[ticket.id] ? "WAITING_CUSTOMER" : ticket.status)} onChange={e => setNextStatus(old => ({ ...old, [ticket.id]: e.target.value }))} className="rounded-xl border border-neutral-200 p-3 text-sm">{statuses.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}</select><button disabled={busy === ticket.id} onClick={() => update(ticket)} className="rounded-xl bg-neutral-950 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{busy === ticket.id ? "در حال ثبت..." : "ثبت پاسخ و وضعیت"}</button></div></div>
    </article>)}
  </div>;
}
