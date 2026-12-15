"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Order = Record<string, any>;

function findValue(item: Order, keys: string[], fallback = ""): string {
  for (const key of keys) {
    const value = item[key];
    if (value !== undefined && value !== null && value !== "") return String(value);
  }
  return fallback;
}

function orderStatusLabel(value: string) {
  const labels: Record<string, string> = {
    PENDING: "در انتظار تأیید",
    CONFIRMED: "تأییدشده",
    PROCESSING: "در حال آماده‌سازی",
    SHIPPED: "ارسال‌شده",
    DELIVERED: "تحویل‌شده",
    CANCELLED: "لغوشده",
    REFUNDED: "بازپرداخت‌شده",
  };
  return labels[value] || value;
}

function paymentStatusLabel(value: string) {
  const labels: Record<string, string> = {
    PENDING: "در انتظار پرداخت",
    SUCCESS: "پرداخت موفق",
    FAILED: "پرداخت ناموفق",
    REFUNDED: "بازپرداخت‌شده",
  };
  return labels[value] || value;
}

function formatMoney(value: unknown) {
  if (value === undefined || value === null) return "ثبت نشده";
  const number = Number(value);
  if (!Number.isFinite(number)) return String(value);
  return new Intl.NumberFormat("fa-IR").format(number) + " تومان";
}

