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
  headerConfig: { announcementText?: string; showAnnouncement?: boolean };
  homeConfig: { heroEyebrow?: string; heroTitle?: string; heroDescription?: string; showHero?: boolean };
  footerConfig: { tagline?: string; copyright?: string; showFooter?: boolean };
};

const defaults: Settings = {
  siteName: "Erikmarket", logoUrl: "", faviconUrl: "",
  primaryColor: "#111827", secondaryColor: "#ffffff", accentColor: "#e11d48",
  fontFamily: "Vazirmatn",
  headerConfig: { announcementText: "به Erikmarket خوش آمدید", showAnnouncement: true },
  homeConfig: { heroEyebrow: "STYLE · BEAUTY · YOU", heroTitle: "استایل تو، انتخاب تو.", heroDescription: "دنیای پوشاک، کفش و محصولات آرایشی و بهداشتی در یک تجربه خرید متفاوت.", showHero: true },
  footerConfig: { tagline: "دنیای انتخاب و استایل متفاوت شما", copyright: "تمام حقوق محفوظ است", showFooter: true },
};

const presets = [
  { name: "کلاسیک", primary: "#111827", secondary: "#ffffff", accent: "#e11d48" },
  { name: "زمردی", primary: "#064e3b", secondary: "#ffffff", accent: "#10b981" },
  { name: "آبی", primary: "#172554", secondary: "#ffffff", accent: "#2563eb" },
  { name: "بنفش", primary: "#3b0764", secondary: "#ffffff", accent: "#9333ea" },
  { name: "گرم", primary: "#431407", secondary: "#fff7ed", accent: "#ea580c" },
];

