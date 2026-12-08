"use client";

import { useEffect, useState } from "react";

type Coupon = {
  id: string;
  code: string;
  type: "PERCENTAGE" | "FIXED";
  value: number | string;
  usageLimit: number | null;
  usedCount: number;
  startsAt: string | null;
  expiresAt: string | null;
  isActive: boolean;
  _count?: { orders: number };
};

const emptyForm = {
  code: "",
  type: "PERCENTAGE" as "PERCENTAGE" | "FIXED",
  value: "",
  usageLimit: "",
  startsAt: "",
  expiresAt: "",
  isActive: true
};

export default function CouponManager() {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [busyCouponId, setBusyCouponId] = useState("");

  async function loadCoupons() {
    try {
      const response = await fetch("/api/admin/coupons");
      const data = await response.json();
      if (!response.ok || !data.success) {
        setMessage(data.message || "دریافت کوپن‌ها ناموفق بود");
        return;
      }
      setCoupons(data.coupons || []);
    } catch {
      setMessage("دریافت کوپن‌ها ناموفق بود");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCoupons();
  }, []);

  function updateField(name: string, value: string | boolean) {
    setForm(current => ({ ...current, [name]: value }));
  }

  function editCoupon(coupon: Coupon) {
    setEditingId(coupon.id);
    setForm({
      code: coupon.code,
      type: coupon.type,
      value: String(coupon.value),
      usageLimit: coupon.usageLimit === null ? "" : String(coupon.usageLimit),
      startsAt: coupon.startsAt ? coupon.startsAt.slice(0, 16) : "",
      expiresAt: coupon.expiresAt ? coupon.expiresAt.slice(0, 16) : "",
      isActive: coupon.isActive
    });
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetForm() {
    setEditingId("");
    setForm(emptyForm);
  }

  async function saveCoupon(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");

    const payload = {
      ...form,
      value: Number(form.value),
      usageLimit: form.usageLimit ? Number(form.usageLimit) : null,
      startsAt: form.startsAt || null,
      expiresAt: form.expiresAt || null
    };

    try {
      const response = await fetch("/api/admin/coupons", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingId ? { ...payload, id: editingId } : payload)
      });
      const data = await response.json();

      if (!response.ok || !data.success) {
        setMessage(data.message || "ذخیره کوپن ناموفق بود");
      } else {
        setMessage(editingId ? "کوپن ویرایش شد" : "کوپن ساخته شد");
        resetForm();
        await loadCoupons();
      }
    } catch {
      setMessage("ارتباط با سرور برقرار نشد");
    } finally {
      setSaving(false);
    }
  }

  async function toggleCoupon(coupon: Coupon) {
    if (busyCouponId) return;
    setBusyCouponId(coupon.id);
    setMessage("");
    try {
      const response = await fetch("/api/admin/coupons", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: coupon.id, isActive: !coupon.isActive })
      });
      const data = await response.json();
      if (response.ok && data.success) {
        setMessage(coupon.isActive ? "کوپن غیرفعال شد" : "کوپن فعال شد");
        await loadCoupons();
      } else {
        setMessage(data.message || "تغییر وضعیت ناموفق بود");
      }
    } catch {
      setMessage("ارتباط با سرور برقرار نشد؛ وضعیت کوپن تغییر نکرد");
    } finally {
      setBusyCouponId("");
    }
  }

  async function deleteCoupon(coupon: Coupon) {
    if (busyCouponId || !window.confirm("کوپن " + coupon.code + " حذف شود؟")) return;

    setBusyCouponId(coupon.id);
    setMessage("");
    try {
      const response = await fetch("/api/admin/coupons", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: coupon.id })
      });
      const data = await response.json();

      if (response.ok && data.success) {
        setMessage("کوپن حذف شد");
        if (editingId === coupon.id) resetForm();
        await loadCoupons();
      } else {
        setMessage(data.message || "حذف کوپن ناموفق بود");
      }
    } catch {
      setMessage("ارتباط با سرور برقرار نشد؛ کوپن حذف نشد");
    } finally {
      setBusyCouponId("");
    }
  }

  return (
    <div className="space-y-6 p-4" dir="rtl">
      <div>
        <h1 className="text-2xl font-bold">مدیریت کدهای تخفیف</h1>
        <p className="mt-2 text-sm text-gray-500">
          ساخت، ویرایش و مدیریت کوپن‌های تخفیف فروشگاه
        </p>
      </div>

      <form onSubmit={saveCoupon} aria-busy={saving} className="space-y-4 rounded-xl border bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold">
          {editingId ? "ویرایش کوپن" : "ساخت کوپن جدید"}
        </h2>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-1">
            <span className="block text-sm">کد تخفیف</span>
            <input required minLength={3} maxLength={40}
              value={form.code}
              onChange={e => updateField("code", e.target.value.toUpperCase())}
              className="w-full rounded-lg border p-3" placeholder="ERIK20" />
          </label>

          <label className="space-y-1">
            <span className="block text-sm">نوع تخفیف</span>
            <select value={form.type}
              onChange={e => updateField("type", e.target.value)}
              className="w-full rounded-lg border p-3">
              <option value="PERCENTAGE">درصدی</option>
              <option value="FIXED">مبلغ ثابت</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="block text-sm">مقدار تخفیف</span>
            <input required type="number" min="0.01"
              max={form.type === "PERCENTAGE" ? 100 : undefined}
              step="any" value={form.value}
              onChange={e => updateField("value", e.target.value)}
              className="w-full rounded-lg border p-3" />
          </label>

          <label className="space-y-1">
            <span className="block text-sm">سقف استفاده (خالی = نامحدود)</span>
            <input type="number" min="1" step="1"
              value={form.usageLimit}
              onChange={e => updateField("usageLimit", e.target.value)}
              className="w-full rounded-lg border p-3" />
          </label>

          <label className="space-y-1">
            <span className="block text-sm">شروع اعتبار</span>
            <input type="datetime-local" value={form.startsAt}
              onChange={e => updateField("startsAt", e.target.value)}
              className="w-full rounded-lg border p-3" />
          </label>

          <label className="space-y-1">
            <span className="block text-sm">پایان اعتبار</span>
            <input type="datetime-local" value={form.expiresAt}
              onChange={e => updateField("expiresAt", e.target.value)}
              className="w-full rounded-lg border p-3" />
          </label>
        </div>

        <label className="flex items-center gap-2">
          <input type="checkbox" checked={form.isActive}
            onChange={e => updateField("isActive", e.target.checked)} />
          <span className="text-sm">کوپن فعال باشد</span>
        </label>

        <div className="flex flex-wrap gap-2">
          <button disabled={saving} type="submit"
            className="rounded-lg bg-blue-600 px-5 py-3 text-white disabled:opacity-50">
            {saving ? "در حال ذخیره..." : editingId ? "ذخیره تغییرات" : "ساخت کوپن"}
          </button>
          {editingId && (
            <button type="button" onClick={resetForm}
              className="rounded-lg border px-5 py-3">انصراف</button>
          )}
        </div>
      </form>

      {message && (
        <div role="status" aria-live="polite" className="rounded-lg border bg-gray-50 p-3 text-sm">{message}</div>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-bold">فهرست کوپن‌ها ({coupons.length})</h2>

        {loading ? <p role="status" aria-live="polite">در حال بارگذاری...</p> :
          coupons.length === 0 ? <p className="text-gray-500">هنوز کوپنی ساخته نشده است.</p> :
          coupons.map(coupon => (
            <div key={coupon.id} className="space-y-3 rounded-xl border bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-lg">{coupon.code}</strong>
                <span className={`rounded-full px-3 py-1 text-xs ${coupon.isActive ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-600"}`}>
                  {coupon.isActive ? "فعال" : "غیرفعال"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-sm text-gray-600 md:grid-cols-4">
                <span>تخفیف: {coupon.value}{coupon.type === "PERCENTAGE" ? "٪" : " تومان"}</span>
                <span>استفاده: {coupon.usedCount}</span>
                <span>سقف: {coupon.usageLimit ?? "نامحدود"}</span>
                <span>سفارش مرتبط: {coupon._count?.orders ?? 0}</span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={!!busyCouponId} onClick={() => editCoupon(coupon)}
                  className="rounded-lg border px-3 py-2 text-sm">ویرایش</button>
                <button type="button" disabled={!!busyCouponId} onClick={() => toggleCoupon(coupon)}
                  className="rounded-lg border px-3 py-2 text-sm">
                  {coupon.isActive ? "غیرفعال‌کردن" : "فعال‌کردن"}
                </button>
                <button type="button" disabled={!!busyCouponId} onClick={() => deleteCoupon(coupon)}
                  className="rounded-lg border border-red-200 px-3 py-2 text-sm text-red-600">
                  حذف
                </button>
              </div>
            </div>
          ))
        }
      </section>
    </div>
  );
}
