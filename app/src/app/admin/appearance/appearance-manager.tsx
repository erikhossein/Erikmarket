"use client";

import { useEffect, useState } from "react";

type Settings = {
  siteName: string;
  logoUrl: string;
  faviconUrl: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  fontFamily: string;
};

const defaults: Settings = {
  siteName: "Erikmarket",
  logoUrl: "",
  faviconUrl: "",
  primaryColor: "#111827",
  secondaryColor: "#ffffff",
  accentColor: "#e11d48",
  fontFamily: "Vazirmatn",
};

export default function AppearanceManager() {
  const [settings, setSettings] = useState<Settings>(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    fetch("/api/admin/appearance")
      .then((r) => r.json())
      .then((data) => {
        if (data.settings) {
          setSettings({ ...defaults, ...data.settings });
        }
      })
      .catch(() => setMessage("دریافت تنظیمات ناموفق بود"))
      .finally(() => setLoading(false));
  }, []);

  function update(key: keyof Settings, value: string) {
    setSettings((old) => ({ ...old, [key]: value }));
  }

  async function save() {
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/appearance", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const result = await response.json();
      setMessage(
        result.success ? "تنظیمات با موفقیت ذخیره شد" :
        result.message || "ذخیره تنظیمات ناموفق بود"
      );
    } catch {
      setMessage("ارتباط با سرور برقرار نشد");
    } finally {
      setSaving(false);
    }
  }

  const fields: { key: keyof Settings; label: string; type?: string }[] = [
    { key: "siteName", label: "نام فروشگاه" },
    { key: "logoUrl", label: "آدرس لوگو" },
    { key: "faviconUrl", label: "آدرس فاوآیکون" },
    { key: "primaryColor", label: "رنگ اصلی", type: "color" },
    { key: "secondaryColor", label: "رنگ مکمل", type: "color" },
    { key: "accentColor", label: "رنگ تأکیدی", type: "color" },
  ];

  if (loading) {
    return <div className="p-6">در حال دریافت تنظیمات...</div>;
  }

  return (
    <div className="space-y-6" dir="rtl">
      <div>
        <h1 className="text-2xl font-bold">هویت بصری فروشگاه</h1>
        <p className="mt-2 text-sm text-gray-500">
          نام، لوگو، رنگ‌ها و فونت اصلی Erikmarket را مدیریت کنید.
        </p>
      </div>

      <div className="grid gap-5 rounded-2xl border bg-white p-5 md:grid-cols-2">
        {fields.map((field) => (
          <label key={field.key} className="block space-y-2">
            <span className="text-sm font-medium">{field.label}</span>
            <input
              type={field.type || "text"}
              value={settings[field.key]}
              onChange={(e) => update(field.key, e.target.value)}
              className="w-full rounded-xl border border-gray-300 p-3 text-sm"
              dir={field.type === "color" ? "ltr" : "auto"}
            />
          </label>
        ))}
      </div>

      <div className="rounded-2xl border bg-white p-5">
        <h2 className="mb-4 font-bold">پیش‌نمایش رنگ‌ها</h2>
        <div
          className="rounded-xl p-6 text-center font-bold"
          style={{
            backgroundColor: settings.primaryColor,
            color: settings.secondaryColor,
          }}
        >
          {settings.logoUrl ? <img src={settings.logoUrl} alt={settings.siteName || "Erikmarket"} className="mx-auto mb-3 max-h-14 max-w-48 object-contain" /> : null}\n          {settings.siteName || "Erikmarket"}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <span
              className="inline-block rounded-lg px-5 py-2"
              style={{
                backgroundColor: settings.accentColor,
                color: "#ffffff",
              }}
            >
              نمونه دکمه فروشگاه
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <button
          onClick={save}
          disabled={saving}
          className="rounded-xl bg-gray-900 px-6 py-3 font-medium text-white disabled:opacity-50"
        >
          {saving ? "در حال ذخیره..." : "ذخیره تنظیمات"}
        </button>
        {message && <span className="text-sm">{message}</span>}
      </div>
    </div>
  );
}
