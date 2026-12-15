"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";

type Balance = {
  earned: string;
  pending: string;
  approved: string;
  paid: string;
  available: string;
};

type Payout = {
  id: string;
  amount: string | number;
  status: "PENDING" | "APPROVED" | "PAID" | "REJECTED";
  description?: string | null;
  createdAt: string;
  processedAt?: string | null;
};

const statusLabels: Record<Payout["status"], string> = {
  PENDING: "در انتظار بررسی",
  APPROVED: "تأیید شده",
  PAID: "پرداخت شده",
  REJECTED: "رد شده",
};

const money = (value: string | number) => {
  const numericValue = Number(value);
  return Number.isFinite(numericValue)
    ? `${numericValue.toLocaleString("fa-IR")} تومان`
    : "—";
};

export default function SellerFinancePage() {
  const [balance, setBalance] = useState<Balance | null>(null);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [amount, setAmount] = useState("");
  const [bankDetails, setBankDetails] = useState({ accountHolder: "", bankName: "", shebaNumber: "" });
  const [savingBank, setSavingBank] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/seller/payouts", {
        credentials: "include",
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "دریافت اطلاعات مالی ناموفق بود.");
      }
      setBalance(data.balance);
      setPayouts(data.payouts || []);
      setBankDetails({
        accountHolder: data.bankDetails?.accountHolder || "",
        bankName: data.bankDetails?.bankName || "",
        shebaNumber: data.bankDetails?.shebaNumber || "",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در دریافت اطلاعات");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveBankDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    setSavingBank(true);
    try {
      const response = await fetch("/api/seller/payouts", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bankDetails),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "ذخیره اطلاعات بانکی ناموفق بود.");
      setMessage(data.message || "اطلاعات بانکی ذخیره شد.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ذخیره اطلاعات بانکی ناموفق بود.");
    } finally {
      setSavingBank(false);
    }
  }

  async function submitRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");

    const numericAmount = Number(amount);
    if (!Number.isSafeInteger(numericAmount) || numericAmount <= 0) {
      setError("مبلغ را به‌صورت عدد صحیح و مثبت وارد کنید.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/seller/payouts", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: String(numericAmount) }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "ثبت درخواست تسویه ناموفق بود.");
      }
      setAmount("");
      setMessage(data.message || "درخواست تسویه ثبت شد.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ثبت درخواست ناموفق بود.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <main dir="rtl" role="status" aria-live="polite" className="grid min-h-screen place-items-center bg-slate-50 text-slate-600">در حال دریافت اطلاعات مالی...</main>;
  }

  return (
    <main dir="rtl" aria-labelledby="seller-finance-heading" className="min-h-screen bg-slate-50 px-3 py-5 text-slate-900 sm:px-4 sm:py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/account" className="text-sm text-rose-700 hover:underline">← بازگشت به حساب کاربری</Link>
            <h1 id="seller-finance-heading" className="mt-3 text-xl font-black leading-8 sm:text-2xl">مالی و تسویه‌حساب فروشنده</h1>
            <p className="mt-2 text-sm text-slate-500">درآمد سفارش‌های تحویل‌شده و درخواست‌های تسویه فروشگاه شما</p>
          </div>
          <button type="button" onClick={() => void load()} className="min-h-11 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold">به‌روزرسانی</button>
        </header>

        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
        {message && <div role="status" aria-live="polite" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{message}</div>}

        {balance && (
          <section aria-label="خلاصه مالی فروشنده" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ["درآمد تأییدشده", balance.earned],
              ["درخواست‌های در انتظار", balance.pending],
              ["تسویه‌های تأییدشده", balance.approved],
              ["مبالغ پرداخت‌شده", balance.paid],
              ["قابل درخواست", balance.available],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="text-sm text-slate-500">{label}</div>
                <div className="mt-3 text-xl font-black text-slate-800">{money(value)}</div>
              </div>
            ))}
          </section>
        )}

        <section aria-labelledby="bank-details-heading" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 id="bank-details-heading" className="text-lg font-bold">حساب بانکی دریافت تسویه</h2>
          <p className="mt-2 text-sm leading-7 text-slate-500">اطلاعات حساب باید به نام صاحب فروشگاه باشد. شماره شبا پیش از ذخیره از نظر ساختار و رقم کنترلی بررسی می‌شود.</p>
          <form onSubmit={saveBankDetails} className="mt-4 grid gap-3 sm:grid-cols-3">
            <label className="text-sm font-medium">نام صاحب حساب
              <input required minLength={3} maxLength={100} value={bankDetails.accountHolder} onChange={(event) => setBankDetails((old) => ({ ...old, accountHolder: event.target.value }))} className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2" />
            </label>
            <label className="text-sm font-medium">نام بانک
              <input required minLength={2} maxLength={80} value={bankDetails.bankName} onChange={(event) => setBankDetails((old) => ({ ...old, bankName: event.target.value }))} className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2" />
            </label>
            <label className="text-sm font-medium">شماره شبا
              <input required dir="ltr" inputMode="text" autoCapitalize="characters" maxLength={29} placeholder="IR000000000000000000000000" value={bankDetails.shebaNumber} onChange={(event) => setBankDetails((old) => ({ ...old, shebaNumber: event.target.value.toUpperCase() }))} className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-left" />
            </label>
            <div className="sm:col-span-3">
              <button type="submit" disabled={savingBank} className="min-h-11 rounded-xl bg-neutral-900 px-6 py-3 font-bold text-white disabled:opacity-50">{savingBank ? "در حال ذخیره..." : "ذخیره اطلاعات بانکی"}</button>
            </div>
          </form>
        </section>

        <section aria-labelledby="payout-request-heading" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 id="payout-request-heading" className="text-lg font-bold">ثبت درخواست تسویه</h2>
          <p className="mt-2 text-sm leading-7 text-slate-500">فقط درآمد سفارش‌های تحویل‌شده با پرداخت موفق قابل تسویه است. درخواست پس از ثبت برای بررسی مدیر ارسال می‌شود.</p>
          <form onSubmit={submitRequest} className="mt-5 flex flex-col gap-3 sm:flex-row">
            <label htmlFor="payout-amount" className="flex-1">
              <span className="mb-2 block text-sm font-medium">مبلغ درخواستی (تومان)</span>
              <input
                id="payout-amount"
                name="amount"
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="مثلاً ۵۰۰۰۰۰"
                className="min-h-11 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-rose-600"
                required
              />
            </label>
            <button type="submit" disabled={submitting || !balance || Number(balance.available) <= 0} className="min-h-11 w-full rounded-xl bg-neutral-900 px-6 py-3 font-bold text-white disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:self-end">
              {submitting ? "در حال ثبت..." : "ثبت درخواست"}
            </button>
          </form>
        </section>

        <section aria-labelledby="payout-history-heading" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 p-5">
            <h2 id="payout-history-heading" className="text-lg font-bold">تاریخچه درخواست‌ها</h2>
          </div>
          {payouts.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">هنوز درخواست تسویه‌ای ثبت نکرده‌اید.</p>
          ) : (
            <>
            <div className="space-y-3 p-3 md:hidden">
              {payouts.map((payout) => (
                <article key={payout.id} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-slate-500">مبلغ درخواست</div>
                      <div className="mt-1 font-black">{money(payout.amount)}</div>
                    </div>
                    <span className="rounded-full bg-white px-3 py-1.5 text-xs font-bold">{statusLabels[payout.status]}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div><div className="text-slate-500">تاریخ ثبت</div><div className="mt-1 font-semibold">{new Date(payout.createdAt).toLocaleDateString("fa-IR")}</div></div>
                    <div><div className="text-slate-500">آخرین پردازش</div><div className="mt-1 font-semibold">{payout.processedAt ? new Date(payout.processedAt).toLocaleDateString("fa-IR") : "—"}</div></div>
                  </div>
                  {payout.description && <p className="border-t border-slate-200 pt-3 text-xs leading-6 text-slate-600">{payout.description}</p>}
                </article>
              ))}
            </div>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[560px] text-right text-sm">
                <thead className="bg-slate-50 text-slate-500">
                  <tr><th className="p-4">مبلغ</th><th className="p-4">وضعیت</th><th className="p-4">تاریخ ثبت</th><th className="p-4">آخرین پردازش</th><th className="p-4">توضیحات</th></tr>
                </thead>
                <tbody>
                  {payouts.map((payout) => (
                    <tr key={payout.id} className="border-t border-slate-100">
                      <td className="p-4 font-bold">{money(payout.amount)}</td>
                      <td className="p-4">{statusLabels[payout.status]}</td>
                      <td className="p-4">{new Date(payout.createdAt).toLocaleDateString("fa-IR")}</td>
                      <td className="p-4 text-slate-500">{payout.processedAt ? new Date(payout.processedAt).toLocaleDateString("fa-IR") : "—"}</td>
                      <td className="p-4 text-slate-500">{payout.description || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
