"use client";

import { useEffect, useMemo, useState } from "react";

type Data = {
  success: boolean;
  sellers: any[];
  payouts: any[];
  payments: any[];
  sellerBalances: Array<{
    sellerId: string;
    earned: string | number;
    pending: string | number;
    approved: string | number;
    paid: string | number;
    reserved: string | number;
    available: string | number;
  }>;
  summary: {
    grossSales: string | number;
    sellerShare: string | number;
    platformShare: string | number;
    deliveredItems: number;
    sellerCount: number;
    approvedSellerCount: number;
    payoutTotals: {
      pending: string | number;
      approved: string | number;
      paid: string | number;
    };
  };
};

const money = (value: any) =>
  new Intl.NumberFormat("fa-IR").format(Number(value || 0)) + " تومان";

const statusText: Record<string, string> = {
  PENDING: "در انتظار بررسی",
  APPROVED: "تأیید شده",
  PAID: "پرداخت شده",
  REJECTED: "رد شده",
  SUCCESS: "موفق",
  FAILED: "ناموفق"
};

export default function FinanceManager() {
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState("overview");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/finance", {
        cache: "no-store",
        credentials: "include"
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) {
        throw new Error(result.message || "دریافت اطلاعات ناموفق بود");
      }
      setData(result);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "خطا در دریافت اطلاعات");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function update(payload: any, key: string) {
    if (busy) return;
    setBusy(key);
    setMessage("");
    try {
      const response = await fetch("/api/admin/finance", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) {
        throw new Error(result.message || "عملیات ناموفق بود");
      }
      setMessage(result.message || "عملیات با موفقیت انجام شد");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "خطا در انجام عملیات");
    } finally {
      setBusy("");
    }
  }

  const filteredSellers = useMemo(() =>
    (data?.sellers || []).filter(s =>
      `${s.storeName} ${s.user?.name} ${s.user?.email}`
        .toLowerCase().includes(search.toLowerCase())
    ), [data, search]);

  const filteredPayouts = useMemo(() =>
    (data?.payouts || []).filter(p =>
      `${p.seller?.storeName} ${p.seller?.user?.name} ${p.status}`
        .toLowerCase().includes(search.toLowerCase())
    ), [data, search]);

  const filteredPayments = useMemo(() =>
    (data?.payments || []).filter(p =>
      `${p.order?.orderNumber} ${p.order?.user?.name} ${p.gateway} ${p.status}`
        .toLowerCase().includes(search.toLowerCase())
    ), [data, search]);

  const card = "rounded-2xl border border-gray-200 bg-white p-4 shadow-sm";
  const button = "rounded-xl px-4 py-2 text-sm font-bold";
  const input = "w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-sm outline-none focus:border-emerald-600";

  if (loading && !data) {
    return <div dir="rtl" role="status" aria-live="polite" className="p-8 text-center">در حال دریافت اطلاعات مالی...</div>;
  }

  if (!data) {
    return (
      <main dir="rtl" aria-labelledby="finance-error-heading" className="p-4 sm:p-6">
        <p id="finance-error-heading" role="alert" className="mb-4 text-red-600">{message || "اطلاعات مالی در دسترس نیست"}</p>
        <button type="button" className={button + " min-h-11 bg-emerald-700 text-white"} onClick={load}>
          تلاش دوباره
        </button>
      </main>
    );
  }

  return (
    <main dir="rtl" aria-labelledby="admin-finance-heading" aria-busy={loading || !!busy} className="min-h-screen bg-gray-50 p-3 sm:p-4 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 id="admin-finance-heading" className="text-xl font-black text-gray-900 sm:text-2xl">مدیریت مالی</h1>
            <p className="mt-1 text-sm text-gray-500">
              کنترل درآمد، کمیسیون و تسویه فروشندگان
            </p>
          </div>
          <button
            type="button"
            onClick={load}
            disabled={loading || !!busy}
            className={button + " min-h-11 bg-gray-900 text-white disabled:opacity-50"}
          >
            بروزرسانی اطلاعات
          </button>
        </header>

        {message && (
          <div role="status" aria-live="polite" className="rounded-xl border border-gray-200 bg-white p-3 text-sm">
            {message}
          </div>
        )}

        <nav aria-label="بخش‌های مدیریت مالی" className="flex flex-wrap gap-2">
          {[
            ["overview", "خلاصه مالی"],
            ["sellers", "کمیسیون فروشندگان"],
            ["payouts", "تسویه حساب‌ها"],
            ["payments", "پرداخت مشتریان"]
          ].map(([key, title]) => (
            <button
              key={key}
              type="button"
              aria-pressed={tab === key}
              onClick={() => { setTab(key); setSearch(""); }}
              className={button + " " + (tab === key
                ? "bg-emerald-700 text-white"
                : "bg-white text-gray-700 border border-gray-200")}
            >
              {title}
            </button>
          ))}
        </nav>

        {tab === "overview" && (
          <section className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["مجموع فروش سفارش‌های تحویل‌شده", money(data.summary.grossSales)],
                ["سهم فروشندگان", money(data.summary.sellerShare)],
                ["سهم محاسبه‌شده پلتفرم", money(data.summary.platformShare)],
                ["فروشندگان تأییدشده", data.summary.approvedSellerCount]
              ].map(([title, value]) => (
                <div className={card} key={title}>
                  <p className="text-sm text-gray-500">{title}</p>
                  <p className="mt-3 text-xl font-black text-gray-900">{value}</p>
                </div>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {[
                ["درخواست‌های در انتظار", data.summary.payoutTotals.pending],
                ["تسویه‌های تأییدشده", data.summary.payoutTotals.approved],
                ["تسویه‌های پرداخت‌شده", data.summary.payoutTotals.paid]
              ].map(([title, value]) => (
                <div className={card} key={title}>
                  <p className="text-sm text-gray-500">{title}</p>
                  <p className="mt-2 text-lg font-bold">{money(value)}</p>
                </div>
              ))}
            </div>

            <div className={card}>
              <h2 className="font-bold">آمار کلی</h2>
              <p className="mt-3 text-sm text-gray-600">
                تعداد فروشندگان ثبت‌شده: {data.summary.sellerCount}
              </p>
              <p className="mt-2 text-sm text-gray-600">
                تعداد اقلام سفارش‌های تحویل‌شده: {data.summary.deliveredItems}
              </p>
              <p className="mt-3 text-xs text-gray-400">
                سهم فروشنده فقط برای سفارش تحویل‌شده‌ای محاسبه می‌شود که پرداخت موفق ثبت‌شده داشته باشد.
              </p>
            </div>
          </section>
        )}

        {tab === "sellers" && (
          <section aria-label="کمیسیون فروشندگان" className="space-y-4">
            <input
              type="search"
              aria-label="جست‌وجوی نام فروشگاه یا فروشنده"
              className={input}
              placeholder="جست‌وجوی نام فروشگاه یا فروشنده..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            <div className="grid gap-3">
              {filteredSellers.map(seller => (
                <div className={card} key={seller.id}>
                  <div className="flex flex-wrap justify-between gap-2">
                    <div>
                      <h3 className="font-bold">{seller.storeName}</h3>
                      <p className="mt-1 text-sm text-gray-500">
                        {seller.user?.name} — {seller.user?.email}
                      </p>
                    </div>
                    <span className="text-sm text-gray-500">
                      {statusText[seller.status] || seller.status}
                    </span>
                  </div>
                  {(() => {
                    const balance = data.sellerBalances.find(item => item.sellerId === seller.id);
                    if (!balance) return null;
                    return (
                      <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-gray-50 p-3 text-sm sm:grid-cols-4">
                        <div><span className="text-gray-500">سهم کسب‌شده</span><p className="mt-1 font-bold">{money(balance.earned)}</p></div>
                        <div><span className="text-gray-500">رزرو تسویه</span><p className="mt-1 font-bold">{money(balance.reserved)}</p></div>
                        <div><span className="text-gray-500">پرداخت‌شده</span><p className="mt-1 font-bold">{money(balance.paid)}</p></div>
                        <div><span className="text-gray-500">مانده قابل‌تسویه</span><p className="mt-1 font-bold">{money(balance.available)}</p></div>
                      </div>
                    );
                  })()}
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <label htmlFor={`commission-${seller.id}`} className="text-sm">کمیسیون فعلی: {Number(seller.commissionRate)}٪</label>
                    <input
                      id={`commission-${seller.id}`}
                      type="number"
                      min="0"
                      max="100"
                      step="0.1"
                      defaultValue={Number(seller.commissionRate)}
                      className="w-28 rounded-lg border border-gray-300 p-2"
                    />
                    <button
                      type="button"
                      disabled={busy === seller.id}
                      onClick={() => {
                        const el = document.getElementById(`commission-${seller.id}`) as HTMLInputElement;
                        const rate = Number(el?.value);
                        if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
                          setMessage("درصد کمیسیون باید بین صفر تا صد باشد");
                          return;
                        }
                        if (confirm(`کمیسیون ${seller.storeName} به ${rate} درصد تغییر کند؟`)) {
                          update({
                            action: "UPDATE_COMMISSION",
                            sellerId: seller.id,
                            commissionRate: rate
                          }, seller.id);
                        }
                      }}
                      className={button + " bg-emerald-700 text-white disabled:opacity-50"}
                    >
                      ذخیره کمیسیون
                    </button>
                  </div>
                </div>
              ))}
              {filteredSellers.length === 0 && <p className="text-center text-gray-500">فروشنده‌ای پیدا نشد.</p>}
            </div>
          </section>
        )}

        {tab === "payouts" && (
          <section aria-label="درخواست‌های تسویه" className="space-y-4">
            <input
              type="search"
              aria-label="جست‌وجوی فروشگاه یا وضعیت تسویه"
              className={input}
              placeholder="جست‌وجوی فروشگاه یا وضعیت تسویه..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            <div className="grid gap-3">
              {filteredPayouts.map(p => (
                <div className={card} key={p.id}>
                  <div className="flex flex-wrap justify-between gap-2">
                    <div>
                      <h3 className="font-bold">{p.seller?.storeName || "فروشنده"}</h3>
                      <p className="mt-1 text-sm text-gray-500">{p.seller?.user?.name || "نام ثبت نشده"}</p>
                      <p className="mt-1 text-xs text-gray-500" dir="ltr">
                        {p.seller?.user?.phone || p.seller?.user?.email || "راه ارتباطی ثبت نشده"}
                      </p>
                    </div>
                    <strong>{money(p.amount)}</strong>
                  </div>
                  <div className="mt-3 rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm">
                    <div className="font-bold text-blue-900">حساب مقصد تسویه</div>
                    {p.seller?.shebaNumber ? (
                      <div className="mt-2 grid gap-1 text-xs text-blue-900 sm:grid-cols-3">
                        <div>بانک: {p.seller.bankName || "—"}</div>
                        <div>صاحب حساب: {p.seller.bankAccountHolder || "—"}</div>
                        <div dir="ltr" className="text-right">شبا: {p.seller.shebaNumber}</div>
                      </div>
                    ) : <p className="mt-1 text-xs text-amber-800">اطلاعات حساب بانکی فروشنده ثبت نشده است.</p>}
                  </div>
                  <div className="mt-3 grid gap-2 rounded-xl bg-gray-50 p-3 text-xs text-gray-600 sm:grid-cols-2">
                    <div>تاریخ درخواست: {new Date(p.createdAt).toLocaleString("fa-IR")}</div>
                    <div>آخرین پردازش: {p.processedAt ? new Date(p.processedAt).toLocaleString("fa-IR") : "هنوز پردازش نشده"}</div>
                  </div>
                  <p className="mt-3 text-sm text-gray-700">
                    وضعیت: <strong>{statusText[p.status] || p.status}</strong>
                  </p>
                  {p.transferReference && (
                    <p className="mt-2 break-all text-xs text-gray-600">
                      شناسه انتقال بانکی: {p.transferReference}
                    </p>
                  )}
                  {p.description && <p className="mt-2 text-sm text-gray-600">توضیحات فروشنده: {p.description}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {p.status === "PENDING" && (
                      <>
                        <button
                          type="button"
                          disabled={!!busy}
                          onClick={() => update({
                            action: "UPDATE_PAYOUT",
                            payoutId: p.id,
                            status: "APPROVED"
                          }, p.id)}
                          className={button + " bg-emerald-700 text-white"}
                        >
                          تأیید تسویه
                        </button>
                        <button
                          disabled={!!busy}
                          onClick={() => {
                            const reason = prompt("دلیل رد درخواست را وارد کن:");
                            if (reason?.trim()) update({
                              action: "UPDATE_PAYOUT",
                              payoutId: p.id,
                              status: "REJECTED",
                              reason
                            }, p.id);
                          }}
                          className={button + " bg-red-600 text-white"}
                        >
                          رد درخواست
                        </button>
                      </>
                    )}
                    {p.status === "APPROVED" && (
                      <>
                        <button
                          type="button"
                          disabled={!!busy}
                          onClick={() => {
                            if (confirm("آیا مطمئن هستید که هنوز انتقال بانکی انجام نشده و می‌خواهید این تسویه تأییدشده را رد کنید؟")) {
                              const reason = prompt("دلیل رد تسویه را وارد کنید:");
                              if (reason?.trim()) update({
                                action: "UPDATE_PAYOUT",
                                payoutId: p.id,
                                status: "REJECTED",
                                reason
                              }, p.id);
                            }
                          }}
                          className={button + " bg-red-600 text-white disabled:opacity-50"}
                        >
                          رد تسویه تأییدشده
                        </button>
                        <button
                          type="button"
                          disabled={!!busy}
                          onClick={() => {
                            if (confirm("ابتدا انتقال بانکی را انجام داده‌اید؟")) {
                              const transferReference = prompt("شماره پیگیری یا شناسه انتقال بانکی را وارد کنید:");
                              if (transferReference?.trim()) {
                                update({
                                  action: "UPDATE_PAYOUT",
                                  payoutId: p.id,
                                  status: "PAID",
                                  transferReference
                                }, p.id);
                              } else {
                                setMessage("برای ثبت پرداخت، شماره پیگیری انتقال بانکی الزامی است.");
                              }
                            }
                          }}
                          className={button + " bg-blue-700 text-white disabled:opacity-50"}
                        >
                          ثبت پرداخت انجام‌شده
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
              {filteredPayouts.length === 0 && <p className="text-center text-gray-500">تسویه‌ای پیدا نشد.</p>}
            </div>
          </section>
        )}

        {tab === "payments" && (
          <section aria-label="پرداخت‌های مشتریان" className="space-y-4">
            <input
              type="search"
              aria-label="جست‌وجوی شماره سفارش یا مشتری"
              className={input}
              placeholder="جست‌وجوی شماره سفارش یا مشتری..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            <div className="grid gap-3">
              {filteredPayments.map(p => (
                <div className={card} key={p.id}>
                  <div className="flex flex-wrap justify-between gap-2">
                    <strong>سفارش {p.order?.orderNumber || p.orderId}</strong>
                    <strong>{money(p.amount)}</strong>
                  </div>
                  <p className="mt-2 text-sm text-gray-600">
                    مشتری: {p.order?.user?.name || "نامشخص"}
                  </p>
                  <p className="mt-1 text-sm text-gray-600">
                    درگاه: {p.gateway || "ثبت نشده"}
                  </p>
                  <p className="mt-1 text-sm text-gray-600">
                    وضعیت: {statusText[p.status] || p.status}
                  </p>
                  <p className="mt-1 break-all text-xs text-gray-400">
                    شناسه تراکنش: {p.transactionId || p.referenceId || "ثبت نشده"}
                  </p>
                </div>
              ))}
              {filteredPayments.length === 0 && <p className="text-center text-gray-500">پرداختی پیدا نشد.</p>}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
