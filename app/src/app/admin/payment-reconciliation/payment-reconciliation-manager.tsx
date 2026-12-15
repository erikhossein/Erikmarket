"use client";

import { useEffect, useState } from "react";

type Payment = {
  id: string;
  amount: string;
  gateway: string | null;
  referenceId: string | null;
  createdAt: string;
  ageMinutes: number;
  reconciliationType: "REQUEST_RESULT_UNKNOWN" | "CALLBACK_OR_VERIFY_PENDING" | "SETTLEMENT_RESULT_UNKNOWN";
  order: { orderNumber: string; status: string; user: { name: string } };
};

export default function PaymentReconciliationManager() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [canVerifyPayments, setCanVerifyPayments] = useState(false);
  const [loading, setLoading] = useState(true);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/payment-reconciliation", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "دریافت فهرست پرداخت‌ها ناموفق بود");
      setPayments(data.payments || []);
      setCanVerifyPayments(Boolean(data.canVerifyPayments));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "خطا در دریافت اطلاعات");
    } finally {
      setLoading(false);
    }
  }

  async function verify(paymentId: string) {
    setVerifyingId(paymentId);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/payment-reconciliation/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "استعلام پرداخت ناموفق بود");
      setNotice(data.message || "استعلام انجام شد.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "خطا در استعلام پرداخت");
    } finally {
      setVerifyingId(null);
    }
  }

  async function markFailedManually(paymentId: string) {
    const evidence = window.prompt("پس از بررسی پنل پذیرنده درگاه مربوط و اطمینان از اینکه هیچ وجهی دریافت نشده، نتیجه بررسی را بنویسید:");
    if (!evidence?.trim() || evidence.trim().length < 10) return;
    if (!window.confirm("تأیید می‌کنی که در پنل پذیرنده هیچ پرداختی برای این سفارش ثبت نشده و اجازه می‌دهی تلاش پرداخت ناموفق شود؟")) return;

    setVerifyingId(paymentId);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/payment-reconciliation/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId, action: "MARK_FAILED_MANUAL", evidence: evidence.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "ثبت نتیجه بررسی دستی ناموفق بود");
      setNotice(data.message || "نتیجه بررسی دستی ثبت شد.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "خطا در ثبت نتیجه بررسی دستی");
    } finally {
      setVerifyingId(null);
    }
  }
  async function markSuccessManually(paymentId: string) {
    const evidence = window.prompt("پس از بررسی پنل پذیرنده ترب‌پی و اطمینان از تسویه موفق وجه، مستندات بررسی را بنویسید:");
    if (!evidence?.trim() || evidence.trim().length < 10) return;
    if (!window.confirm("تأیید می‌کنی که در پنل پذیرنده، همین تراکنش با مبلغ سفارش با موفقیت تسویه شده است و سفارش نهایی شود؟")) return;

    setVerifyingId(paymentId);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/payment-reconciliation/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId, action: "MARK_SUCCESS_MANUAL", evidence: evidence.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "ثبت تأیید دستی ناموفق بود");
      setNotice(data.message || "تأیید دستی ثبت شد.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "خطا در ثبت تأیید دستی");
    } finally {
      setVerifyingId(null);
    }
  }

  useEffect(() => { void load(); }, []);

  return (
    <main dir="rtl" className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="break-words text-xl font-black sm:text-2xl">تطبیق پرداخت‌های نامشخص</h1>
          <p className="mt-2 text-sm text-gray-500">تلاش‌های پرداختی زیبال و ترب‌پی که بیش از ده دقیقه در انتظار نتیجه مانده‌اند</p>
        </div>
        <button onClick={() => void load()} disabled={loading || verifyingId !== null} className="rounded-xl border px-4 py-2 text-sm font-bold disabled:opacity-50">
          تازه‌سازی
        </button>
      </header>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-7 text-amber-900">
        برای پرداخت‌های دارای شناسه پیگیری، استعلام از سرویس مربوط انجام می‌شود. پرداخت ترب‌پی فقط پس از تأیید و تسویه سمت سرور نهایی می‌شود. نتیجه‌های مبهم یا بدون شناسه پیگیری تا بررسی پنل پذیرنده باز می‌مانند.
      </div>

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
      {loading ? (
        <div className="rounded-xl border bg-white p-6 text-center">در حال دریافت اطلاعات...</div>
      ) : payments.length === 0 ? (
        <div className="rounded-xl border bg-white p-8 text-center text-sm text-gray-500">موردی برای تطبیق وجود ندارد.</div>
      ) : (
        <div className="space-y-3">
          {payments.map((payment) => (
            <article key={payment.id} className="min-w-0 space-y-3 rounded-2xl border bg-white p-4 sm:p-5">
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <strong className="min-w-0 break-words">سفارش {payment.order.orderNumber}</strong>
                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                  {payment.reconciliationType === "REQUEST_RESULT_UNKNOWN"
                    ? "نتیجه ایجاد درخواست نامشخص"
                    : payment.reconciliationType === "SETTLEMENT_RESULT_UNKNOWN"
                      ? "نتیجه تسویه ترب‌پی نامشخص"
                      : "در انتظار تأیید نهایی"}
                </span>
              </div>
              <div className="grid min-w-0 gap-2 text-sm sm:grid-cols-2">
                <p>مشتری: {payment.order.user.name}</p>
                <p>مبلغ: {Number(payment.amount).toLocaleString("fa-IR")} تومان</p>
                <p>وضعیت درگاه: {payment.gateway || "ثبت نشده"}</p>
                <p className="break-all">شناسه پیگیری: {payment.referenceId || "هنوز دریافت نشده"}</p>
                <p>مدت انتظار: {payment.ageMinutes.toLocaleString("fa-IR")} دقیقه</p>
                <p>زمان ثبت: {new Date(payment.createdAt).toLocaleString("fa-IR")}</p>
              </div>
              <p className="break-all text-xs text-gray-400">شناسه داخلی پرداخت: {payment.id}</p>
              {payment.gateway === "TOROBPAY_SETTLING" && payment.referenceId && canVerifyPayments ? (
                <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-3">
                  <p className="text-sm leading-6 text-amber-900">درخواست تسویه به ترب‌پی ارسال شده اما ثبت نتیجه در فروشگاه قطعی نشده است. برای جلوگیری از تسویه تکراری، استعلام خودکار غیرفعال است. ابتدا پنل پذیرنده را بررسی کن.</p>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => void markSuccessManually(payment.id)} disabled={verifyingId !== null || payment.ageMinutes < 10}
                      className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                      {verifyingId === payment.id ? "در حال ثبت..." : "تأیید تسویه موفق در پنل"}
                    </button>
                    <button onClick={() => void markFailedManually(payment.id)} disabled={verifyingId !== null || payment.ageMinutes < 10}
                      className="rounded-xl border border-amber-700 px-4 py-2 text-sm font-bold text-amber-900 disabled:opacity-50">
                      ثبت عدم دریافت وجه
                    </button>
                  </div>
                </div>
              ) : canVerifyPayments && (payment.gateway === "ZIBAL" || payment.gateway === "TOROBPAY") && payment.referenceId ? (
                <button
                  onClick={() => void verify(payment.id)}
                  disabled={verifyingId !== null}
                  className="rounded-xl bg-gray-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                >
                  {verifyingId === payment.id ? "در حال استعلام..." : payment.gateway === "TOROBPAY" ? "استعلام و تسویه با ترب‌پی" : "استعلام و تطبیق با زیبال"}
                </button>
              ) : ["ZIBAL_REQUESTING", "TOROBPAY_REQUESTING"].includes(payment.gateway || "") && !payment.referenceId && canVerifyPayments ? (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-amber-700">ابتدا پنل پذیرنده مربوط را بررسی کن. فقط اگر مطمئن شدی وجهی دریافت نشده، نتیجه را ثبت کن.</p>
                  <button
                    onClick={() => void markFailedManually(payment.id)}
                    disabled={verifyingId !== null || payment.ageMinutes < 10}
                    className="rounded-xl border border-amber-600 px-4 py-2 text-sm font-bold text-amber-800 disabled:opacity-50"
                  >
                    {verifyingId === payment.id ? "در حال ثبت..." : "ثبت عدم پرداخت پس از بررسی درگاه"}
                  </button>
                </div>
              ) : !["ZIBAL", "TOROBPAY"].includes(payment.gateway || "") || !payment.referenceId ? (
                <p className="text-xs font-medium text-amber-700">این مورد شناسه پیگیری ندارد؛ از پنل پذیرنده مربوط بررسی شود.</p>
              ) : !canVerifyPayments ? (
                <p className="text-xs text-gray-500">برای استعلام پرداخت، دسترسی مالی لازم است.</p>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
