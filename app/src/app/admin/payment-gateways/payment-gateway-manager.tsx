"use client";

import { useEffect, useState } from "react";

type GatewayCode = "ZIBAL" | "TOROBPAY";
type Gateway = { id: string; name: string; code: GatewayCode; isActive: boolean; isTest: boolean };
type Provider = { name: string; configured: boolean };

const definitions: Array<{ code: GatewayCode; title: string; description: string; credentialHint: string }> = [
  { code: "ZIBAL", title: "زیبال (Zibal)", description: "پرداخت آنلاین بانکی", credentialHint: "متغیر امن ZIBAL_MERCHANT" },
  { code: "TOROBPAY", title: "ترب‌پی (TorobPay)", description: "خرید اعتباری و پرداخت اقساطی", credentialHint: "چهار متغیر امن TOROBPAY_*" },
];

export default function PaymentGatewayManager() {
  const [gateways, setGateways] = useState<Gateway[]>([]);
  const [providers, setProviders] = useState<Record<GatewayCode, Provider>>({
    ZIBAL: { name: "زیبال", configured: false },
    TOROBPAY: { name: "ترب‌پی", configured: false },
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<GatewayCode | "">("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/payment-gateways", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "دریافت تنظیمات ناموفق بود");
      setGateways(Array.isArray(data.gateways) ? data.gateways : []);
      if (data.providers) setProviders(data.providers);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "خطا در دریافت تنظیمات");
    } finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []);

  async function save(code: GatewayCode, method: "POST" | "PATCH", body?: Record<string, boolean>) {
    setSaving(code);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/payment-gateways", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, ...(body || {}) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "ذخیره تنظیمات ناموفق بود");
      setMessage(data.message || "تنظیمات درگاه ذخیره شد.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "خطا در ذخیره تنظیمات");
    } finally { setSaving(""); }
  }

  return (
    <main dir="rtl" className="space-y-6">
      <header>
        <h1 className="text-2xl font-black">درگاه‌های پرداخت Eriksport</h1>
        <p className="mt-2 text-sm text-gray-500">زیبال و ترب‌پی می‌توانند مستقل از یکدیگر فعال باشند. اطلاعات محرمانه فقط از متغیرهای امن محیط سرور خوانده می‌شوند.</p>
      </header>
      {(error || message) && <div role={error ? "alert" : "status"} className={`rounded-xl border p-3 text-sm ${error ? "border-red-200 bg-red-50 text-red-700" : "border-rose-200 bg-rose-50 text-rose-800"}`}>{error || message}</div>}
      {loading ? <div className="rounded-2xl border bg-white p-6 text-center">در حال دریافت تنظیمات...</div> : (
        <div className="grid gap-5 lg:grid-cols-2">
          {definitions.map((definition) => {
            const gateway = gateways.find((item) => item.code === definition.code);
            const provider = providers[definition.code];
            const busy = saving === definition.code;
            return (
              <section key={definition.code} className="space-y-5 rounded-2xl border bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><h2 className="text-lg font-black">{definition.title}</h2><p className="mt-1 text-sm text-gray-500">{definition.description}</p></div>
                  <span className={`rounded-full px-3 py-2 text-xs font-bold ${gateway?.isActive ? "bg-rose-50 text-rose-800" : "bg-gray-100 text-gray-600"}`}>{gateway?.isActive ? "فعال" : "غیرفعال"}</span>
                </div>
                <div className="rounded-xl bg-gray-50 p-4">
                  <div className="text-xs text-gray-500">وضعیت اطلاعات اتصال</div>
                  <div className="mt-2 font-bold">{provider.configured ? "اطلاعات محرمانه در محیط سرور موجود است" : "اطلاعات اتصال هنوز تنظیم نشده"}</div>
                  <p className="mt-1 text-xs text-gray-500">{definition.credentialHint}</p>
                </div>
                {gateway && definition.code === "ZIBAL" && (
                  <label className="flex items-center gap-3 text-sm">
                    <input type="checkbox" checked={gateway.isTest} disabled={Boolean(saving)} onChange={(event) => void save(definition.code, "PATCH", { isTest: event.target.checked })}/>
                    حالت آزمایشی
                  </label>
                )}
                <div className="flex flex-wrap gap-2">
                  {!gateway ? (
                    <button type="button" disabled={busy || !provider.configured} onClick={() => void save(definition.code, "POST")} className="rounded-xl bg-neutral-900 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">
                      {busy ? "در حال ذخیره..." : "ثبت و فعال‌سازی"}
                    </button>
                  ) : (
                    <button type="button" disabled={busy || (!provider.configured && !gateway.isActive)} onClick={() => void save(definition.code, "PATCH", { isActive: !gateway.isActive })} className="rounded-xl bg-neutral-900 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">
                      {busy ? "در حال ذخیره..." : gateway.isActive ? "غیرفعال‌کردن" : "فعال‌کردن"}
                    </button>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
      <button type="button" disabled={Boolean(saving) || loading} onClick={() => void load()} className="rounded-xl border px-5 py-3 text-sm font-bold">تازه‌سازی وضعیت</button>
    </main>
  );
}
