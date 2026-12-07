"use client";

import { useEffect, useState } from "react";

type Banner = {
  id: string;
  title: string;
  imageUrl: string;
  linkUrl: string | null;
  altText: string | null;
  position: string;
  sortOrder: number;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
};

const emptyForm = {
  title: "",
  imageUrl: "",
  linkUrl: "",
  altText: "",
  position: "HOME",
  sortOrder: 0,
  isActive: true,
  startsAt: "",
  endsAt: ""
};

export default function BannerManager() {
  const [banners, setBanners] = useState<Banner[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function loadBanners() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/banners");
      const data = await response.json();
      if (data.success) setBanners(data.banners);
      else setMessage(data.message || "دریافت بنرها ناموفق بود");
    } catch {
      setMessage("ارتباط با سرور برقرار نشد");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBanners();
  }, []);

  function editBanner(banner: Banner) {
    setEditingId(banner.id);
    setForm({
      title: banner.title,
      imageUrl: banner.imageUrl,
      linkUrl: banner.linkUrl || "",
      altText: banner.altText || "",
      position: banner.position,
      sortOrder: banner.sortOrder,
      isActive: banner.isActive,
      startsAt: banner.startsAt ? banner.startsAt.slice(0, 16) : "",
      endsAt: banner.endsAt ? banner.endsAt.slice(0, 16) : ""
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveBanner(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage("");

    try {
      const response = await fetch("/api/admin/banners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          action: editingId ? "UPDATE" : "CREATE",
          id: editingId,
          sortOrder: Number(form.sortOrder),
          startsAt: form.startsAt || null,
          endsAt: form.endsAt || null
        })
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        setMessage(data.message || "ذخیره بنر انجام نشد");
        return;
      }

      setMessage("بنر با موفقیت ذخیره شد");
      setForm(emptyForm);
      setEditingId("");
      await loadBanners();
    } catch {
      setMessage("خطا در ارتباط با سرور");
    } finally {
      setSaving(false);
    }
  }

  async function deleteBanner(id: string) {
    if (!window.confirm("این بنر حذف شود؟")) return;

    const response = await fetch("/api/admin/banners", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "DELETE", id })
    });
    const data = await response.json();

    if (data.success) {
      setMessage("بنر حذف شد");
      await loadBanners();
    } else {
      setMessage(data.message || "حذف بنر ناموفق بود");
    }
  }

  async function toggleBanner(banner: Banner) {
    const response = await fetch("/api/admin/banners", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "UPDATE",
        ...banner,
        isActive: !banner.isActive
      })
    });
    const data = await response.json();

    if (data.success) await loadBanners();
    else setMessage(data.message || "تغییر وضعیت انجام نشد");
  }

  return (
    <div className="space-y-6" dir="rtl">
      <div>
        <h1 className="text-2xl font-bold">مدیریت بنرهای فروشگاه</h1>
        <p className="mt-2 text-sm text-gray-500">
          ساخت، زمان‌بندی و مدیریت بنرهای تبلیغاتی فروشگاه
        </p>
      </div>

      {message && (
        <div className="rounded-lg bg-blue-50 p-3 text-sm text-blue-800">
          {message}
        </div>
      )}

      <form onSubmit={saveBanner} className="space-y-4 rounded-xl border bg-white p-5">
        <h2 className="text-lg font-bold">
          {editingId ? "ویرایش بنر" : "افزودن بنر جدید"}
        </h2>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-1 text-sm">
            عنوان بنر
            <input required maxLength={150} className="w-full rounded-lg border p-3"
              value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
          </label>

          <label className="space-y-1 text-sm">
            آدرس تصویر
            <input required type="url" className="w-full rounded-lg border p-3"
              placeholder="https://..."
              value={form.imageUrl} onChange={e => setForm({ ...form, imageUrl: e.target.value })} />
          </label>

          <label className="space-y-1 text-sm">
            لینک مقصد
            <input type="url" className="w-full rounded-lg border p-3"
              placeholder="https://..."
              value={form.linkUrl} onChange={e => setForm({ ...form, linkUrl: e.target.value })} />
          </label>

          <label className="space-y-1 text-sm">
            متن جایگزین تصویر
            <input className="w-full rounded-lg border p-3"
              value={form.altText} onChange={e => setForm({ ...form, altText: e.target.value })} />
          </label>

          <label className="space-y-1 text-sm">
            محل نمایش
            <select className="w-full rounded-lg border p-3"
              value={form.position} onChange={e => setForm({ ...form, position: e.target.value })}>
              <option value="HOME">صفحه اصلی</option>
              <option value="PRODUCTS">صفحه محصولات</option>
              <option value="CATEGORY">صفحات دسته‌بندی</option>
            </select>
          </label>

          <label className="space-y-1 text-sm">
            ترتیب نمایش
            <input type="number" min="0" className="w-full rounded-lg border p-3"
              value={form.sortOrder} onChange={e => setForm({ ...form, sortOrder: Number(e.target.value) })} />
          </label>

          <label className="space-y-1 text-sm">
            شروع نمایش
            <input type="datetime-local" className="w-full rounded-lg border p-3"
              value={form.startsAt} onChange={e => setForm({ ...form, startsAt: e.target.value })} />
          </label>

          <label className="space-y-1 text-sm">
            پایان نمایش
            <input type="datetime-local" className="w-full rounded-lg border p-3"
              value={form.endsAt} onChange={e => setForm({ ...form, endsAt: e.target.value })} />
          </label>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.isActive}
            onChange={e => setForm({ ...form, isActive: e.target.checked })} />
          بنر فعال باشد
        </label>

        {form.imageUrl && (
          <img src={form.imageUrl} alt={form.altText || form.title}
            className="max-h-48 rounded-lg border object-contain" />
        )}

        <div className="flex flex-wrap gap-2">
          <button disabled={saving} className="rounded-lg bg-black px-6 py-3 text-white disabled:opacity-50">
            {saving ? "در حال ذخیره..." : editingId ? "ذخیره تغییرات" : "ثبت بنر"}
          </button>
          {editingId && (
            <button type="button" onClick={() => { setEditingId(""); setForm(emptyForm); }}
              className="rounded-lg border px-5 py-3">
              انصراف از ویرایش
            </button>
          )}
        </div>
      </form>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">بنرهای ثبت‌شده ({banners.length})</h2>

        {loading ? (
          <p className="p-5 text-center">در حال بارگذاری...</p>
        ) : banners.length === 0 ? (
          <p className="rounded-lg border p-5 text-center text-gray-500">هنوز بنری ثبت نشده است.</p>
        ) : banners.map(banner => (
          <div key={banner.id} className="flex flex-col gap-4 rounded-xl border bg-white p-4 md:flex-row md:items-center">
            <img src={banner.imageUrl} alt={banner.altText || banner.title}
              className="h-24 w-full rounded-lg object-cover md:w-40" />
            <div className="min-w-0 flex-1 space-y-1">
              <strong>{banner.title}</strong>
              <p className="text-xs text-gray-500">
                محل نمایش: {banner.position} · ترتیب: {banner.sortOrder}
              </p>
              <p className={`text-xs ${banner.isActive ? "text-green-700" : "text-red-600"}`}>
                {banner.isActive ? "فعال" : "غیرفعال"}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => toggleBanner(banner)} className="rounded-lg border px-3 py-2 text-sm">
                {banner.isActive ? "غیرفعال‌سازی" : "فعال‌سازی"}
              </button>
              <button onClick={() => editBanner(banner)} className="rounded-lg border px-3 py-2 text-sm">
                ویرایش
              </button>
              <button onClick={() => deleteBanner(banner.id)} className="rounded-lg border border-red-200 px-3 py-2 text-sm text-red-600">
                حذف
              </button>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
