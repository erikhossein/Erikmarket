"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function ReturnRequestForm({ orderId }: { orderId: string }) {
  const [reason, setReason] = useState("DAMAGED");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const router = useRouter();

  async function submit() {
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch(`/api/account/orders/${orderId}/return`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, description }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "ثبت درخواست ناموفق بود.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطای غیرمنتظره رخ داد.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mt-5 rounded-xl border border-orange-200 bg-orange-50 p-4">
      <h3 className="font-bold">درخواست مرجوعی سفارش</h3>
      <label className="mt-3 block text-sm font-medium" htmlFor="return-reason">دلیل مرجوعی</label>
      <select id="return-reason" value={reason} onChange={(event) => setReason(event.target.value)} className="mt-1 w-full rounded-lg border bg-white p-2">
        <option value="DAMAGED">کالا آسیب‌دیده است</option>
        <option value="WRONG_ITEM">کالای اشتباه ارسال شده</option>
        <option value="NOT_AS_DESCRIBED">مغایرت با توضیحات</option>
        <option value="OTHER">سایر موارد</option>
      </select>
      <label className="mt-3 block text-sm font-medium" htmlFor="return-description">توضیحات (اختیاری)</label>
      <textarea id="return-description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={1000} rows={3} className="mt-1 w-full rounded-lg border bg-white p-2" />
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      <button type="button" disabled={submitting} onClick={submit} className="mt-3 rounded-lg bg-gray-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
        {submitting ? "در حال ثبت..." : "ثبت درخواست مرجوعی"}
      </button>
      <p className="mt-2 text-xs text-gray-600">ثبت درخواست به معنی تأیید مرجوعی یا انجام بازپرداخت نیست.</p>
    </div>
  );
}