export default function AppearanceManager() {
  const [settings, setSettings] = useState<Settings>(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    fetch("/api/admin/appearance")
      .then(async response => {
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.message || "دریافت تنظیمات ناموفق بود");
        if (data.settings) setSettings(old => ({
          ...old, ...data.settings,
          headerConfig: { ...defaults.headerConfig, ...(data.settings.headerConfig || {}) },
          homeConfig: { ...defaults.homeConfig, ...(data.settings.homeConfig || {}) },
          footerConfig: { ...defaults.footerConfig, ...(data.settings.footerConfig || {}) },
        }));
      })
      .catch(error => setMessage(error instanceof Error ? error.message : "دریافت تنظیمات ناموفق بود"))
      .finally(() => setLoading(false));
  }, []);

  function update<K extends keyof Settings>(key: K, value: Settings[K]) {
    setSettings(old => ({ ...old, [key]: value }));
  }
  function updateConfig<K extends "headerConfig" | "homeConfig" | "footerConfig">(key: K, field: keyof Settings[K], value: string | boolean) {
    setSettings(old => ({ ...old, [key]: { ...old[key], [field]: value } }));
  }

  async function save() {
    setSaving(true); setMessage("");
    try {
      const response = await fetch("/api/admin/appearance", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "ذخیره تنظیمات ناموفق بود");
      setMessage("تنظیمات ظاهر، سربرگ، صفحه اصلی و پاورقی ذخیره شد.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "ذخیره تنظیمات ناموفق بود");
    } finally { setSaving(false); }
  }

  const fieldClass = "w-full rounded-xl border border-gray-300 p-3 text-sm";
  if (loading) return <div className="p-6">در حال دریافت تنظیمات...</div>;

  return <div dir="rtl" className="space-y-6">
    <header>
      <h1 className="text-2xl font-black">طراحی و هویت بصری فروشگاه</h1>
      <p className="mt-2 text-sm text-gray-500">تنظیمات زیر مستقیماً در بخش عمومی فروشگاه نمایش داده می‌شوند.</p>
    </header>

    <section className="rounded-2xl border bg-white p-5 space-y-4">
      <h2 className="font-bold">هویت بصری</h2>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="space-y-2 text-sm">نام فروشگاه<input className={fieldClass} value={settings.siteName} onChange={e=>update("siteName",e.target.value)}/></label>
        <label className="space-y-2 text-sm">آدرس لوگو<input dir="ltr" className={fieldClass} value={settings.logoUrl} onChange={e=>update("logoUrl",e.target.value)} placeholder="https://..."/></label>
        <label className="space-y-2 text-sm">آدرس فاوآیکون<input dir="ltr" className={fieldClass} value={settings.faviconUrl} onChange={e=>update("faviconUrl",e.target.value)} placeholder="https://..."/></label>
        <label className="space-y-2 text-sm">فونت فروشگاه<select className={fieldClass} value={settings.fontFamily} onChange={e=>update("fontFamily",e.target.value)}><option value="Vazirmatn">وزیرمتن</option><option value="Tahoma">Tahoma</option><option value="Arial">Arial</option><option value="sans-serif">فونت پیش‌فرض سیستم</option></select></label>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {([{key:"primaryColor",label:"رنگ اصلی"},{key:"secondaryColor",label:"رنگ مکمل"},{key:"accentColor",label:"رنگ تأکیدی"}] as const).map(item=><label key={item.key} className="flex items-center justify-between gap-3 rounded-xl border p-3 text-sm">{item.label}<input type="color" value={settings[item.key]} onChange={e=>update(item.key,e.target.value)} className="h-10 w-14 cursor-pointer"/></label>)}
      </div>
      <div><p className="mb-2 text-sm font-medium">قالب‌های رنگ آماده</p><div className="flex flex-wrap gap-2">{presets.map(preset=><button type="button" key={preset.name} onClick={()=>setSettings(old=>({...old,primaryColor:preset.primary,secondaryColor:preset.secondary,accentColor:preset.accent}))} className="flex items-center gap-2 rounded-xl border px-3 py-2 text-sm"><span className="h-5 w-5 rounded-full" style={{background:preset.accent}}/>{preset.name}</button>)}</div></div>
      <div className="rounded-xl p-5 text-center font-bold" style={{background:settings.primaryColor,color:settings.secondaryColor}}>
        {settings.logoUrl ? <img src={settings.logoUrl} alt={settings.siteName} className="mx-auto mb-3 max-h-14 max-w-48 object-contain"/> : null}
        {settings.siteName}
        <div className="mt-3"><span className="inline-block rounded-lg px-5 py-2 text-white" style={{background:settings.accentColor}}>نمونه دکمه</span></div>
      </div>
    </section>

    <section className="rounded-2xl border bg-white p-5 space-y-4">
      <h2 className="font-bold">سربرگ و نوار اطلاع‌رسانی</h2>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.headerConfig.showAnnouncement !== false} onChange={e=>updateConfig("headerConfig","showAnnouncement",e.target.checked)}/> نمایش نوار اطلاع‌رسانی</label>
      <label className="block space-y-2 text-sm">متن نوار اطلاع‌رسانی<textarea className={fieldClass} rows={2} value={settings.headerConfig.announcementText || ""} onChange={e=>updateConfig("headerConfig","announcementText",e.target.value)}/></label>
    </section>

    <section className="rounded-2xl border bg-white p-5 space-y-4">
      <h2 className="font-bold">محتوای بخش اصلی صفحه اول</h2>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.homeConfig.showHero !== false} onChange={e=>updateConfig("homeConfig","showHero",e.target.checked)}/> نمایش بنر معرفی اصلی</label>
      <label className="block space-y-2 text-sm">متن کوچک بالای عنوان<input className={fieldClass} value={settings.homeConfig.heroEyebrow || ""} onChange={e=>updateConfig("homeConfig","heroEyebrow",e.target.value)}/></label>
      <label className="block space-y-2 text-sm">عنوان اصلی<input className={fieldClass} value={settings.homeConfig.heroTitle || ""} onChange={e=>updateConfig("homeConfig","heroTitle",e.target.value)}/></label>
      <label className="block space-y-2 text-sm">توضیحات<textarea className={fieldClass} rows={3} value={settings.homeConfig.heroDescription || ""} onChange={e=>updateConfig("homeConfig","heroDescription",e.target.value)}/></label>
    </section>

    <section className="rounded-2xl border bg-white p-5 space-y-4">
      <h2 className="font-bold">پاورقی سایت</h2>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.footerConfig.showFooter !== false} onChange={e=>updateConfig("footerConfig","showFooter",e.target.checked)}/> نمایش پاورقی</label>
      <label className="block space-y-2 text-sm">متن معرفی فروشگاه<input className={fieldClass} value={settings.footerConfig.tagline || ""} onChange={e=>updateConfig("footerConfig","tagline",e.target.value)}/></label>
      <label className="block space-y-2 text-sm">متن حقوق نشر<input className={fieldClass} value={settings.footerConfig.copyright || ""} onChange={e=>updateConfig("footerConfig","copyright",e.target.value)}/></label>
    </section>

    <div className="flex flex-wrap items-center gap-4">
      <button onClick={save} disabled={saving} className="rounded-xl bg-gray-900 px-6 py-3 font-bold text-white disabled:opacity-50">{saving?"در حال ذخیره...":"ذخیره همه تنظیمات"}</button>
      {message&&<p role="status" className="text-sm">{message}</p>}
    </div>
  </div>;
}
