"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type ReturnableItem = { id: string; productName: string; purchasedQuantity: number; remainingQuantity: number };

export default function ReturnRequestForm({ orderId, items }: { orderId: string; items: ReturnableItem[] }) {
  const [reason, setReason] = useState("DAMAGED");
  const [description, setDescription] = useState("");
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const router = useRouter();
  const selectedItems = items
    .filter((item) => (quantities[item.id] ?? 0) > 0)
    .map((item) => ({ orderItemId: item.id, quantity: quantities[item.id] }));

  async function submit() {
    if (selectedItems.length === 0) {
      setError("حداقل یک کالا و تعداد آن را انتخاب کنید.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch(`/api/account/orders/${orderId}/return`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, description, items: selectedItems }),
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
      <h3 className="font-bold">درخواست مرجوعی کالا</h3>
      <p className="mt-1 text-xs text-gray-600">کالاها و تعداد موردنظر برای مرجوعی را انتخاب کنید.</p>
      <div className="mt-3 space-y-3">
        {items.map((item) => (
          <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-orange-100 bg-white p-3">
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm font-bold">{item.productName}</p>
              <p className="mt-1 text-xs text-gray-500">خرید: {item.purchasedQuantity} · قابل مرجوعی: {item.remainingQuantity}</p>
            </div>
            <label className="flex items-center gap-2 text-sm" htmlFor={`return-qty-${item.id}`}>
              تعداد
              <input
                id={`return-qty-${item.id}`}
                type="number"
                min={0}
                max={item.remainingQuantity}
                step={1}
                value={quantities[item.id] ?? 0}
                onChange={(event) => {
                  const value = event.target.value === "" ? 0 : Number(event.target.value);
                  setQuantities((current) => ({ ...current, [item.id]: Number.isSafeInteger(value) ? Math.min(item.remainingQuantity, Math.max(0, value)) : 0 }));
                }}
                className="w-20 rounded-lg border p-2 text-center"
              />
            </label>
          </div>
        ))}
      </div>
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
      <button type="button" disabled={submitting || selectedItems.length === 0} onClick={submit} className="mt-3 rounded-lg bg-gray-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
        {submitting ? "در حال ثبت..." : "ثبت درخواست مرجوعی"}
      </button>
      <p className="mt-2 text-xs text-gray-600">ثبت درخواست به معنی تأیید مرجوعی یا انجام بازپرداخت نیست.</p>
    </div>
  );
}
