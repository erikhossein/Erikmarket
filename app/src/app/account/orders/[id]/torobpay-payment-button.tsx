"use client";

import { useState } from "react";

export default function TorobPayPaymentButton({ orderId }: { orderId: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function startPayment() {
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/payments/torobpay/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      const data = await response.json();
      if (!response.ok || typeof data.paymentUrl !== "string") {
        throw new Error(data.error || "شروع پرداخت ترب‌پی ناموفق بود.");
      }
      window.location.assign(data.paymentUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ارتباط با ترب‌پی برقرار نشد.");
      setLoading(false);
    }
  }

  return (
    <div>
      {error && <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <button
        type="button"
        onClick={startPayment}
        disabled={loading}
        className="w-full rounded-xl bg-[#e11d48] px-5 py-3 font-bold text-white disabled:opacity-60"
      >
        {loading ? "در حال اتصال به ترب‌پی..." : "پرداخت اعتباری با ترب‌پی"}
      </button>
    </div>
  );
}
