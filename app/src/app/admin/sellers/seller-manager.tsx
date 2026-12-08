"use client";

import { useEffect, useMemo, useState } from "react";

type SellerPerformance = {
  orderCount: number;
  itemCount: number;
  quantitySold: number;
  grossSales: string | number;
  commissionTotal: string | number;
  sellerEarnings: string | number;
  sellerRefunded: string | number;
  netSellerEarnings: string | number;
  averageOrderValue: string | number;
  orderStatuses: Record<string, number>;
  payouts: Array<{ status: string; amount: number; count: number }>;
};

type Seller = {
  id: string;
  storeName: string;
  slug: string;
  description?: string | null;
  status: string;
  commissionRate: number | string;
  rejectionReason?: string | null;
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    phone?: string | null;
    status: string;
    createdAt: string;
  };
  _count: {
    products: number;
    orderItems: number;
    payouts: number;
  };
};

const labels: Record<string, string> = {
  PENDING: "در انتظار بررسی",
  APPROVED: "تأیید شده",
  REJECTED: "رد شده",
  SUSPENDED: "تعلیق شده"
};

export default function SellerManager() {
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [commissionDrafts, setCommissionDrafts] = useState<Record<string, string>>({});
  const [profileDrafts, setProfileDrafts] = useState<Record<string, { storeName: string; slug: string; description: string }>>({});
  const [performance, setPerformance] = useState<Record<string, SellerPerformance>>({});
  const [performanceBusy, setPerformanceBusy] = useState("");

  async function load() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/sellers", {
        credentials: "include",
        cache: "no-store"
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "دریافت اطلاعات ناموفق بود");
      }

      setSellers(result.sellers);
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "خطا در دریافت اطلاعات");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function changeStatus(
    seller: Seller,
    action: string,
    reason = ""
  ) {
    if (busy) return;

    const messages: Record<string, string> = {
      APPROVE: "درخواست فروشندگی تأیید شود؟",
      REJECT: "درخواست فروشندگی رد شود؟",
      SUSPEND: "فروشگاه این فروشنده تعلیق شود؟",
      REACTIVATE: "فروشنده دوباره فعال شود؟"
    };

    if (!confirm(messages[action])) return;

    setBusy(seller.id);
    setMessage("");

    try {
      const response = await fetch("/api/admin/sellers", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sellerId: seller.id,
          action,
          reason
        })
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "عملیات انجام نشد");
      }

      setMessage(result.message);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "خطا در تغییر وضعیت");
    } finally {
      setBusy("");
    }
  }

  async function saveCommission(seller: Seller) {
    if (busy) return;
    const value = commissionDrafts[seller.id] ?? String(seller.commissionRate);
    const rate = Number(value);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100 || Math.round(rate * 100) !== rate * 100) {
      setMessage("نرخ کمیسیون باید بین صفر تا ۱۰۰ و حداکثر با دو رقم اعشار باشد.");
      return;
    }
    setBusy(seller.id);
    setMessage("");
    try {
      const response = await fetch("/api/admin/sellers", {
        method: "PATCH", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sellerId: seller.id, action: "UPDATE_COMMISSION", commissionRate: rate })
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "ذخیره کمیسیون ناموفق بود");
      setMessage(result.message);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "خطا در ذخیره کمیسیون");
    } finally { setBusy(""); }
  }

  async function loadPerformance(seller: Seller) {
    if (performanceBusy) return;
    setPerformanceBusy(seller.id);
    try {
      const response = await fetch(`/api/admin/sellers/${encodeURIComponent(seller.id)}/performance`, {
        credentials: "include", cache: "no-store"
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "دریافت گزارش ناموفق بود");
      setPerformance(old => ({ ...old, [seller.id]: result.metrics }));
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "خطا در دریافت گزارش عملکرد");
    } finally { setPerformanceBusy(""); }
  }

  async function saveProfile(seller: Seller) {
    if (busy) return;
    const draft = profileDrafts[seller.id] ?? {
      storeName: seller.storeName,
      slug: seller.slug,
      description: seller.description || ""
    };
    setBusy(seller.id);
    setMessage("");
    try {
      const response = await fetch("/api/admin/sellers", {
        method: "PATCH", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sellerId: seller.id, action: "UPDATE_PROFILE", ...draft })
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "ذخیره پروفایل ناموفق بود");
      setMessage(result.message);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "خطا در ذخیره پروفایل فروشگاه");
    } finally { setBusy(""); }
  }

  const filtered = useMemo(() => {
    return sellers.filter(seller => {
      const text = [
        seller.storeName,
        seller.user?.name,
        seller.user?.email,
        seller.user?.phone
      ].join(" ").toLowerCase();

      return (
        text.includes(search.toLowerCase()) &&
        (filter === "ALL" || seller.status === filter)
      );
    });
  }, [sellers, search, filter]);

  const card = "rounded-2xl border border-gray-200 bg-white p-4 shadow-sm";
  const button = "rounded-xl px-3 py-2 text-sm font-bold disabled:opacity-50";

  if (loading && sellers.length === 0) {
    return <div dir="rtl" role="status" aria-live="polite" className="p-8 text-center">در حال دریافت فروشندگان...</div>;
  }

  return (
    <main dir="rtl" className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">

        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-gray-900">
              مدیریت فروشندگان
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              بررسی درخواست‌ها و مدیریت فروشگاه‌ها
            </p>
          </div>

          <button
            type="button"
            onClick={load}
            disabled={loading}
            aria-label="به‌روزرسانی فهرست فروشندگان"
            className={button + " bg-gray-900 text-white"}
          >
            بروزرسانی
          </button>
        </header>

        {message && (
          <div role="status" aria-live="polite" className="rounded-xl border border-gray-200 bg-white p-3 text-sm">
            {message}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-4">
          {[
            ["کل فروشندگان", sellers.length],
            ["در انتظار بررسی", sellers.filter(s => s.status === "PENDING").length],
            ["تأیید شده", sellers.filter(s => s.status === "APPROVED").length],
            ["تعلیق شده", sellers.filter(s => s.status === "SUSPENDED").length]
          ].map(([title, value]) => (
            <div className={card} key={String(title)}>
              <p className="text-sm text-gray-500">{title}</p>
              <p className="mt-2 text-2xl font-black">{value}</p>
            </div>
          ))}
        </div>

        <section aria-label="جست‌وجو و فیلتر فروشندگان" className={card + " space-y-3"}>
          <label className="block">
            <span className="sr-only">جست‌وجوی فروشندگان</span>
            <input
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="جست‌وجوی فروشگاه، نام، ایمیل یا موبایل..."
            className="w-full rounded-xl border border-gray-300 p-3 text-sm outline-none focus:border-emerald-600"
          />
          </label>
          <label className="block">
            <span className="sr-only">فیلتر وضعیت فروشنده</span>
            <select
            value={filter}
            onChange={e => setFilter(e.target.value)}
            className="w-full rounded-xl border border-gray-300 bg-white p-3 text-sm"
          >
            <option value="ALL">همه وضعیت‌ها</option>
            <option value="PENDING">در انتظار بررسی</option>
            <option value="APPROVED">تأیید شده</option>
            <option value="REJECTED">رد شده</option>
            <option value="SUSPENDED">تعلیق شده</option>
          </select>
          </label>
        </section>

        <section className="space-y-3">
          {filtered.map(seller => (
            <article className={card} key={seller.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-black">
                    {seller.storeName}
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    {seller.user?.name || "بدون نام"}
                  </p>
                  <p className="mt-1 text-sm text-gray-500">
                    {seller.user?.email}
                  </p>
                  <p className="mt-1 text-sm text-gray-500">
                    {seller.user?.phone || "شماره موبایل ثبت نشده"}
                  </p>
                </div>

                <span className="rounded-full bg-gray-100 px-3 py-2 text-sm font-bold">
                  {labels[seller.status] || seller.status}
                </span>
              </div>

              {seller.description && (
                <p className="mt-3 text-sm leading-7 text-gray-600">
                  {seller.description}
                </p>
              )}

              <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-gray-50 p-3 sm:grid-cols-4">
                <div>
                  <p className="text-xs text-gray-500">محصولات</p>
                  <p className="mt-1 font-bold">{seller._count.products}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">اقلام سفارش</p>
                  <p className="mt-1 font-bold">{seller._count.orderItems}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">درخواست تسویه</p>
                  <p className="mt-1 font-bold">{seller._count.payouts}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">کمیسیون فعلی</p>
                  <p className="mt-1 font-bold">{Number(seller.commissionRate)}٪</p>
                </div>
              </div>

              {seller.rejectionReason && (
                <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">
                  دلیل رد: {seller.rejectionReason}
                </p>
              )}

              <p className="mt-3 text-xs text-gray-400">
                تاریخ ثبت: {new Date(seller.createdAt).toLocaleDateString("fa-IR")}
              </p>

              <div className="mt-4 rounded-xl border border-gray-200 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold">گزارش عملکرد فروشنده</h3>
                  <button type="button" disabled={!!performanceBusy}
                    aria-busy={performanceBusy === seller.id}
                    onClick={() => loadPerformance(seller)}
                    className={button + " bg-indigo-700 text-white disabled:cursor-not-allowed disabled:opacity-50"}>
                    {performanceBusy === seller.id ? "در حال دریافت..." : performance[seller.id] ? "به‌روزرسانی گزارش" : "مشاهده عملکرد"}
                  </button>
                </div>
                {performance[seller.id] && (
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      ["تعداد سفارش", performance[seller.id].orderCount],
                      ["تعداد اقلام", performance[seller.id].itemCount],
                      ["تعداد واحد فروخته‌شده", performance[seller.id].quantitySold],
                      ["فروش ناخالص", Number(performance[seller.id].grossSales).toLocaleString("fa-IR")],
                      ["کمیسیون محاسبه‌شده", Number(performance[seller.id].commissionTotal).toLocaleString("fa-IR")],
                      ["سهم ناخالص فروشنده", Number(performance[seller.id].sellerEarnings).toLocaleString("fa-IR")],
                      ["بازپرداخت کسرشده", Number(performance[seller.id].sellerRefunded).toLocaleString("fa-IR")],
                      ["سهم خالص فروشنده", Number(performance[seller.id].netSellerEarnings).toLocaleString("fa-IR")],
                      ["میانگین ارزش سفارش", Math.round(Number(performance[seller.id].averageOrderValue)).toLocaleString("fa-IR")]
                    ].map(([label, value]) => (
                      <div key={String(label)} className="rounded-lg bg-gray-50 p-2">
                        <p className="text-xs text-gray-500">{label}</p>
                        <p className="mt-1 break-words text-sm font-bold">{value}</p>
                      </div>
                    ))}
                    <div className="rounded-lg bg-gray-50 p-2">
                      <p className="text-xs text-gray-500">وضعیت سفارش‌ها</p>
                      <p className="mt-1 text-xs leading-6">{Object.entries(performance[seller.id].orderStatuses).map(([status, count]) => `${labels[status] || status}: ${count}`).join("، ") || "بدون سفارش"}</p>
                    </div>
                    <div className="col-span-2 rounded-lg bg-gray-50 p-2 sm:col-span-4">
                      <p className="text-xs text-gray-500">وضعیت تسویه‌ها</p>
                      <p className="mt-1 text-xs leading-6">{performance[seller.id].payouts.map(p => `${p.status}: ${p.count} مورد، ${p.amount.toLocaleString("fa-IR")}`).join(" | ") || "بدون درخواست تسویه"}</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4 space-y-3 rounded-xl border border-dashed p-3">
                <h3 className="text-sm font-bold">ویرایش اطلاعات فروشگاه</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1 text-xs text-gray-600">نام فروشگاه
                    <input aria-label="نام فروشگاه" maxLength={80}
                      value={profileDrafts[seller.id]?.storeName ?? seller.storeName}
                      onChange={e => setProfileDrafts(old => ({ ...old, [seller.id]: { storeName: e.target.value, slug: old[seller.id]?.slug ?? seller.slug, description: old[seller.id]?.description ?? seller.description ?? "" } }))}
                      className="w-full rounded-lg border p-2 text-sm"/>
                  </label>
                  <label className="space-y-1 text-xs text-gray-600">نشانی انگلیسی فروشگاه
                    <input aria-label="نشانی انگلیسی فروشگاه" maxLength={80} dir="ltr" placeholder="my-store"
                      value={profileDrafts[seller.id]?.slug ?? seller.slug}
                      onChange={e => setProfileDrafts(old => ({ ...old, [seller.id]: { storeName: old[seller.id]?.storeName ?? seller.storeName, slug: e.target.value, description: old[seller.id]?.description ?? seller.description ?? "" } }))}
                      className="w-full rounded-lg border p-2 text-sm"/>
                  </label>
                </div>
                <label className="block space-y-1 text-xs text-gray-600">توضیحات فروشگاه
                  <textarea aria-label="توضیحات فروشگاه" maxLength={1000} rows={3}
                    value={profileDrafts[seller.id]?.description ?? seller.description ?? ""}
                    onChange={e => setProfileDrafts(old => ({ ...old, [seller.id]: { storeName: old[seller.id]?.storeName ?? seller.storeName, slug: old[seller.id]?.slug ?? seller.slug, description: e.target.value } }))}
                    className="w-full rounded-lg border p-2 text-sm"/>
                </label>
                <button type="button" disabled={!!busy}
                  onClick={() => saveProfile(seller)}
                  className={button + " bg-slate-800 text-white"}>
                  ذخیره اطلاعات فروشگاه
                </button>
              </div>

              <div className="mt-4 flex flex-wrap items-end gap-2 rounded-xl border border-dashed p-3">
                <label className="min-w-36 flex-1 space-y-1 text-xs text-gray-600">
                  نرخ کمیسیون (درصد)
                  <input aria-label="نرخ کمیسیون فروشنده به درصد" type="number" min="0" max="100" step="0.01"
                    value={commissionDrafts[seller.id] ?? String(seller.commissionRate)}
                    onChange={e => setCommissionDrafts(old => ({ ...old, [seller.id]: e.target.value }))}
                    className="w-full rounded-lg border p-2 text-sm"/>
                </label>
                <button type="button" disabled={!!busy}
                  onClick={() => saveCommission(seller)}
                  className={button + " bg-slate-800 text-white"}>
                  ذخیره کمیسیون
                </button>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {seller.status === "PENDING" && (
                  <>
                    <button
                      disabled={!!busy}
                      onClick={() => changeStatus(seller, "APPROVE")}
                      className={button + " bg-emerald-700 text-white"}
                    >
                      تأیید فروشنده
                    </button>

                    <button
                      disabled={!!busy}
                      onClick={() => {
                        const reason = prompt("دلیل رد درخواست را بنویس:");
                        if (reason?.trim()) {
                          changeStatus(seller, "REJECT", reason);
                        }
                      }}
                      className={button + " bg-red-600 text-white"}
                    >
                      رد درخواست
                    </button>
                  </>
                )}

                {seller.status === "APPROVED" && (
                  <button
                    disabled={!!busy}
                    onClick={() => changeStatus(seller, "SUSPEND")}
                    className={button + " bg-red-600 text-white"}
                  >
                    تعلیق فروشنده
                  </button>
                )}

                {(seller.status === "SUSPENDED" || seller.status === "REJECTED") && (
                  <button
                    disabled={!!busy}
                    onClick={() => changeStatus(seller, "REACTIVATE")}
                    className={button + " bg-emerald-700 text-white"}
                  >
                    فعال‌سازی مجدد
                  </button>
                )}
              </div>
            </article>
          ))}

          {filtered.length === 0 && (
            <div className={card + " text-center text-gray-500"}>
              فروشنده‌ای با این مشخصات پیدا نشد.
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
