"use client";

import { useEffect, useState } from "react";

type Gateway = { id: string; name: string; code: string; isActive: boolean; isTest: boolean };

export default function PaymentGatewayManager() {
  const [gateway, setGateway] = useState<Gateway | null>(null);
  const [configured, setConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/payment-gateways", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "دریافت تنظیمات ناموفق بود");
      setGateway(data.gateway || null);
      setConfigured(Boolean(data.configured));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "خطا در دریافت تنظیمات");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function save(method: "POST" | "PATCH", body?: Record<string, boolean>) {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/payment-gateways", {
        method,
        headers: { "Content-Type": "application/json" },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "ذخیره تنظیمات ناموفق بود");
      setMessage(data.message || "تنظیمات زیبال ذخیره شد");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "خطا در ذخیره تنظیمات");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main dir="rtl" className="space-y-6">
      <header>
        <h1 className="text-2xl font-black">درگاه پرداخت زیبال</h1>
        <p className="mt-2 text-sm text-gray-500">درگاه منتخب Erikmarket برای اتصال پرداخت آنلاین در فاز نهایی</p>
      </header>
      {(error || message) && <div className={`rounded-xl border p-3 text-sm ${error ? "border-red-200 bg-red-50 text-red-700" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{error || message}</div>}
      {loading ? <div className="rounded-2xl border bg-white p-6 text-center">در حال دریافت تنظیمات...</div> : (
        <section className="space-y-5 rounded-2xl border bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><div className="text-lg font-black">زیبال (Zibal)</div><div className="mt-1 text-sm text-gray-500">کد درگاه: ZIBAL</div></div>
            <span className={`rounded-full px-3 py-2 text-xs font-bold ${gateway?.isActive ? "bg-emerald-100 text-emerald-800" : "bg-gray-100 text-gray-600"}`}>{gateway?.isActive ? "درگاه منتخب در تنظیمات" : "هنوز فعال نشده"}</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-gray-50 p-4"><div className="text-xs text-gray-500">وضعیت کلید پذیرنده</div><div className="mt-2 font-bold">{configured ? "متغیر امن ZIBAL_MERCHANT موجود است" : "متغیر امن ZIBAL_MERCHANT تنظیم نشده"}</div></div>
            <div className="rounded-xl bg-gray-50 p-4"><div className="text-xs text-gray-500">وضعیت اتصال فنی</div><div className="mt-2 font-bold text-amber-700">هنوز متصل نشده</div></div>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-7 text-amber-900">
            کلید پذیرنده در دیتابیس یا پاسخ API ذخیره و نمایش داده نمی‌شود. اطلاعات محرمانه فقط از متغیر امن ZIBAL_MERCHANT خوانده می‌شود. فعال‌کردن این گزینه به معنی آماده‌بودن پرداخت واقعی نیست؛ درخواست و تأیید تراکنش در فاز پایانی پیاده‌سازی خواهد شد.
          </div>
          {gateway && <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={gateway.isTest} disabled={saving} onChange={(event) => save("PATCH", { isTest: event.target.checked })} />حالت آزمایشی برای تنظیمات آینده</label>}
          <div className="flex flex-wrap gap-2">
            {!gateway ? <button disabled={saving} onClick={() => save("POST")} className="rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{saving ? "در حال ذخیره..." : "ثبت زیبال به‌عنوان درگاه منتخب"}</button> : <button disabled={saving || (!configured && !gateway.isActive)} onClick={() => save("PATCH", { isActive: !gateway.isActive })} className={`rounded-xl px-5 py-3 text-sm font-bold text-white disabled:opacity-50 ${gateway.isActive ? "bg-gray-700" : "bg-emerald-700"}`}>{saving ? "در حال ذخیره..." : gateway.isActive ? "غیرفعال‌کردن درگاه منتخب" : "فعال‌کردن درگاه منتخب"}</button>}
            <button disabled={saving} onClick={load} className="rounded-xl border px-5 py-3 text-sm font-bold">تازه‌سازی وضعیت</button>
          </div>
        </section>
      )}
    </main>
  );
}
