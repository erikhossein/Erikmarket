"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function CancelUnpaidOrderButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function cancelOrder() {
    if (busy || !window.confirm("سفارش پرداخت‌نشده لغو شود؟ موجودی محصولات آزاد خواهد شد.")) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/account/orders/${encodeURIComponent(orderId)}/cancel`, {
        method: "POST",
        credentials: "include",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "لغو سفارش انجام نشد.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "لغو سفارش انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4">
      <button
        type="button"
        onClick={cancelOrder}
        disabled={busy}
        className="rounded-lg border border-red-200 px-4 py-2 text-sm font-bold text-red-700 disabled:opacity-50"
      >
        {busy ? "در حال لغو..." : "لغو سفارش پرداخت‌نشده"}
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
