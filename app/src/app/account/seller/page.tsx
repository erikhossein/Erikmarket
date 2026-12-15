"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type SellerOrder = {
  id: string;
  orderNumber: string;
  status: string;
  sellerCanManage: boolean;
  sellerShipment?: { status: "PROCESSING" | "SHIPPED" | "DELIVERED" } | null;
  createdAt: string;
  items: Array<{ productName: string; quantity: number; sellerAmount: string | number }>;
};

type SellerSummary = {
  earned: string;
  pending: string;
  approved: string;
  paid: string;
  available: string;
};

const money = (value: string | number) => `${Number(value || 0).toLocaleString("fa-IR")} تومان`;
const labels: Record<string, string> = {
  PENDING: "در انتظار تأیید",
  CONFIRMED: "تأیید شده",
  PROCESSING: "در حال آماده‌سازی",
  SHIPPED: "ارسال شده",
  DELIVERED: "تحویل شده",
  CANCELLED: "لغو شده",
  REFUNDED: "بازپرداخت شده",
};

export default function SellerDashboardPage() {
  const [orders, setOrders] = useState<SellerOrder[]>([]);
  const [balance, setBalance] = useState<SellerSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const [ordersResponse, financeResponse] = await Promise.all([
        fetch("/api/seller/orders", { credentials: "include", cache: "no-store" }),
        fetch("/api/seller/payouts", { credentials: "include", cache: "no-store" }),
      ]);
      const [ordersData, financeData] = await Promise.all([
        ordersResponse.json(),
        financeResponse.json(),
      ]);
      if (!ordersResponse.ok || !ordersData.success) {
        throw new Error(ordersData.message || "دریافت سفارش‌ها ناموفق بود.");
      }
      if (!financeResponse.ok || !financeData.success) {
        throw new Error(financeData.message || "دریافت اطلاعات مالی ناموفق بود.");
      }
      setOrders(Array.isArray(ordersData.orders) ? ordersData.orders : []);
      setBalance(financeData.balance || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "دریافت اطلاعات پنل فروشنده ناموفق بود.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const needsAction = orders.filter((order) => order.sellerCanManage && (!order.sellerShipment || order.sellerShipment.status === "PROCESSING")).length;
  const delivered = orders.filter((order) => order.status === "DELIVERED").length;

  return (
    <main dir="rtl" aria-labelledby="seller-dashboard-heading" className="min-h-screen min-w-0 bg-[#f5f7f5] px-3 py-5 text-slate-900 sm:px-4 sm:py-7">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex min-w-0 flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-l from-[#171717] to-[#e11d48] p-4 text-white shadow-sm sm:p-8">
          <div className="min-w-0 flex-1">
            <Link href="/account" className="text-xs text-rose-100 hover:underline">← حساب کاربری</Link>
            <div className="mt-4 text-xs font-semibold tracking-widest text-amber-200">ERIKSPORT SELLER</div>
            <h1 id="seller-dashboard-heading" className="mt-2 text-2xl font-black sm:text-3xl">داشبورد فروشنده</h1>
            <p className="mt-2 text-sm text-rose-50">نمای کلی سفارش‌ها، درآمد و عملکرد فروشگاه شما</p>
          </div>
          <button type="button" onClick={() => void load()} aria-label="به‌روزرسانی اطلاعات پنل فروشنده" className="min-h-11 rounded-xl border border-white/30 bg-white/10 px-4 py-2 text-sm font-bold hover:bg-white/20">به‌روزرسانی اطلاعات</button>
        </header>

        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}

        {loading ? (
          <div role="status" aria-live="polite" className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-slate-500">در حال دریافت اطلاعات فروشگاه...</div>
        ) : (
          <>
            <section aria-label="خلاصه عملکرد فروشگاه" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="text-sm text-slate-500">کل سفارش‌های فروشگاه</div>
                <div className="mt-3 text-3xl font-black text-slate-900">{orders.length.toLocaleString("fa-IR")}</div>
              </article>
              <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="text-sm text-slate-500">نیازمند اقدام</div>
                <div className="mt-3 text-3xl font-black text-amber-700">{needsAction.toLocaleString("fa-IR")}</div>
              </article>
              <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="text-sm text-slate-500">تحویل‌شده</div>
                <div className="mt-3 text-3xl font-black text-rose-700">{delivered.toLocaleString("fa-IR")}</div>
              </article>
              <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="text-sm text-slate-500">موجودی قابل درخواست</div>
                <div className="mt-3 text-xl font-black text-slate-900">{balance ? money(balance.available) : "—"}</div>
              </article>
            </section>

            <section aria-label="دسترسی‌های پنل فروشنده" className="grid gap-4 md:grid-cols-2">
              <Link href="/account/seller-products" className="group min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-rose-300 sm:p-6">
                <div className="text-2xl">🛍️</div>
                <h2 className="mt-3 text-lg font-black">مدیریت محصولات</h2>
                <p className="mt-2 text-sm leading-7 text-slate-500">ثبت کالا، تعریف ویژگی‌ها و پیگیری تأیید محصولات فروشگاه</p>
                <span className="mt-4 inline-block text-sm font-bold text-rose-700">مدیریت کالاها ←</span>
              </Link>
              <Link href="/account/seller-orders" className="group min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-rose-300 sm:p-6">
                <div className="text-2xl">📦</div>
                <h2 className="mt-3 text-lg font-black">مدیریت سفارش‌ها</h2>
                <p className="mt-2 text-sm leading-7 text-slate-500">بررسی سفارش‌ها، آماده‌سازی و ثبت اطلاعات ارسال</p>
                <span className="mt-4 inline-block text-sm font-bold text-rose-700">ورود به سفارش‌ها ←</span>
              </Link>
              <Link href="/account/seller-finance" className="group min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-rose-300 sm:p-6">
                <div className="text-2xl">💳</div>
                <h2 className="mt-3 text-lg font-black">مالی و تسویه‌حساب</h2>
                <p className="mt-2 text-sm leading-7 text-slate-500">مشاهده درآمد، موجودی قابل تسویه و تاریخچه درخواست‌ها</p>
                <span className="mt-4 inline-block text-sm font-bold text-rose-700">ورود به امور مالی ←</span>
              </Link>
              <Link href="/account/seller-questions" className="group min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-rose-300 sm:p-6">
                <div className="text-2xl">💬</div>
                <h2 className="mt-3 text-lg font-black">پرسش‌های محصولات</h2>
                <p className="mt-2 text-sm leading-7 text-slate-500">مشاهده پرسش خریداران و ارسال پاسخ از پنل فروشنده</p>
                <span className="mt-4 inline-block text-sm font-bold text-rose-700">مدیریت پرسش‌ها ←</span>
              </Link>
              <Link href="/account/seller-returns" className="group min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-rose-300 sm:p-6">
                <div className="text-2xl">↩️</div>
                <h2 className="mt-3 text-lg font-black">درخواست‌های مرجوعی</h2>
                <p className="mt-2 text-sm leading-7 text-slate-500">پیگیری مرجوعی‌هایی که شامل محصولات فروشگاه شما هستند</p>
                <span className="mt-4 inline-block text-sm font-bold text-rose-700">مشاهده مرجوعی‌ها ←</span>
              </Link>
              <Link href="/account/seller-inventory" className="group min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-rose-300 sm:p-6">
                <div className="text-2xl">📊</div>
                <h2 className="mt-3 text-lg font-black">موجودی و تاریخچه انبار</h2>
                <p className="mt-2 text-sm leading-7 text-slate-500">مشاهده موجودی فعلی و سوابق ورود، خروج و اصلاح کالاها</p>
                <span className="mt-4 inline-block text-sm font-bold text-rose-700">مشاهده انبار ←</span>
              </Link>
              <Link href="/account/seller-performance" className="group min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-rose-300 sm:p-6">
                <div className="text-2xl">📈</div>
                <h2 className="mt-3 text-lg font-black">گزارش عملکرد فروشگاه</h2>
                <p className="mt-2 text-sm leading-7 text-slate-500">تحلیل فروش، درآمد، محصولات، رضایت مشتریان و تسویه‌ها</p>
                <span className="mt-4 inline-block text-sm font-bold text-rose-700">مشاهده گزارش ←</span>
              </Link>
              <Link href="/account/seller-reviews" className="group min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-rose-300 sm:p-6">
                <div className="text-2xl">⭐</div>
                <h2 className="mt-3 text-lg font-black">مدیریت دیدگاه‌ها</h2>
                <p className="mt-2 text-sm leading-7 text-slate-500">پاسخ به نظر خریداران و نمایش پاسخ در صفحه محصولات</p>
                <span className="mt-4 inline-block text-sm font-bold text-rose-700">مدیریت دیدگاه‌ها ←</span>
              </Link>
              <Link href="/account/seller-settings" className="group min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-rose-300 sm:p-6">
                <div className="text-2xl">⚙️</div>
                <h2 className="mt-3 text-lg font-black">تنظیمات فروشگاه</h2>
                <p className="mt-2 text-sm leading-7 text-slate-500">ویرایش نام، نشانی عمومی و معرفی فروشگاه</p>
                <span className="mt-4 inline-block text-sm font-bold text-rose-700">تنظیم فروشگاه ←</span>
              </Link>
            </section>

            <section aria-label="آخرین سفارش‌های فروشگاه" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
                <div className="min-w-0 flex-1">
                  <h2 className="font-black">آخرین سفارش‌های فروشگاه</h2>
                  <p className="mt-1 text-xs text-slate-500">آخرین سفارش‌هایی که شامل محصولات شما هستند</p>
                </div>
                <Link href="/account/seller-orders" className="text-xs font-bold text-rose-700 hover:underline">مشاهده همه</Link>
              </div>
              {orders.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">هنوز سفارشی برای فروشگاه شما ثبت نشده است.</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {orders.slice(0, 5).map((order) => (
                    <div key={order.id} className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
                      <div className="min-w-0 flex-1">
                        <div className="break-words font-bold">{order.orderNumber}</div>
                        <div className="mt-1 text-xs text-slate-500">{new Date(order.createdAt).toLocaleDateString("fa-IR")} · {order.items.length.toLocaleString("fa-IR")} قلم</div>
                      </div>
                      <span className="rounded-full bg-slate-100 px-3 py-2 text-xs font-semibold">{labels[order.status] || order.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
        <footer className="text-center text-xs text-slate-400">© Eriksport — پنل فروشندگان</footer>
      </div>
    </main>
  );
}
