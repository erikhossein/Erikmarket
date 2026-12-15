"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type OrderItem = {
  id: string;
  productName: string;
  quantity: number;
  unitPrice: string | number;
  sellerAmount: string | number;
  seller?: {
    id: string;
    storeName: string;
  };
};

type Payment = {
  id: string;
  amount: string | number;
  status: string;
  gateway?: string | null;
  transactionId?: string | null;
  referenceId?: string | null;
  paidAt?: string | null;
};

type SellerShipment = {
  id: string;
  status: string;
  shippingProvider?: string | null;
  trackingCode?: string | null;
  shippedAt?: string | null;
  seller?: { id: string; storeName: string };
};

type Order = {
  id: string;
  orderNumber: string;
  status: string;
  subtotal: string | number;
  discountAmount: string | number;
  shippingAmount: string | number;
  totalAmount: string | number;
  createdAt: string;
  user?: {
    id: string;
    name: string | null;
    email: string | null;
    phone: string | null;
  };
  shippingAddress?: Record<string, unknown> | null;
  items: OrderItem[];
  payments: Payment[];
  sellerShipments?: SellerShipment[];
};

const statusLabels: Record<string, string> = {
  PENDING: "در انتظار تأیید",
  CONFIRMED: "تأییدشده",
  PROCESSING: "در حال آماده‌سازی",
  SHIPPED: "ارسال‌شده",
  DELIVERED: "تحویل‌شده",
  CANCELLED: "لغوشده",
  REFUNDED: "مرجوع‌شده",
};

const paymentLabels: Record<string, string> = {
  PENDING: "در انتظار پرداخت",
  SUCCESS: "پرداخت موفق",
  FAILED: "پرداخت ناموفق",
  REFUNDED: "مبلغ بازپرداخت‌شده",
};

const money = (value: string | number) =>
  new Intl.NumberFormat("fa-IR").format(Number(value));

function addressText(address?: Record<string, unknown> | null) {
  if (!address) return "آدرس ثبت نشده";

  return [
    address.province,
    address.city,
    address.addressLine,
    address.postalCode,
  ]
    .filter(Boolean)
    .join("، ");
}

