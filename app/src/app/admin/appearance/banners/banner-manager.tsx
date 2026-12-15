"use client";

import { useEffect, useState } from "react";
import MediaPicker from "../../media/media-picker";

type Banner = {
  id: string;
  title: string;
  imageUrl: string;
  linkUrl: string | null;
  altText: string | null;
  position: string;
  sortOrder: number;
  isActive: boolean;
};

const empty = {
  title: "",
  imageUrl: "",
  linkUrl: "",
  altText: "",
  position: "HOME",
  sortOrder: 0,
  isActive: true,
};

export default function BannerManager() {
  const [banners, setBanners] = useState<Banner[]>([]);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    const res = await fetch("/api/admin/banners");
    const data = await res.json();
    if (data.success) setBanners(data.banners);
  }

  useEffect(() => {
    load();
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/banners", {
      method: editing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editing ? { ...form, id: editing } : form),
    });
    const data = await res.json();
    setMessage(data.success ? "ذخیره شد" : data.message || "خطا در ذخیره");
    if (data.success) {
      setForm(empty);
      setEditing("");
      load();
    }
  }

  async function remove(id: string) {
    if (!confirm("این بنر حذف شود؟")) return;
    await fetch("/api/admin/banners?id=" + id, { method: "DELETE" });
    load();
  }

  function edit(banner: Banner) {
    setEditing(banner.id);
    setForm({
      title: banner.title,
      imageUrl: banner.imageUrl,
      linkUrl: banner.linkUrl || "",
      altText: banner.altText || "",
      position: banner.position,
      sortOrder: banner.sortOrder,
      isActive: banner.isActive,
    });
  }

  async function toggle(banner: Banner) {
    await fetch("/api/admin/banners", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: banner.id, isActive: !banner.isActive }),
    });
    load();
  }

  const field = "w-full min-w-0 rounded-lg border p-3 text-base sm:text-sm";

  return (
    <div dir="rtl" className="min-w-0 space-y-6 p-3 sm:p-4">
      <div>
        <h1 className="break-words text-xl font-bold sm:text-2xl">مدیریت بنرها و اسلایدرها</h1>
        <p className="mt-2 text-sm text-gray-500">
          مدیریت تصاویر تبلیغاتی و بنرهای بخش‌های مختلف سایت
        </p>
      </div>

      <form onSubmit={save} className="min-w-0 space-y-3 rounded-xl border p-3 sm:p-4">
        <h2 className="font-bold">{editing ? "ویرایش بنر" : "افزودن بنر جدید"}</h2>
        <input className={field} placeholder="عنوان بنر" required value={form.title}
          onChange={e => setForm({ ...form, title: e.target.value })} />
        <input className={field} placeholder="آدرس تصویر بنر" required value={form.imageUrl}
          onChange={e => setForm({ ...form, imageUrl: e.target.value })} />
        <MediaPicker buttonLabel="انتخاب تصویر بنر از کتابخانه" onSelect={urls => setForm(current => ({ ...current, imageUrl: urls[0] || current.imageUrl }))} />
        <input className={field} placeholder="لینک مقصد (اختیاری)" value={form.linkUrl}
          onChange={e => setForm({ ...form, linkUrl: e.target.value })} />
        <input className={field} placeholder="متن جایگزین تصویر" value={form.altText}
          onChange={e => setForm({ ...form, altText: e.target.value })} />

        <select className={field} value={form.position}
          onChange={e => setForm({ ...form, position: e.target.value })}>
          <option value="HOME">اسلایدر صفحه اصلی</option>
          <option value="HOME_TOP">بالای صفحه اصلی</option>
          <option value="HOME_MIDDLE">وسط صفحه اصلی</option>
          <option value="HOME_BOTTOM">پایین صفحه اصلی</option>
          <option value="CATEGORY">صفحات دسته‌بندی</option>
        </select>

        <input className={field} type="number" placeholder="ترتیب نمایش"
          value={form.sortOrder}
          onChange={e => setForm({ ...form, sortOrder: Number(e.target.value) })} />

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.isActive}
            onChange={e => setForm({ ...form, isActive: e.target.checked })} />
          بنر فعال باشد
        </label>

        {form.imageUrl && (
          <img src={form.imageUrl} alt="پیش‌نمایش بنر"
            className="max-h-48 w-full rounded-lg object-contain" />
        )}

        <div className="flex flex-wrap gap-2">
          <button className="rounded-lg bg-black px-5 py-3 text-white">
            {editing ? "ذخیره تغییرات" : "ثبت بنر"}
          </button>
          {editing && (
            <button type="button" className="rounded-lg border px-5 py-3"
              onClick={() => { setEditing(""); setForm(empty); }}>
              انصراف
            </button>
          )}
        </div>
        {message && <p className="text-sm">{message}</p>}
      </form>

      <div className="space-y-3">
        <h2 className="font-bold">بنرهای ثبت‌شده ({banners.length})</h2>
        {banners.map(banner => (
          <div key={banner.id} className="rounded-xl border p-3">
            <div className="flex min-w-0 flex-wrap gap-3 sm:flex-nowrap">
              <img src={banner.imageUrl} alt={banner.altText || banner.title}
                className="h-24 w-24 shrink-0 rounded-lg object-cover sm:w-28" />
              <div className="min-w-0 flex-1">
                <h3 className="break-words font-bold">{banner.title}</h3>
                <p className="break-words text-xs text-gray-500">
                  محل نمایش: {banner.position} | ترتیب: {banner.sortOrder}
                </p>
                <p className="mt-1 text-xs">
                  {banner.isActive ? "فعال" : "غیرفعال"}
                </p>
                <div className="mt-2 flex flex-wrap gap-3 text-sm">
                  <button onClick={() => edit(banner)}>ویرایش</button>
                  <button onClick={() => toggle(banner)}>
                    {banner.isActive ? "غیرفعال‌کردن" : "فعال‌کردن"}
                  </button>
                  <button className="text-red-600" onClick={() => remove(banner.id)}>
                    حذف
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
        {banners.length === 0 && <p className="text-sm text-gray-500">هنوز بنری ثبت نشده است.</p>}
      </div>
    </div>
  );
}
