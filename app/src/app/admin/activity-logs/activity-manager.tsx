"use client";

import { useEffect, useState } from "react";

type Log = {
  id: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  details: unknown;
  createdAt: string;
  actor: { id: string; name: string; email: string | null; role: string };
};

type Pagination = { page: number; pageSize: number; total: number; totalPages: number };

export default function ActivityManager() {
  const [logs, setLogs] = useState<Log[]>([]);
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1, pageSize: 50, total: 0, totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load(nextPage = page) {
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ page: String(nextPage) });
    if (search.trim()) params.set("search", search.trim());
    if (action) params.set("action", action);
    if (from) params.set("from", new Date(from).toISOString());
    if (to) params.set("to", new Date(to).toISOString());

    try {
      const response = await fetch(
        `/api/admin/activity-logs?${params.toString()}`,
        { cache: "no-store" }
      );
      const data = await response.json();
      if (!response.ok || !data.success) {
        setLogs([]);
        setPagination({ page: 1, pageSize: 50, total: 0, totalPages: 0 });
        setError(data.message || "دریافت گزارش‌ها ناموفق بود.");
        return;
      }
      setLogs(data.logs);
      setPagination(data.pagination);
      setPage(data.pagination.page);
    } catch {
      setError("ارتباط با سرور برقرار نشد. دوباره تلاش کنید.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load(1);
  }, []);

  function searchLogs() {
    load(1);
  }

  return (
    <main dir="rtl" className="space-y-6 p-4 md:p-8">
      <div>
        <h1 className="text-2xl font-bold">گزارش فعالیت‌ها</h1>
        <p className="mt-2 text-sm text-gray-500">
          تاریخچه عملیات مدیریتی و فعالیت کارکنان؛ جدیدترین رویدادها در ابتدا نمایش داده می‌شوند.
        </p>
      </div>

      <section className="grid gap-3 rounded-2xl border bg-white p-4 sm:grid-cols-2 xl:grid-cols-4">
        <label className="space-y-1 text-sm">
          <span>جست‌وجو</span>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => e.key === "Enter" && searchLogs()}
            placeholder="کارمند، عملیات یا شناسه..."
            className="w-full rounded-xl border p-3"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span>نوع عملیات</span>
          <select
            value={action}
            onChange={e => setAction(e.target.value)}
            className="w-full rounded-xl border p-3"
          >
            <option value="">همه عملیات</option>
            <option value="APPROVE">تأیید</option>
            <option value="REJECT">رد</option>
            <option value="SUSPEND">تعلیق</option>
            <option value="ACTIVATE">فعال‌سازی</option>
            <option value="UPDATE_COMMISSION">تغییر کمیسیون</option>
            <option value="SELLER_COMMISSION_UPDATED">تغییر کمیسیون فروشنده</option>
            <option value="UPDATE_PAYOUT">تغییر تسویه</option>
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span>از تاریخ</span>
          <input type="datetime-local" value={from} onChange={e => setFrom(e.target.value)}
            className="w-full rounded-xl border p-3" />
        </label>
        <label className="space-y-1 text-sm">
          <span>تا تاریخ</span>
          <input type="datetime-local" value={to} onChange={e => setTo(e.target.value)}
            className="w-full rounded-xl border p-3" />
        </label>
        <div className="flex items-end gap-2 sm:col-span-2 xl:col-span-4">
          <button onClick={searchLogs} disabled={loading}
            className="rounded-xl bg-gray-900 px-6 py-3 text-white disabled:opacity-50">
            جست‌وجو
          </button>
          <button onClick={() => {
            setSearch(""); setAction(""); setFrom(""); setTo("");
            setPage(1);
            setTimeout(() => load(1), 0);
          }} disabled={loading}
            className="rounded-xl border px-5 py-3 disabled:opacity-50">
            پاک‌کردن فیلترها
          </button>
        </div>
      </section>

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}

      <section className="overflow-hidden rounded-2xl border bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b p-4">
          <strong>گزارش‌های ثبت‌شده</strong>
          <span className="text-sm text-gray-500">
            {pagination.total.toLocaleString("fa-IR")} رویداد · صفحه {pagination.page.toLocaleString("fa-IR")} از {Math.max(pagination.totalPages, 1).toLocaleString("fa-IR")}
          </span>
        </div>

        {loading ? (
          <p className="p-6">در حال دریافت گزارش‌ها...</p>
        ) : logs.length === 0 ? (
          <p className="p-6 text-gray-500">گزارشی برای این فیلترها پیدا نشد.</p>
        ) : (
          <div className="divide-y">
            {logs.map(log => (
              <article key={log.id} className="space-y-2 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>{log.action}</strong>
                  <span className="text-xs text-gray-500">
                    {new Date(log.createdAt).toLocaleString("fa-IR")}
                  </span>
                </div>
                <p className="text-sm">
                  انجام‌دهنده: {log.actor.name}
                  {log.actor.email ? ` (${log.actor.email})` : ""}
                </p>
                <p className="text-sm text-gray-500">
                  بخش: {log.targetType || "نامشخص"}
                  {log.targetId ? ` | شناسه: ${log.targetId}` : ""}
                </p>
                {log.details != null && (
                  <details className="text-sm">
                    <summary className="cursor-pointer">جزئیات عملیات</summary>
                    <pre className="mt-2 overflow-auto rounded-lg bg-gray-100 p-3 text-xs text-gray-800">
                      {JSON.stringify(log.details, null, 2)}
                    </pre>
                  </details>
                )}
              </article>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between border-t p-4">
          <button onClick={() => load(page - 1)} disabled={loading || page <= 1}
            className="rounded-lg border px-4 py-2 text-sm disabled:opacity-40">
            صفحه قبل
          </button>
          <span className="text-xs text-gray-500">
            نمایش {logs.length.toLocaleString("fa-IR")} مورد از حداکثر ۵۰ مورد
          </span>
          <button onClick={() => load(page + 1)}
            disabled={loading || page >= pagination.totalPages}
            className="rounded-lg border px-4 py-2 text-sm disabled:opacity-40">
            صفحه بعد
          </button>
        </div>
      </section>
    </main>
  );
}
