"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type OrderItem = {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: string | number;
  sellerAmount: string | number;
  product?: { images?: Array<{ url: string; altText?: string | null }> };
};

type SellerOrder = {
  id: string;
  orderNumber: string;
  status: string;
  sellerCanManage: boolean;
  sellerShipment?: { id: string; status: "PROCESSING" | "SHIPPED" | "DELIVERED"; shippingProvider?: string | null; trackingCode?: string | null; shippedAt?: string | null; deliveredAt?: string | null } | null;
  createdAt: string;
  shippingMethod?: string | null;
  shippingProvider?: string | null;
  trackingCode?: string | null;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  shippingAddress?: {
    recipient: string;
    phone: string;
    province: string;
    city: string;
    postalCode?: string | null;
    addressLine: string;
  } | null;
  payments: Array<{ status: string; paidAt?: string | null }>;
  items: OrderItem[];
};

const orderStatus: Record<string, string> = {
  PENDING: "در انتظار تأیید",
  CONFIRMED: "تأیید شده",
  PROCESSING: "در حال آماده‌سازی",
  SHIPPED: "ارسال شده",
  DELIVERED: "تحویل شده",
  CANCELLED: "لغو شده",
  REFUNDED: "مرجوع / بازپرداخت شده",
};

const shipmentStatus: Record<string, string> = { PROCESSING: "در حال آماده‌سازی", SHIPPED: "ارسال شده", DELIVERED: "تحویل شده" };

const money = (value: string | number) => {
  const numericValue = Number(value);
  return Number.isFinite(numericValue)
    ? `${numericValue.toLocaleString("fa-IR")} تومان`
    : "—";
};

