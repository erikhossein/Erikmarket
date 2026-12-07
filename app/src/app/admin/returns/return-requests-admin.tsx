"use client";

import { useCallback, useEffect, useState } from "react";

type ReturnRequest = {
  id: string;
  reason: string;
  description: string | null;
  status: string;
  adminNote: string | null;
  createdAt: string;
  user: { name: string; phone: string | null; email: string | null };
  order: { orderNumber: string; status: string; totalAmount: string | number };
};

const reasonLabels: Record<string, string> = {
  DAMAGED: "کالای آسیب‌دیده",
  WRONG_ITEM: "کالای اشتباه",
  NOT_AS_DESCRIBED: "مغایرت با توضیحات",
  OTHER: "سایر موارد",
};
const statusLabels: Record<string, string> = {
  PENDING: "در انتظار بررسی",
  APPROVED: "تأیید شده",
  REJECTED: "رد شده",
  RECEIVED: "کالا دریافت شده",
  REFUNDED: "بازپرداخت شده",
};

export default function ReturnRequestsAdmin() {
  const [items, setItems] = useState<ReturnRequest[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/return-requests");
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "دریافت درخواست‌ها ناموفق بود");
      setItems(data.returnRequests);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطای دریافت اطلاعات");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function changeStatus(id: string, status: string) {
    setBusy(id);
    setError("");
    try {
      const response = await fetch("/api/admin/return-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status, adminNote: notes[id] || "" }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "تغییر وضعیت ناموفق بود");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطای ثبت تغییرات");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">درخواست‌های مرجوعی</h1>
          <p className="mt-1 text-sm text-slate-500">بررسی درخواست‌ها و ثبت وضعیت دریافت کالای مرجوعی</p>
        </div>
        <button onClick={() => void load()} className="rounded-lg border bg-white px-4 py-2 text-sm">بروزرسانی</button>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {loading ? <p className="rounded-xl bg-white p-6">در حال دریافت اطلاعات...</p> :
        items.length === 0 ? <p className="rounded-xl bg-white p-6 text-slate-500">درخواستی ثبت نشده است.</p> :
        <div className="space-y-4">
          {items.map((item) => (
            <article key={item.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-bold">سفارش {item.order.orderNumber}</h2>
                  <p className="mt-1 text-sm text-slate-500">{item.user.name} · {item.user.phone || item.user.email || "بدون اطلاعات تماس"}</p>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">{statusLabels[item.status] || item.status}</span>
              </div>
              <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
                <p>دلیل: {reasonLabels[item.reason] || item.reason}</p>
                <p>مبلغ سفارش: {Number(item.order.totalAmount).toLocaleString("fa-IR")} تومان</p>
                <p>ثبت: {new Date(item.createdAt).toLocaleDateString("fa-IR")}</p>
              </div>
              {item.description && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm">{item.description}</p>}
              {item.adminNote && <p className="mt-2 text-sm text-slate-600">یادداشت قبلی: {item.adminNote}</p>}
              {["PENDING", "APPROVED"].includes(item.status) && (
                <div className="mt-4 border-t pt-4">
                  <label className="block text-sm font-medium" htmlFor={`note-${item.id}`}>یادداشت مدیر</label>
                  <textarea id={`note-${item.id}`} maxLength={1000} value={notes[item.id] ?? item.adminNote ?? ""} onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))} rows={2} className="mt-1 w-full rounded-lg border p-2 text-sm" />
                  <div className="mt-3 flex flex-wrap gap-2">
                    {item.status === "PENDING" && <>
                      <button disabled={busy === item.id} onClick={() => void changeStatus(item.id, "APPROVED")} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">تأیید درخواست</button>
                      <button disabled={busy === item.id} onClick={() => void changeStatus(item.id, "REJECTED")} className="rounded-lg bg-red-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">رد درخواست</button>
                    </>}
                    {item.status === "APPROVED" && <button disabled={busy === item.id} onClick={() => void changeStatus(item.id, "RECEIVED")} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">ثبت دریافت کالا</button>}
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>}
      <p className="text-xs text-slate-500">تغییر وضعیت به «بازپرداخت شده» در این صفحه فعال نیست؛ ثبت بازپرداخت واقعی تا تکمیل فرآیند مالی و اتصال درگاه انجام نمی‌شود.</p>
    </div>
  );
}