export default function OrderManager() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [statuses, setStatuses] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [expanded, setExpanded] = useState("");

  const load = useCallback(async () => {
    setLoading(true);

    try {
      const response = await fetch("/api/admin/orders", {
        credentials: "include",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        setMessage(data.message || "دریافت سفارش‌ها ناموفق بود");
      } else {
        setOrders(data.orders || []);
        setStatuses(data.availableStatuses || []);
      }
    } catch {
      setMessage("ارتباط با سرور برقرار نشد");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function changeStatus(order: Order, status: string) {
    if (busy || status === order.status) return;

    if (!window.confirm(
      `وضعیت سفارش ${order.orderNumber} به «${statusLabels[status] || status}» تغییر کند؟`
    )) return;

    setBusy(order.id);
    setMessage("");

    try {
      const response = await fetch("/api/admin/orders", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: order.id,
          status,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        setMessage(data.message || "تغییر وضعیت ناموفق بود");
      } else {
        setMessage(data.message);
        await load();
      }
    } catch {
      setMessage("خطا در ارتباط با سرور");
    } finally {
      setBusy("");
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();

    return orders.filter((order) => {
      const matchesSearch =
        order.orderNumber.toLowerCase().includes(q) ||
        (order.user?.name || "").toLowerCase().includes(q) ||
        (order.user?.email || "").toLowerCase().includes(q) ||
        (order.user?.phone || "").includes(search);

      return matchesSearch &&
        (filter === "ALL" || order.status === filter);
    });
  }, [orders, search, filter]);

  const totalRevenue = orders
    .filter((o) => !["CANCELLED", "REFUNDED"].includes(o.status))
    .reduce((sum, o) => sum + Number(o.totalAmount), 0);

  const pendingCount = orders.filter(
    (o) => o.status === "PENDING"
  ).length;

  const successfulPayments = orders.filter(
    (o) => o.payments.some((p) => p.status === "SUCCESS")
  ).length;

  return (
    <div aria-labelledby="admin-orders-heading" className="min-w-0 space-y-6">
      <div>
        <div className="text-sm font-bold text-emerald-700">مدیریت فروش</div>
        <h1 id="admin-orders-heading" className="mt-2 text-2xl font-black sm:text-3xl">مدیریت سفارش‌ها</h1>
        <p className="mt-2 text-sm text-slate-500">
          مشاهده سفارش‌ها، جزئیات کالاها، پرداخت‌ها و کنترل وضعیت ارسال
        </p>
      </div>

      {message && (
        <div role="status" aria-live="polite" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          {message}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border bg-white p-5">
          <div className="text-2xl font-black">
            {new Intl.NumberFormat("fa-IR").format(orders.length)}
          </div>
          <div className="mt-1 text-sm text-slate-500">کل سفارش‌ها</div>
        </div>
        <div className="rounded-2xl border bg-white p-5">
          <div className="text-2xl font-black">
            {new Intl.NumberFormat("fa-IR").format(pendingCount)}
          </div>
          <div className="mt-1 text-sm text-slate-500">در انتظار تأیید</div>
        </div>
        <div className="rounded-2xl border bg-white p-5">
          <div className="text-xl font-black">
            {money(totalRevenue)}
          </div>
          <div className="mt-1 text-sm text-slate-500">
            مجموع مبلغ سفارش‌های غیرلغوشده (تومان)
          </div>
        </div>
      </div>

      <div className="rounded-2xl border bg-white p-4">
        <div className="mb-3 text-sm text-slate-500">
          سفارش‌های دارای حداقل یک پرداخت موفق:{" "}
          <strong className="text-slate-900">
            {new Intl.NumberFormat("fa-IR").format(successfulPayments)}
          </strong>
        </div>

        <div role="search" aria-label="جست‌وجو و فیلتر سفارش‌ها" className="grid gap-3 md:grid-cols-3">
          <input
            type="search"
            aria-label="جست‌وجو بر اساس شماره سفارش یا مشخصات مشتری"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="شماره سفارش، نام، ایمیل یا موبایل مشتری"
            className="rounded-xl border px-4 py-3 text-sm md:col-span-2"
          />

          <select
            aria-label="فیلتر وضعیت سفارش"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="rounded-xl border px-4 py-3 text-sm"
          >
            <option value="ALL">تمام وضعیت‌ها</option>
            {statuses.map((status) => (
              <option key={status} value={status}>
                {statusLabels[status] || status}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={loading || !!busy}
            onClick={load}
            className="rounded-xl bg-slate-900 px-5 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50 md:col-span-3"
          >
            {loading ? "در حال دریافت..." : "تازه‌سازی سفارش‌ها"}
          </button>
        </div>
      </div>

      {loading ? (
        <div role="status" aria-live="polite" className="rounded-2xl border bg-white p-10 text-center">
          در حال دریافت سفارش‌ها...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border bg-white p-10 text-center">
          <div className="text-4xl">📦</div>
          <div className="mt-3 font-bold">سفارشی پیدا نشد</div>
        </div>
      ) : (
        <div aria-label="فهرست سفارش‌ها" className="space-y-4">
          {filtered.map((order) => {
            const sellerGroups = Array.from(
              order.items.reduce((groups, item) => {
                const sellerId = item.seller?.id || "unknown";
                const group = groups.get(sellerId) || {
                  name: item.seller?.storeName || "فروشنده نامشخص",
                  count: 0,
                  gross: 0,
                  sellerShare: 0,
                };
                group.count += item.quantity;
                group.gross += Number(item.unitPrice) * item.quantity;
                group.sellerShare += Number(item.sellerAmount);
                groups.set(sellerId, group);
                return groups;
              }, new Map<string, { name: string; count: number; gross: number; sellerShare: number }>())
            );
            const isMultiSeller = sellerGroups.length > 1;
            return (
            <article key={order.id} aria-labelledby={`admin-order-${order.id}`} className="min-w-0 overflow-hidden rounded-2xl border bg-white">
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 p-4 sm:p-5">
                <div className="min-w-0 flex-1">
                  <h2 id={`admin-order-${order.id}`} className="break-words font-black">
                    سفارش #{order.orderNumber}
                  </h2>
                  <div className="mt-2 text-sm text-slate-600">
                    {order.user?.name || "مشتری"}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {order.user?.phone || order.user?.email || "اطلاعات تماس ثبت نشده"}
                  </div>
                  <div className="mt-2 text-xs text-slate-400">
                    {new Date(order.createdAt).toLocaleString("fa-IR")}
                  </div>
                </div>

                <div className="shrink-0 text-left">
                  <div className="text-lg font-black">
                    {money(order.totalAmount)} تومان
                  </div>
                  <div className="mt-2 text-xs text-slate-500">
                    {statusLabels[order.status] || order.status}
                  </div>
                </div>
              </div>

              {isMultiSeller && (
                <div className="border-t border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-900">
                  این سفارش شامل {new Intl.NumberFormat("fa-IR").format(sellerGroups.length)} فروشگاه است.
                  وضعیت سفارش در حال حاضر مشترک است و تغییر آن روی کل سفارش اثر می‌گذارد؛
                  فروشندگان نمی‌توانند وضعیت این سفارش را جداگانه تغییر دهند.
                </div>
              )}

              <div className="grid gap-3 border-t bg-slate-50 p-4 sm:grid-cols-3 sm:p-5">
                <div>
                  <div className="text-xs text-slate-500">مبلغ کالاها</div>
                  <div className="mt-1 font-bold">{money(order.subtotal)}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">تخفیف</div>
                  <div className="mt-1 font-bold">{money(order.discountAmount)}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">هزینه ارسال</div>
                  <div className="mt-1 font-bold">{money(order.shippingAmount)}</div>
                </div>
              </div>

              <div className="min-w-0 space-y-3 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label htmlFor={`admin-order-status-${order.id}`} className="text-sm font-bold">وضعیت سفارش</label>
                  <select
                    id={`admin-order-status-${order.id}`}
                    disabled={busy === order.id}
                    value={order.status}
                    onChange={(e) => changeStatus(order, e.target.value)}
                    className="rounded-xl border px-3 py-2 text-sm"
                  >
                    {statuses.map((status) => (
                      <option key={status} value={status}>
                        {statusLabels[status] || status}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  aria-expanded={expanded === order.id}
                  aria-controls={`admin-order-details-${order.id}`}
                  onClick={() =>
                    setExpanded(expanded === order.id ? "" : order.id)
                  }
                  className="w-full rounded-xl border px-4 py-3 text-sm font-bold"
                >
                  {expanded === order.id
                    ? "بستن جزئیات سفارش"
                    : "مشاهده جزئیات، کالاها و پرداخت‌ها"}
                </button>

                {expanded === order.id && (
                  <div id={`admin-order-details-${order.id}`} className="space-y-5 border-t pt-4">
                    <section>
                      <h3 className="mb-3 font-black">اقلام سفارش</h3>
                      {order.items.map((item) => (
                        <div key={item.id} className="mb-2 rounded-xl bg-slate-50 p-3">
                          <div className="break-words font-bold">{item.productName}</div>
                          <div className="mt-1 text-xs text-slate-600">
                            تعداد: {money(item.quantity)} · قیمت واحد: {money(item.unitPrice)}
                          </div>
                          <div className="mt-1 text-xs text-slate-500">
                            فروشنده: {item.seller?.storeName || "نامشخص"}
                          </div>
                        </div>
                      ))}
                    </section>

                    {order.sellerShipments && order.sellerShipments.length > 0 && (
                      <section>
                        <h3 className="mb-3 font-black">وضعیت ارسال هر فروشگاه</h3>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {order.sellerShipments.map((shipment) => (
                            <div key={shipment.id} className="rounded-xl border bg-white p-3 text-sm">
                              <div className="font-bold">{shipment.seller?.storeName || "فروشگاه"}</div>
                              <div className="mt-1 text-slate-600">{shipment.status === "PROCESSING" ? "در حال آماده‌سازی" : shipment.status === "SHIPPED" ? "ارسال شده" : shipment.status === "DELIVERED" ? "تحویل شده" : shipment.status}</div>
                              {shipment.shippingProvider && <div className="mt-1 text-xs text-slate-500">حمل: {shipment.shippingProvider}</div>}
                              {shipment.trackingCode && <div className="mt-1 text-xs text-slate-500">کد رهگیری: <b dir="ltr">{shipment.trackingCode}</b></div>}
                              {shipment.shippedAt && <div className="mt-1 text-xs text-slate-400">زمان ارسال: {new Date(shipment.shippedAt).toLocaleString("fa-IR")}</div>}
                            </div>
                          ))}
                        </div>
                      </section>
                    )}

                    <section>
                      <h3 className="mb-3 font-black">تفکیک اقلام بر اساس فروشگاه</h3>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {sellerGroups.map(([sellerId, group]) => (
                          <div key={sellerId} className="rounded-xl border bg-white p-3 text-sm">
                            <div className="font-bold">{group.name}</div>
                            <div className="mt-2 flex flex-wrap justify-between gap-1 text-slate-600">
                              <span>تعداد اقلام</span><b>{money(group.count)}</b>
                            </div>
                            <div className="mt-1 flex flex-wrap justify-between gap-1 text-slate-600">
                              <span>مبلغ فروش</span><b>{money(group.gross)} تومان</b>
                            </div>
                            <div className="mt-1 flex justify-between text-slate-600">
                              <span>سهم فروشنده</span><b>{money(group.sellerShare)} تومان</b>
                            </div>
                            <div className="mt-1 flex justify-between text-slate-600">
                              <span>کمیسیون پلتفرم</span><b>{money(group.gross - group.sellerShare)} تومان</b>
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>

                    <section>
                      <h3 className="mb-3 font-black">اطلاعات پرداخت</h3>
                      {order.payments.length === 0 ? (
                        <div className="text-sm text-slate-500">
                          پرداختی برای این سفارش ثبت نشده است
                        </div>
                      ) : order.payments.map((payment) => (
                        <div key={payment.id} className="mb-2 rounded-xl bg-slate-50 p-3 text-sm">
                          <div className="font-bold">
                            {money(payment.amount)} تومان
                          </div>
                          <div className="mt-1">
                            وضعیت: {paymentLabels[payment.status] || payment.status}
                          </div>
                          <div className="mt-1 text-xs text-slate-500">
                            درگاه: {payment.gateway || "نامشخص"}
                          </div>
                          <div className="mt-1 break-all text-xs text-slate-500">
                            شناسه تراکنش: {payment.transactionId || "ثبت نشده"}
                          </div>
                          <div className="mt-1 break-all text-xs text-slate-500">
                            شماره مرجع: {payment.referenceId || "ثبت نشده"}
                          </div>
                        </div>
                      ))}
                    </section>

                    <section>
                      <h3 className="mb-2 font-black">آدرس ارسال</h3>
                      <div className="rounded-xl bg-slate-50 p-3 text-sm leading-7">
                        {addressText(order.shippingAddress)}
                      </div>
                    </section>
                  </div>
                )}
              </div>
            </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