export default function SellerOrdersPage() {
  const [orders, setOrders] = useState<SellerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyOrder, setBusyOrder] = useState("");
  const [shippingForms, setShippingForms] = useState<Record<string, { provider: string; trackingCode: string }>>({});

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/seller/orders", {
        credentials: "include",
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "دریافت سفارش‌ها ناموفق بود.");
      }
      setOrders(data.orders || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در دریافت سفارش‌ها");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function updateOrder(order: SellerOrder, nextStatus: "PROCESSING" | "SHIPPED") {
    const shippingProvider = shippingForms[order.id]?.provider.trim() || "";
    const trackingCode = shippingForms[order.id]?.trackingCode.trim() || "";
    setBusyOrder(order.id);
    setError("");
    try {
      const response = await fetch("/api/seller/orders", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id, status: nextStatus, shippingProvider, trackingCode }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "تغییر وضعیت سفارش ناموفق بود.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در تغییر وضعیت سفارش");
    } finally {
      setBusyOrder("");
    }
  }

  return (
    <main dir="rtl" aria-labelledby="seller-orders-heading" className="min-h-screen bg-slate-50 px-3 py-5 text-slate-900 sm:px-4 sm:py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/account" className="text-sm text-rose-700 hover:underline">← بازگشت به حساب کاربری</Link>
            <h1 id="seller-orders-heading" className="mt-3 text-xl font-black leading-8 sm:text-2xl">سفارش‌های فروشگاه من</h1>
            <p className="mt-2 text-sm text-slate-500">فقط اقلام سفارش‌هایی که متعلق به فروشگاه شما هستند نمایش داده می‌شوند.</p>
          </div>
          <button type="button" onClick={() => void load()} aria-label="به‌روزرسانی سفارش‌های فروشگاه" className="min-h-11 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold">به‌روزرسانی</button>
        </header>

        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}

        {loading ? (
          <div role="status" aria-live="polite" className="rounded-2xl border bg-white p-10 text-center text-slate-500">در حال دریافت سفارش‌ها...</div>
        ) : orders.length === 0 ? (
          <div className="rounded-2xl border bg-white p-10 text-center">
            <div className="text-lg font-bold">هنوز سفارشی برای فروشگاه شما ثبت نشده است.</div>
            <p className="mt-2 text-sm text-slate-500">پس از خرید محصولات شما، سفارش‌ها در این قسمت نمایش داده می‌شوند.</p>
          </div>
        ) : (
          <section aria-label="فهرست سفارش‌های فروشگاه" className="space-y-4">
            {orders.map((order) => {
              const paid = order.payments.some((payment) => payment.status === "SUCCESS");
              const total = order.items.reduce((sum, item) => sum + Number(item.unitPrice) * item.quantity, 0);
              const sellerTotal = order.items.reduce((sum, item) => sum + Number(item.sellerAmount), 0);
              return (
                <article key={order.id} aria-labelledby={`seller-order-${order.id}`} className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
                    <div>
                      <h2 id={`seller-order-${order.id}`} className="break-words font-black">سفارش {order.orderNumber}</h2>
                      <p className="mt-1 text-xs text-slate-500">{new Date(order.createdAt).toLocaleString("fa-IR")}</p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="rounded-full bg-slate-100 px-3 py-2">{orderStatus[order.status] || order.status}</span>
                      <span className={paid ? "rounded-full bg-rose-50 px-3 py-2 text-rose-800" : "rounded-full bg-amber-50 px-3 py-2 text-amber-800"}>
                        {paid ? "پرداخت موفق" : "پرداخت تأیید نشده"}
                      </span>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {order.items.map((item) => (
                      <div key={item.id} className="flex flex-wrap items-center gap-3 p-4">
                        {item.product?.images?.[0]?.url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={item.product.images[0].url} alt={item.product.images[0].altText || item.productName} className="h-16 w-16 rounded-xl border object-cover" />
                        ) : (
                          <div className="grid h-16 w-16 place-items-center rounded-xl bg-slate-100 text-xl">📦</div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="break-words font-bold">{item.productName}</div>
                          <div className="mt-1 text-xs text-slate-500">تعداد: {item.quantity} × {money(item.unitPrice)}</div>
                        </div>
                        <div className="shrink-0 text-left text-sm font-bold">{money(Number(item.unitPrice) * item.quantity)}</div>
                      </div>
                    ))}
                  </div>

                  {order.sellerCanManage && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 p-4">
                      {order.sellerShipment?.status === "SHIPPED" || order.sellerShipment?.status === "DELIVERED" ? (
                        <div className="w-full rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
                          وضعیت مرسوله شما: {shipmentStatus[order.sellerShipment.status]}
                          {order.sellerShipment.shippingProvider && <span> · {order.sellerShipment.shippingProvider}</span>}
                          {order.sellerShipment.trackingCode && <span> · کد رهگیری: <b dir="ltr">{order.sellerShipment.trackingCode}</b></span>}
                        </div>
                      ) : !order.sellerShipment ? (
                        <button type="button" disabled={busyOrder === order.id} onClick={() => void updateOrder(order, "PROCESSING")} className="min-h-11 rounded-xl bg-neutral-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                          شروع آماده‌سازی مرسوله فروشگاه
                        </button>
                      ) : (
                        <div className="grid w-full gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                          <label htmlFor={`shipping-provider-${order.id}`} className="block text-xs font-semibold text-slate-600">
                            شرکت یا روش حمل
                            <input id={`shipping-provider-${order.id}`} name={`shipping-provider-${order.id}`} autoComplete="organization" value={shippingForms[order.id]?.provider ?? order.sellerShipment.shippingProvider ?? ""} onChange={(event) => setShippingForms((current) => ({ ...current, [order.id]: { provider: event.target.value, trackingCode: current[order.id]?.trackingCode ?? order.sellerShipment?.trackingCode ?? "" } }))} maxLength={100} placeholder="مثلاً پست یا تیپاکس" className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-rose-600" />
                          </label>
                          <label htmlFor={`tracking-code-${order.id}`} className="block text-xs font-semibold text-slate-600">
                            کد رهگیری
                            <input id={`tracking-code-${order.id}`} name={`tracking-code-${order.id}`} aria-label="کد رهگیری مرسوله" dir="ltr" value={shippingForms[order.id]?.trackingCode ?? order.sellerShipment.trackingCode ?? ""} onChange={(event) => setShippingForms((current) => ({ ...current, [order.id]: { provider: current[order.id]?.provider ?? order.sellerShipment?.shippingProvider ?? "", trackingCode: event.target.value } }))} maxLength={100} placeholder="کد رهگیری مرسوله" className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-rose-600" />
                          </label>
                          <button type="button" disabled={busyOrder === order.id} onClick={() => void updateOrder(order, "SHIPPED")} className="min-h-11 w-full rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50 sm:w-auto">ثبت ارسال مرسوله</button>
                        </div>
                      )}
                      {busyOrder === order.id && <span className="text-xs text-slate-500">در حال ثبت تغییر...</span>}
                    </div>
                  )}

                  <div className="grid gap-3 border-t border-slate-100 bg-slate-50 p-5 sm:grid-cols-2">
                    <div className="space-y-1 text-sm">
                      <div className="text-slate-500">نشانی ارسال</div>
                      {order.shippingAddress ? (
                        <>
                          <div className="font-bold">{order.shippingAddress.recipient} — {order.shippingAddress.phone}</div>
                          <div className="break-words leading-7">{order.shippingAddress.province}، {order.shippingAddress.city}، {order.shippingAddress.addressLine}</div>
                          {order.shippingAddress.postalCode && <div className="text-xs text-slate-500">کد پستی: {order.shippingAddress.postalCode}</div>}
                        </>
                      ) : <div>نشانی ثبت نشده است.</div>}
                    </div>
                    <div className="space-y-2 text-sm sm:text-left">
                      <div><span className="text-slate-500">روش ارسال: </span>{order.shippingMethod || "ثبت نشده"}</div>
                      {order.shippingProvider && <div><span className="text-slate-500">شرکت حمل: </span>{order.shippingProvider}</div>}
                      {order.trackingCode && <div><span className="text-slate-500">کد رهگیری: </span><b dir="ltr" className="break-all">{order.trackingCode}</b></div>}
                      <div className="border-t border-slate-200 pt-2"><span className="text-slate-500">جمع اقلام فروشگاه: </span><b>{money(total)}</b></div>
                      <div><span className="text-slate-500">سهم فروشنده پس از کمیسیون: </span><b className="text-rose-800">{money(sellerTotal)}</b></div>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </div>
    </main>
  );
}
