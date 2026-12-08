"use client";

import { useEffect, useMemo, useState } from "react";

type Customer = {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  status: string;
  createdAt: string;
  _count: {
    orders: number;
    addresses: number;
    favorites: number;
  };
};

const statusLabels: Record<string, string> = {
  ACTIVE: "فعال",
  SUSPENDED: "مسدود",
  PENDING: "در انتظار"
};

export default function CustomerManager() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/customers", {
        credentials: "include",
        cache: "no-store"
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok || !result.success) {
        throw new Error(result.message || "دریافت مشتریان ناموفق بود");
      }

      setCustomers(Array.isArray(result.customers) ? result.customers : []);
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

  async function changeStatus(customer: Customer, action: string) {
    if (busy) return;

    const question = action === "SUSPEND"
      ? "حساب این مشتری مسدود شود؟"
      : "حساب این مشتری فعال شود؟";

    if (!confirm(question)) return;

    setBusy(customer.id);
    setMessage("");

    try {
      const response = await fetch("/api/admin/customers", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: customer.id,
          action
        })
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "عملیات ناموفق بود");
      }

      setMessage(result.message);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "خطا در تغییر وضعیت");
    } finally {
      setBusy("");
    }
  }

  const filtered = useMemo(() => {
    return customers.filter(customer => {
      const text = [
        customer.name,
        customer.email,
        customer.phone
      ].join(" ").toLowerCase();

      return (
        text.includes(search.toLowerCase()) &&
        (filter === "ALL" || customer.status === filter)
      );
    });
  }, [customers, search, filter]);

  const card = "rounded-2xl border border-gray-200 bg-white p-4 shadow-sm";
  const button = "rounded-xl px-4 py-2 text-sm font-bold disabled:opacity-50";

  if (loading && customers.length === 0) {
    return <div dir="rtl" role="status" aria-live="polite" className="p-8 text-center">در حال دریافت مشتریان...</div>;
  }

  return (
    <main dir="rtl" aria-busy={loading || !!busy} className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">

        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-gray-900">
              مدیریت مشتریان
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              مدیریت حساب‌ها و بررسی فعالیت مشتریان
            </p>
          </div>

          <button
            type="button"
            onClick={load}
            disabled={loading}
            aria-label="به‌روزرسانی فهرست مشتریان"
            className={button + " bg-gray-900 text-white"}
          >
            {loading ? "در حال بروزرسانی..." : "بروزرسانی"}
          </button>
        </header>

        {message && (
          <div role="status" aria-live="polite" className="rounded-xl border border-gray-200 bg-white p-3 text-sm">
            {message}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          {[
            ["کل مشتریان", customers.length],
            ["حساب‌های فعال", customers.filter(c => c.status === "ACTIVE").length],
            ["حساب‌های مسدود", customers.filter(c => c.status === "SUSPENDED").length]
          ].map(([title, value]) => (
            <div className={card} key={String(title)}>
              <p className="text-sm text-gray-500">{title}</p>
              <p className="mt-2 text-2xl font-black">{value}</p>
            </div>
          ))}
        </div>

        <section aria-label="جست‌وجو و فیلتر مشتریان" className={card + " space-y-3"}>
          <label className="block">
            <span className="sr-only">جست‌وجوی مشتریان</span>
            <input
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="جست‌وجو با نام، ایمیل یا شماره موبایل..."
            className="w-full rounded-xl border border-gray-300 p-3 text-sm outline-none focus:border-emerald-600"
          />
          </label>
          <label className="block">
            <span className="sr-only">فیلتر وضعیت مشتری</span>
            <select
            value={filter}
            onChange={e => setFilter(e.target.value)}
            className="w-full rounded-xl border border-gray-300 bg-white p-3 text-sm"
          >
            <option value="ALL">همه مشتریان</option>
            <option value="ACTIVE">فعال</option>
            <option value="SUSPENDED">مسدود</option>
            <option value="PENDING">در انتظار</option>
          </select>
          </label>
        </section>

        <section className="space-y-3">
          {filtered.map(customer => (
            <article className={card} key={customer.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-black">
                    {customer.name || "بدون نام"}
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    {customer.email}
                  </p>
                  <p className="mt-1 text-sm text-gray-500">
                    {customer.phone || "شماره موبایل ثبت نشده"}
                  </p>
                </div>

                <span className="rounded-full bg-gray-100 px-3 py-2 text-sm font-bold">
                  {statusLabels[customer.status] || customer.status}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl bg-gray-50 p-3">
                <div>
                  <p className="text-xs text-gray-500">سفارش‌ها</p>
                  <p className="mt-1 font-bold">{customer._count.orders}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">آدرس‌ها</p>
                  <p className="mt-1 font-bold">{customer._count.addresses}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">علاقه‌مندی‌ها</p>
                  <p className="mt-1 font-bold">{customer._count.favorites}</p>
                </div>
              </div>

              <p className="mt-3 text-xs text-gray-400">
                تاریخ عضویت: {new Date(customer.createdAt).toLocaleDateString("fa-IR")}
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                {customer.status !== "SUSPENDED" ? (
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() => changeStatus(customer, "SUSPEND")}
                    className={button + " bg-red-600 text-white"}
                  >
                    مسدود کردن حساب
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() => changeStatus(customer, "ACTIVATE")}
                    className={button + " bg-emerald-700 text-white"}
                  >
                    فعال‌سازی حساب
                  </button>
                )}
              </div>
            </article>
          ))}

          {filtered.length === 0 && (
            <div className={card + " text-center text-gray-500"}>
              مشتری‌ای با این مشخصات پیدا نشد.
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
