"use client";

import { useEffect, useState } from "react";

type Gateway = {
  id: string;
  name: string;
  code: string;
  merchantId: string | null;
  isActive: boolean;
  isTest: boolean;
};

const empty = {
  name: "",
  code: "",
  merchantId: "",
  apiKey: "",
  isActive: false,
  isTest: true,
};

export default function PaymentGatewayManager() {
  const [gateways, setGateways] = useState<Gateway[]>([]);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/payment-gateways");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "خطا در دریافت اطلاعات");
      setGateways(data.gateways || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در دریافت اطلاعات");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function reset() {
    setEditing("");
    setForm(empty);
  }

  function edit(g: Gateway) {
    setEditing(g.id);
    setForm({
      name: g.name,
      code: g.code,
      merchantId: g.merchantId || "",
      apiKey: "",
      isActive: g.isActive,
      isTest: g.isTest,
    });
    setMessage("");
    setError("");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const res = await fetch("/api/admin/payment-gateways", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editing ? { id: editing } : {}),
          ...form,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "ذخیره انجام نشد");
      setMessage(editing ? "درگاه اصلاح شد" : "درگاه جدید اضافه شد");
      reset();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در ذخیره");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    if (!confirm("آیا از حذف این درگاه مطمئن هستید؟")) return;
    setError("");
    try {
      const res = await fetch("/api/admin/payment-gateways", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "حذف انجام نشد");
      setMessage("درگاه حذف شد");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در حذف");
    }
  }

  return (
    <div className="space-y-6" dir="rtl">
      <div>
        <h1 className="text-2xl font-bold">مدیریت درگاه‌های پرداخت</h1>
        <p className="mt-2 text-sm text-gray-500">افزودن و مدیریت درگاه‌های پرداخت فروشگاه</p>
      </div>

      {(error || message) && (
        <div className={`rounded-xl p-3 text-sm ${error ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700"}`}>
          {error || message}
        </div>
      )}

      <form onSubmit={save} className="space-y-4 rounded-2xl border bg-white p-5 shadow-sm">
        <h2 className="font-bold">{editing ? "ویرایش درگاه" : "افزودن درگاه جدید"}</h2>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span>نام درگاه</span>
            <input required className="w-full rounded-xl border p-3" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="مثلاً زرین‌پال" />
          </label>

          <label className="space-y-1 text-sm">
            <span>کد درگاه (انگلیسی)</span>
            <input required className="w-full rounded-xl border p-3" value={form.code} onChange={e => setForm({ ...form, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "") })} placeholder="ZARINPAL" />
          </label>

          <label className="space-y-1 text-sm">
            <span>شناسه پذیرنده (Merchant ID)</span>
            <input className="w-full rounded-xl border p-3" value={form.merchantId} onChange={e => setForm({ ...form, merchantId: e.target.value })} />
          </label>

          <label className="space-y-1 text-sm">
            <span>کلید API</span>
            <input type="password" autoComplete="new-password" className="w-full rounded-xl border p-3" value={form.apiKey} onChange={e => setForm({ ...form, apiKey: e.target.value })} placeholder={editing ? "برای حفظ کلید خالی بگذارید" : "کلید API"} />
          </label>
        </div>

        <div className="flex flex-wrap gap-6 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={form.isTest} onChange={e => setForm({ ...form, isTest: e.target.checked })} />
            حالت آزمایشی
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={form.isActive} onChange={e => setForm({ ...form, isActive: e.target.checked })} />
            فعال‌سازی این درگاه
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <button disabled={saving} className="rounded-xl bg-black px-5 py-3 text-white disabled:opacity-50">
            {saving ? "در حال ذخیره..." : editing ? "ذخیره تغییرات" : "افزودن درگاه"}
          </button>
          {editing && <button type="button" onClick={reset} className="rounded-xl border px-5 py-3">انصراف</button>}
        </div>
      </form>

      <div className="space-y-4 rounded-2xl border bg-white p-5 shadow-sm">
        <h2 className="font-bold">فهرست درگاه‌های پرداخت</h2>

        {loading ? (
          <p className="py-6 text-center text-gray-500">در حال بارگذاری...</p>
        ) : gateways.length === 0 ? (
          <p className="py-6 text-center text-gray-500">هنوز درگاهی ثبت نشده است.</p>
        ) : (
          <div className="space-y-3">
            {gateways.map(g => (
              <div key={g.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 font-bold">
                    {g.name}
                    <span className="rounded-lg bg-gray-100 px-2 py-1 text-xs">{g.code}</span>
                    {g.isActive ? (
                      <span className="rounded-lg bg-green-100 px-2 py-1 text-xs text-green-700">فعال</span>
                    ) : (
                      <span className="rounded-lg bg-gray-100 px-2 py-1 text-xs text-gray-600">غیرفعال</span>
                    )}
                    {g.isTest && <span className="rounded-lg bg-yellow-100 px-2 py-1 text-xs text-yellow-700">آزمایشی</span>}
                  </div>
                  <p className="mt-1 text-sm text-gray-500">
                    شناسه پذیرنده: {g.merchantId || "ثبت نشده"}
                  </p>
                </div>

                <div className="flex gap-2">
                  <button type="button" onClick={() => edit(g)} className="rounded-lg border px-4 py-2 text-sm">ویرایش</button>
                  <button type="button" onClick={() => remove(g.id)} disabled={g.isActive} className="rounded-lg border border-red-200 px-4 py-2 text-sm text-red-600 disabled:opacity-40">حذف</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
