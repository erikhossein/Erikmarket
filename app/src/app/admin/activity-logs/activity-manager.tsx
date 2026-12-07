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

export default function ActivityManager() {
  const [logs, setLogs] = useState<Log[]>([]);
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (action) params.set("action", action);

    try {
      const response = await fetch(
        `/api/admin/activity-logs?${params.toString()}`,
        { cache: "no-store" }
      );
      const data = await response.json();
      setLogs(response.ok && data.success ? data.logs : []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <main dir="rtl" className="space-y-6 p-4 md:p-8">
      <div>
        <h1 className="text-2xl font-bold">گزارش فعالیت‌ها</h1>
        <p className="mt-2 text-sm text-gray-500">
          تاریخچه عملیات مدیریتی و فعالیت کارکنان
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          onKeyDown={e => e.key === "Enter" && load()}
          placeholder="جست‌وجوی کارمند یا عملیات..."
          className="min-w-0 flex-1 rounded-xl border p-3"
        />
        <select
          value={action}
          onChange={e => setAction(e.target.value)}
          className="rounded-xl border p-3"
        >
          <option value="">همه عملیات</option>
          <option value="APPROVE">تأیید</option>
          <option value="REJECT">رد</option>
          <option value="SUSPEND">تعلیق</option>
          <option value="ACTIVATE">فعال‌سازی</option>
          <option value="UPDATE_COMMISSION">تغییر کمیسیون</option>
          <option value="UPDATE_PAYOUT">تغییر تسویه</option>
        </select>
        <button
          onClick={load}
          className="rounded-xl bg-gray-900 px-6 py-3 text-white"
        >
          جست‌وجو
        </button>
      </div>

      <div className="rounded-2xl border">
        <div className="border-b p-4 font-bold">
          تعداد گزارش‌ها: {logs.length}
        </div>

        {loading ? (
          <p className="p-6">در حال دریافت گزارش‌ها...</p>
        ) : logs.length === 0 ? (
          <p className="p-6 text-gray-500">گزارشی پیدا نشد.</p>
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
      </div>
    </main>
  );
}
