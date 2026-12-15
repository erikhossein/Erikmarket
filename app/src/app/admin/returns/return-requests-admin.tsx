"use client";

import { useCallback, useEffect, useState } from "react";

type ReturnRequest = {
  id: string;
  reason: string;
  description: string | null;
  status: string;
  adminNote: string | null;
  refundDraftAmount: string | null;
  refundShippingAmount: string | null;
  refundFinancialNote: string | null;
  refundTransferReference: string | null;
  refundPaidAt: string | null;
  createdAt: string;
  items: { id: string; orderItemId: string; quantity: number; productName: string; purchasedQuantity: number; unitPrice: string | null }[];
  sellerNotes: { id: string; sellerId: string; note: string; updatedAt: string; seller: { id: string; storeName: string } }[];
  user: { name: string; phone: string | null; email: string | null };
  order: { orderNumber: string; status: string; totalAmount: string | number; shippingAmount: string | number };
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
  const [canManageRefundDraft, setCanManageRefundDraft] = useState(false);
  const [canProcessRefund, setCanProcessRefund] = useState(false);
  const [refundAmounts, setRefundAmounts] = useState<Record<string, string>>({});
  const [refundShippingAmounts, setRefundShippingAmounts] = useState<Record<string, string>>({});
  const [refundNotes, setRefundNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/return-requests");
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "دریافت درخواست‌ها ناموفق بود");
      setItems(data.returnRequests);
      setCanManageRefundDraft(Boolean(data.canManageRefundDraft));
      setCanProcessRefund(Boolean(data.canProcessRefund));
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

  async function processRefund(id: string) {
    const transferReference = window.prompt("شماره پیگیری انتقال وجه انجام‌شده را وارد کنید:");
    if (!transferReference?.trim()) return;
    if (!window.confirm("آیا انتقال وجه بازپرداخت واقعاً انجام شده است؟ فقط پس از انتقال واقعی تأیید کنید.")) return;
    setBusy(id);
    setError("");
    try {
      const response = await fetch("/api/admin/return-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action: "PROCESS_REFUND", transferReference }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "ثبت بازپرداخت ناموفق بود");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطای ثبت بازپرداخت");
    } finally {
      setBusy("");
    }
  }

  async function saveRefundDraft(id: string) {
    setBusy(id);
    setError("");
    try {
      const response = await fetch("/api/admin/return-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          action: "SAVE_REFUND_DRAFT",
          refundDraftAmount: refundAmounts[id] ?? items.find((item) => item.id === id)?.refundDraftAmount ?? "",
          refundShippingAmount: refundShippingAmounts[id] ?? items.find((item) => item.id === id)?.refundShippingAmount ?? "0",
          refundFinancialNote: refundNotes[id] ?? items.find((item) => item.id === id)?.refundFinancialNote ?? "",
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "ذخیره پیش‌نویس مالی ناموفق بود");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطای ذخیره پیش‌نویس مالی");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="break-words text-xl font-black sm:text-2xl">درخواست‌های مرجوعی</h1>
          <p className="mt-1 text-sm text-slate-500">بررسی درخواست‌ها و ثبت وضعیت دریافت کالای مرجوعی</p>
        </div>
        <button onClick={() => void load()} className="rounded-lg border bg-white px-4 py-2 text-sm">بروزرسانی</button>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {loading ? <p className="rounded-xl bg-white p-6">در حال دریافت اطلاعات...</p> :
        items.length === 0 ? <p className="rounded-xl bg-white p-6 text-slate-500">درخواستی ثبت نشده است.</p> :
        <div className="space-y-4">
          {items.map((item) => (
            <article key={item.id} className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h2 className="break-words font-bold">سفارش {item.order.orderNumber}</h2>
                  <p className="mt-1 break-words text-sm text-slate-500">{item.user.name} · {item.user.phone || item.user.email || "بدون اطلاعات تماس"}</p>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">{statusLabels[item.status] || item.status}</span>
              </div>
              <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
                <p>دلیل: {reasonLabels[item.reason] || item.reason}</p>
                <p>مبلغ سفارش: {Number(item.order.totalAmount).toLocaleString("fa-IR")} تومان</p>
                <p>ثبت: {new Date(item.createdAt).toLocaleDateString("fa-IR")}</p>
              </div>
              <div className="mt-3 rounded-lg bg-slate-50 p-3">
                <p className="text-sm font-bold">اقلام انتخاب‌شده برای مرجوعی</p>
                {item.items.map((entry) => (
                  <p key={entry.id} className="mt-2 break-words text-sm">
                    {entry.productName} · تعداد مرجوعی: {entry.quantity} از {entry.purchasedQuantity}{entry.unitPrice !== null ? ` · قیمت واحد: ${Number(entry.unitPrice).toLocaleString("fa-IR")} تومان` : ""}
                  </p>
                ))}
              </div>
              {item.description && <p className="mt-3 break-words rounded-lg bg-slate-50 p-3 text-sm">{item.description}</p>}
              {item.sellerNotes?.length > 0 && (
                <section className="mt-3 space-y-2 rounded-xl border border-amber-100 bg-amber-50 p-3" aria-label="توضیحات فروشندگان درباره مرجوعی">
                  <h3 className="text-sm font-bold text-amber-950">توضیحات فروشندگان</h3>
                  {item.sellerNotes.map((sellerNote) => (
                    <div key={sellerNote.id} className="rounded-lg bg-white/80 p-3">
                      <div className="flex flex-wrap justify-between gap-2 text-xs font-bold text-amber-900">
                        <span>{sellerNote.seller.storeName}</span>
                        <time dateTime={sellerNote.updatedAt}>{new Date(sellerNote.updatedAt).toLocaleString("fa-IR")}</time>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-800">{sellerNote.note}</p>
                    </div>
                  ))}
                </section>
              )}
              {item.adminNote && <p className="mt-2 break-words text-sm text-slate-600">یادداشت قبلی: {item.adminNote}</p>}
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
              {item.status === "RECEIVED" && (
                <div className="mt-4 min-w-0 rounded-lg border border-amber-200 bg-amber-50 p-3 sm:p-4">
                  <h3 className="font-bold text-sm">پیش‌نویس مالی بازپرداخت</h3>
                  <p className="mt-1 text-xs text-amber-800">این مبلغ صرفاً برای بررسی داخلی ثبت می‌شود و به معنی تأیید نهایی یا انتقال وجه نیست.</p>
                  {canManageRefundDraft ? (
                    <>
                      <label className="mt-3 block text-sm font-medium" htmlFor={`refund-amount-${item.id}`}>مبلغ پیشنهادی (تومان)</label>
                      <input
                        id={`refund-amount-${item.id}`}
                        type="number"
                        min="0.01"
                        max={Number(item.order.totalAmount)}
                        step="0.01"
                        value={refundAmounts[item.id] ?? item.refundDraftAmount ?? ""}
                        onChange={(event) => setRefundAmounts((current) => ({ ...current, [item.id]: event.target.value }))}
                        className="mt-1 w-full rounded-lg border bg-white p-2 text-sm"
                        placeholder="مبلغ پیشنهادی"
                      />
                      <label className="mt-3 block text-sm font-medium" htmlFor={"refund-shipping-" + item.id}>از مبلغ بالا، سهم بازپرداخت هزینه ارسال (تومان)</label>
                      <input
                        id={"refund-shipping-" + item.id}
                        type="number"
                        min="0"
                        max={Number(item.order.shippingAmount)}
                        step="0.01"
                        value={refundShippingAmounts[item.id] ?? item.refundShippingAmount ?? "0"}
                        onChange={(event) => setRefundShippingAmounts((current) => ({ ...current, [item.id]: event.target.value }))}
                        className="mt-1 w-full rounded-lg border bg-white p-2 text-sm"
                        placeholder="در صورت عدم بازپرداخت ارسال، صفر"
                      />
                      <label className="mt-3 block text-sm font-medium" htmlFor={`refund-note-${item.id}`}>یادداشت مالی</label>
                      <textarea
                        id={`refund-note-${item.id}`}
                        maxLength={1000}
                        rows={2}
                        value={refundNotes[item.id] ?? item.refundFinancialNote ?? ""}
                        onChange={(event) => setRefundNotes((current) => ({ ...current, [item.id]: event.target.value }))}
                        className="mt-1 w-full rounded-lg border bg-white p-2 text-sm"
                        placeholder="توضیحات بررسی مالی"
                      />
                      <button
                        disabled={busy === item.id || !(refundAmounts[item.id] ?? item.refundDraftAmount)}
                        onClick={() => void saveRefundDraft(item.id)}
                        className="mt-3 rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                      >ذخیره پیش‌نویس مالی</button>
                    </>
                  ) : (
                    <p className="mt-2 text-xs text-slate-600">برای مشاهده یا ویرایش جزئیات مالی، دسترسی مالی لازم است.</p>
                  )}
                  {item.refundDraftAmount && <p className="mt-2 text-sm font-bold">مبلغ کل: {Number(item.refundDraftAmount).toLocaleString("fa-IR")} تومان · سهم ارسال: {Number(item.refundShippingAmount || 0).toLocaleString("fa-IR")} تومان</p>}
                  {item.refundFinancialNote && <p className="mt-1 text-sm">یادداشت مالی: {item.refundFinancialNote}</p>}
                  {canProcessRefund && item.refundDraftAmount && (
                    <button
                      disabled={busy === item.id}
                      onClick={() => void processRefund(item.id)}
                      className="mt-3 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                    >ثبت انتقال انجام‌شده و کسر سهم فروشنده</button>
                  )}
                </div>
              )}
              {item.status === "REFUNDED" && (
                <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm">
                  <p className="font-bold">بازپرداخت ثبت‌شده: {Number(item.refundDraftAmount || 0).toLocaleString("fa-IR")} تومان</p>
                  {item.refundTransferReference && <p className="mt-1 break-all">شناسه انتقال: {item.refundTransferReference}</p>}
                  {item.refundPaidAt && <p className="mt-1">تاریخ ثبت: {new Date(item.refundPaidAt).toLocaleString("fa-IR")}</p>}
                </div>
              )}
            </article>
          ))}
        </div>}
      <p className="text-xs text-slate-500">ثبت بازپرداخت در این پنل فقط پس از انتقال واقعی وجه و با شماره پیگیری انجام می‌شود؛ این عملیات به‌تنهایی وجهی منتقل نمی‌کند.</p>
    </div>
  );
}