function formatDate(value: unknown) {
  if (!value) return "نامشخص";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("fa-IR", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [itemsField, setItemsField] = useState("items");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const filteredOrders = orders.filter((order, index) => {
    const number = findValue(order, ["orderNumber", "number", "code"], `#${index + 1}`);
    const status = findValue(order, ["status", "orderStatus"], "نامشخص");
    const items = Array.isArray(order[itemsField]) ? order[itemsField] : [];
    const searchable = [number, status, ...items.map((item: Order) => findValue(item, ["productName", "name", "title"]))].join(" ").toLocaleLowerCase("fa");
    return (statusFilter === "ALL" || status === statusFilter) && searchable.includes(search.trim().toLocaleLowerCase("fa"));
  });

  useEffect(() => {
    const controller = new AbortController();

    async function loadOrders() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch("/api/account/orders", {
          credentials: "include",
          cache: "no-store",
          signal: controller.signal,
        });
        const data = await response.json().catch(() => ({}));
        if (response.status === 401) {
          window.location.href = "/login";
          return;
        }
        if (!response.ok) {
          throw new Error(typeof data.error === "string" ? data.error : "دریافت سفارش‌ها ناموفق بود.");
        }
        if (!Array.isArray(data.orders)) {
          throw new Error("ساختار اطلاعات سفارش‌ها معتبر نیست.");
        }
        setOrders(data.orders);
        setItemsField(typeof data.itemsField === "string" ? data.itemsField : "items");
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "خطا در دریافت سفارش‌ها");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadOrders();
    return () => controller.abort();
  }, []);

  return (
    <main dir="rtl" className="min-h-screen bg-[#f5f7f5] px-3 py-6 text-[#183b32] sm:px-5 sm:py-8">
      <div className="mx-auto w-full max-w-5xl">
        <Link href="/account" className="inline-flex min-h-10 items-center text-sm font-medium text-[#397765] hover:underline">
          ← بازگشت به حساب کاربری
        </Link>

        <header className="my-6 sm:my-8">
          <h1 className="text-2xl font-black sm:text-3xl">سفارش‌های من</h1>
          <p className="mt-2 text-sm leading-6 text-[#718078]">
            سوابق خرید و وضعیت سفارش‌های شما در Eriksport
          </p>
        </header>

        {loading && <p className="rounded-xl bg-white p-5 text-sm text-slate-600" role="status" aria-live="polite">در حال دریافت سفارش‌ها...</p>}

        {!loading && !error && orders.length > 0 && (
          <section aria-label="جستجو و فیلتر سفارش‌ها" className="mb-5 grid gap-3 rounded-2xl border border-[#e8ece9] bg-white p-4 sm:grid-cols-[1fr_220px] sm:p-5">
            <label className="block text-sm font-bold text-[#53665d]">
              جستجو در سفارش‌ها
              <input value={search} onChange={(event) => setSearch(event.target.value)} type="search" maxLength={100} placeholder="شماره سفارش یا نام محصول..." className="mt-2 min-h-11 w-full rounded-xl border border-[#dce5df] px-3 text-sm font-normal outline-none focus:border-[#397765]" />
            </label>
            <label className="block text-sm font-bold text-[#53665d]">
              وضعیت سفارش
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="mt-2 min-h-11 w-full rounded-xl border border-[#dce5df] bg-white px-3 text-sm font-normal outline-none focus:border-[#397765]">
                <option value="ALL">همه وضعیت‌ها</option>
                <option value="PENDING">در انتظار تأیید</option>
                <option value="CONFIRMED">تأییدشده</option>
                <option value="PROCESSING">در حال آماده‌سازی</option>
                <option value="SHIPPED">ارسال‌شده</option>
                <option value="DELIVERED">تحویل‌شده</option>
                <option value="CANCELLED">لغوشده</option>
                <option value="REFUNDED">بازپرداخت‌شده</option>
              </select>
            </label>
            <p className="text-xs text-[#718078] sm:col-span-2" aria-live="polite">نمایش {filteredOrders.length.toLocaleString("fa-IR")} از {orders.length.toLocaleString("fa-IR")} سفارش</p>
          </section>
        )}

        {error && (
          <div role="alert" className="mb-5 rounded-xl bg-[#fff0ef] p-4 text-sm leading-6 text-[#a52b25]">
            {error}
          </div>
        )}

        {!loading && !error && orders.length === 0 && (
          <section className="rounded-2xl bg-white px-5 py-10 text-center text-[#718078] shadow-sm sm:px-8 sm:py-12">
            <div className="text-4xl" aria-hidden="true">🛍️</div>
            <h2 className="mt-4 text-lg font-black text-[#183b32] sm:text-xl">هنوز سفارشی ثبت نکرده‌اید</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-7">بعد از ثبت اولین خرید، سفارش شما در این بخش نمایش داده می‌شود.</p>
            <Link href="/" className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#174c3d] px-6 py-3 text-sm font-bold text-white hover:bg-[#23614e]">
              مشاهده فروشگاه
            </Link>
          </section>
        )}

        <div aria-label="فهرست سفارش‌های ثبت‌شده" className="grid gap-4 sm:gap-5">
          {orders.map((order, index) => {
            const number = findValue(order, ["orderNumber", "number", "code"], `#${index + 1}`);
            const status = findValue(order, ["status", "orderStatus"], "نامشخص");
            const paymentStatus = findValue(order, ["paymentStatus"], "");
            const date = findValue(order, ["createdAt", "created_at"], "");
            const amount = findValue(order, ["finalAmount", "finalTotal", "totalAmount", "total"], "");
            const items = Array.isArray(order[itemsField]) ? order[itemsField] : [];

            return (
              <article key={String(order.id || index)} aria-label={`سفارش ${number}`} className="min-w-0 rounded-2xl border border-[#e8ece9] bg-white p-4 shadow-sm sm:p-5">
                <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <strong className="break-words text-sm sm:text-base">سفارش {number}</strong>
                    <p className="mt-1.5 text-xs text-[#718078] sm:text-sm">تاریخ ثبت: {formatDate(date)}</p>
                  </div>
                  <span className="inline-flex w-fit max-w-full items-center rounded-full bg-[#e5f5ec] px-3 py-2 text-xs font-semibold leading-5 text-[#17633d]">
                    {orderStatusLabel(status)}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-4 border-t border-[#edf0ee] pt-4 sm:grid-cols-3 sm:gap-5">
                  <div className="min-w-0">
                    <small className="block text-xs text-[#718078]">مبلغ سفارش</small>
                    <p className="mt-1 break-words text-sm font-bold leading-6">{formatMoney(amount)}</p>
                  </div>
                  {paymentStatus && (
                    <div className="min-w-0">
                      <small className="block text-xs text-[#718078]">وضعیت پرداخت</small>
                      <p className="mt-1 break-words text-sm leading-6">{paymentStatusLabel(paymentStatus)}</p>
                    </div>
                  )}
                  <div className="min-w-0">
                    <small className="block text-xs text-[#718078]">تعداد آیتم‌ها</small>
                    <p className="mt-1 text-sm leading-6">{items.length.toLocaleString("fa-IR")} محصول</p>
                  </div>
                </div>

                {(order.shippingProvider || order.trackingCode) && (
                  <div className="mt-3 border-t border-[#edf0ee] pt-3 text-xs leading-6 text-[#53665d] sm:text-sm">
                    <strong>اطلاعات پیگیری ارسال</strong>
                    {order.shippingProvider && <p className="break-words">شرکت حمل: {order.shippingProvider}</p>}
                    {order.trackingCode && <p className="break-all">کد رهگیری: {order.trackingCode}</p>}
                  </div>
                )}

                {items.length > 0 && (
                  <div className="mt-3 border-t border-[#edf0ee] pt-3">
                    <strong className="text-sm">محصولات سفارش</strong>
                    <div className="mt-2 divide-y divide-[#f1f3f1]">
                      {items.map((item: Order, itemIndex: number) => (
                        <div key={String(item.id || itemIndex)} className="flex min-w-0 flex-wrap items-start justify-between gap-x-3 gap-y-1 py-3 text-xs leading-6 text-[#53665d] sm:text-sm">
                          <span className="min-w-0 flex-1 break-words">
                            {findValue(item, ["productName", "name", "title"], `محصول ${itemIndex + 1}`)}
                          </span>
                          <span className="shrink-0">تعداد: {findValue(item, ["quantity"], "نامشخص")}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {typeof order.id === "string" && order.id.length > 0 && (
                  <div className="mt-4 border-t border-[#edf0ee] pt-4">
                    <Link
                      href={`/account/orders/${encodeURIComponent(order.id)}`}
                      className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#174c3d] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#23614e] sm:w-auto"
                      aria-label={`مشاهده جزئیات سفارش ${number}`}
                    >
                      مشاهده جزئیات و پیگیری سفارش ←
                    </Link>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </main>
  );
}
