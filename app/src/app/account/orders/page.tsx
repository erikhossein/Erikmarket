"use client";

import Link from "next/link";

import { useEffect, useState } from "react";

type Order = Record<string, any>;

function findValue(
  item: Order,
  keys: string[],
  fallback = ""
): string {
  for (const key of keys) {
    const value = item[key];

    if (value !== undefined && value !== null && value !== "") {
      return String(value);
    }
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

  useEffect(() => {
    async function loadOrders() {
      try {
        const response = await fetch("/api/account/orders", {
          credentials: "include",
          cache: "no-store",
        });

        const data = await response.json();

        if (response.status === 401) {
          window.location.href = "/login";
          return;
        }

        if (!response.ok) {
          throw new Error(data.error || "دریافت سفارش‌ها ناموفق بود.");
        }

        setOrders(data.orders || []);
        setItemsField(data.itemsField || "items");
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "خطا در دریافت سفارش‌ها"
        );
      } finally {
        setLoading(false);
      }
    }

    loadOrders();
  }, []);

  return (
    <main
      dir="rtl"
      style={{
        minHeight: "100vh",
        background: "#f5f7f5",
        padding: "30px 16px 60px",
        color: "#183b32",
        fontFamily: "Tahoma, Arial, sans-serif",
      }}
    >
      <div style={{ maxWidth: 950, margin: "0 auto" }}>
        <a
          href="/account"
          style={{ color: "#397765", textDecoration: "none" }}
        >
          ← بازگشت به حساب کاربری
        </a>

        <header style={{ margin: "25px 0" }}>
          <h1 style={{ fontSize: 27 }}>سفارش‌های من</h1>
          <p style={{ color: "#718078", fontSize: 14 }}>
            سوابق خرید و وضعیت سفارش‌های شما در Erikmarket
          </p>
        </header>

        {loading && <p>در حال دریافت سفارش‌ها...</p>}

        {error && (
          <div
            role="alert"
            style={{
              background: "#fff0ef",
              color: "#a52b25",
              padding: 15,
              borderRadius: 10,
            }}
          >
            {error}
          </div>
        )}

        {!loading && !error && orders.length === 0 && (
          <section
            style={{
              background: "#fff",
              borderRadius: 15,
              padding: 35,
              textAlign: "center",
              color: "#718078",
            }}
          >
            <div style={{ fontSize: 38 }}>🛍️</div>
            <h2 style={{ color: "#183b32" }}>هنوز سفارشی ثبت نکرده‌اید</h2>
            <p>بعد از ثبت اولین خرید، سفارش شما در این بخش نمایش داده می‌شود.</p>
            <Link
              href="/"
              style={{
                display: "inline-block",
                background: "#174c3d",
                color: "#fff",
                padding: "12px 22px",
                borderRadius: 9,
                textDecoration: "none",
              }}
            >
              مشاهده فروشگاه
            </Link>
          </section>
        )}

        <div style={{ display: "grid", gap: 16 }}>
          {orders.map((order, index) => {
            const number = findValue(
              order,
              ["orderNumber", "number", "code"],
              `#${index + 1}`
            );

            const status = findValue(
              order,
              ["status", "orderStatus"],
              "نامشخص"
            );

            const paymentStatus = findValue(
              order,
              ["paymentStatus"],
              ""
            );

            const date = findValue(
              order,
              ["createdAt", "created_at"],
              ""
            );

            const amount = findValue(
              order,
              ["finalAmount", "finalTotal", "totalAmount", "total"],
              ""
            );

            const items = Array.isArray(order[itemsField])
              ? order[itemsField]
              : [];

            return (
              <article
                key={String(order.id || index)}
                style={{
                  background: "#fff",
                  border: "1px solid #e8ece9",
                  borderRadius: 15,
                  padding: 20,
                  boxShadow: "0 4px 18px #183b3208",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 12,
                  }}
                >
                  <div>
                    <strong>سفارش {number}</strong>
                    <p style={{ color: "#718078", fontSize: 13 }}>
                      تاریخ ثبت: {formatDate(date)}
                    </p>
                  </div>

                  <span
                    style={{
                      background: "#e5f5ec",
                      color: "#17633d",
                      borderRadius: 20,
                      padding: "7px 12px",
                      fontSize: 13,
                      height: "fit-content",
                    }}
                  >
                    {orderStatusLabel(status)}
                  </span>
                </div>

                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 25,
                    borderTop: "1px solid #edf0ee",
                    paddingTop: 15,
                    marginTop: 10,
                  }}
                >
                  <div>
                    <small style={{ color: "#718078" }}>مبلغ سفارش</small>
                    <p style={{ fontWeight: 700 }}>
                      {formatMoney(amount)}
                    </p>
                  </div>

                  {paymentStatus && (
                    <div>
                      <small style={{ color: "#718078" }}>وضعیت پرداخت</small>
                      <p>{paymentStatusLabel(paymentStatus)}</p>
                    </div>
                  )}

                  <div>
                    <small style={{ color: "#718078" }}>تعداد آیتم‌ها</small>
                    <p>{items.length.toLocaleString("fa-IR")} محصول</p>
                  </div>
                </div>

                {(order.shippingProvider || order.trackingCode) && (
                  <div
                    style={{
                      borderTop: "1px solid #edf0ee",
                      paddingTop: 12,
                      marginTop: 8,
                      fontSize: 13,
                      color: "#53665d",
                    }}
                  >
                    <strong>اطلاعات پیگیری ارسال</strong>
                    {order.shippingProvider && <p>شرکت حمل: {order.shippingProvider}</p>}
                    {order.trackingCode && <p>کد رهگیری: {order.trackingCode}</p>}
                  </div>
                )}

                {items.length > 0 && (
                  <div
                    style={{
                      borderTop: "1px solid #edf0ee",
                      paddingTop: 12,
                      marginTop: 8,
                    }}
                  >
                    <strong style={{ fontSize: 14 }}>محصولات سفارش</strong>

                    {items.map((item: Order, itemIndex: number) => (
                      <div
                        key={String(item.id || itemIndex)}
                        style={{
                          padding: "9px 0",
                          borderBottom: "1px solid #f1f3f1",
                          fontSize: 13,
                          color: "#53665d",
                        }}
                      >
                        {findValue(
                          item,
                          ["productName", "name", "title"],
                          `محصول ${itemIndex + 1}`
                        )}
                        {" — "}
                        تعداد:{" "}
                        {findValue(item, ["quantity"], "نامشخص")}
                      </div>
                    ))}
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
