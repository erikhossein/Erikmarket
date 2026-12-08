"use client";

import { useEffect, useState } from "react";

type Method = {
  id: string;
  name: string;
  code: string;
  price: string | number;
  estimatedDays: number;
  isActive: boolean;
  sortOrder: number;
};

const empty = {
  name: "",
  code: "",
  price: "0",
  estimatedDays: "3",
  sortOrder: "0",
  isActive: true,
};

export default function ShippingManager() {
  const [methods, setMethods] = useState<Method[]>([]);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/shipping-methods");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "خطا در دریافت اطلاعات");
      setMethods(data.methods || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در دریافت اطلاعات");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function edit(method: Method) {
    setEditing(method.id);
    setForm({
      name: method.name,
      code: method.code,
      price: String(method.price),
      estimatedDays: String(method.estimatedDays),
      sortOrder: String(method.sortOrder ?? 0),
      isActive: method.isActive,
    });
    setMessage("");
    setError("");
  }

  function reset() {
    setEditing("");
    setForm(empty);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const res = await fetch("/api/admin/shipping-methods", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editing ? { id: editing } : {}),
          ...form,
          price: Number(form.price),
          estimatedDays: Number(form.estimatedDays),
          sortOrder: Number(form.sortOrder),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "ذخیره انجام نشد");
      setMessage(editing ? "روش ارسال ویرایش شد" : "روش ارسال اضافه شد");
      reset();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در ذخیره");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    if (!confirm("از حذف این روش ارسال مطمئنی؟")) return;
    setError("");
    try {
      const res = await fetch("/api/admin/shipping-methods", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "حذف انجام نشد");
      setMessage("روش ارسال حذف شد");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در حذف");
    }
  }

  return (
    <div className="space-y-6" dir="rtl">
      <div>
        <h1 className="text-2xl font-bold">مدیریت روش‌های ارسال</h1>
        <p className="mt-2 text-sm text-gray-500">تعریف هزینه، زمان تحویل و وضعیت روش‌های ارسال سفارش‌ها</p>
      </div>

      {(error || message) && (
        <div
          role={error ? "alert" : "status"}
          aria-live={error ? "assertive" : "polite"}
          className={`rounded-xl p-3 text-sm ${error ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700"}`}
        >
          {error || message}
        </div>
      )}

      <form onSubmit={save} aria-busy={saving} className="space-y-4 rounded-2xl border bg-white p-4 sm:p-5 shadow-sm">
        <h2 className="font-bold">{editing ? "ویرایش روش ارسال" : "افزودن روش ارسال جدید"}</h2>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-2 text-sm">
            <span>نام روش ارسال</span>
            <input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="w-full rounded-lg border p-3" placeholder="مثلاً پست پیشتاز" />
          </label>

          <label className="space-y-2 text-sm">
            <span>کد یکتا (انگلیسی)</span>
            <input required pattern="[A-Za-z0-9_-]+" value={form.code} onChange={e => setForm({ ...form, code: e.target.value.toUpperCase() })} className="w-full rounded-lg border p-3" placeholder="POST_PISHTAZ" />
          </label>

          <label className="space-y-2 text-sm">
            <span>هزینه ارسال (تومان)</span>
            <input required type="number" min="0" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} className="w-full rounded-lg border p-3" />
          </label>

          <label className="space-y-2 text-sm">
            <span>زمان تقریبی تحویل (روز)</span>
            <input required type="number" min="0" value={form.estimatedDays} onChange={e => setForm({ ...form, estimatedDays: e.target.value })} className="w-full rounded-lg border p-3" />
          </label>

          <label className="space-y-2 text-sm">
            <span>ترتیب نمایش</span>
            <input type="number" value={form.sortOrder} onChange={e => setForm({ ...form, sortOrder: e.target.value })} className="w-full rounded-lg border p-3" />
          </label>

          <label className="flex min-h-11 items-center gap-2 text-sm md:pt-6">
            <input type="checkbox" checked={form.isActive} onChange={e => setForm({ ...form, isActive: e.target.checked })} />
            فعال باشد
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={saving} className="min-h-11 rounded-lg bg-gray-900 px-6 py-3 text-white disabled:cursor-not-allowed disabled:opacity-50">
            {saving ? "در حال ذخیره..." : editing ? "ذخیره تغییرات" : "افزودن روش ارسال"}
          </button>
          {editing && <button type="button" onClick={reset} className="rounded-lg border px-5 py-3">انصراف</button>}
        </div>
      </form>

      <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
        <div className="border-b p-5 font-bold">روش‌های ارسال ثبت‌شده</div>
        {loading ? (
          <p role="status" aria-live="polite" className="p-6 text-center text-gray-500">در حال بارگذاری...</p>
        ) : methods.length === 0 ? (
          <p className="p-6 text-center text-gray-500">هنوز روش ارسالی ثبت نشده است.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <caption className="sr-only">فهرست روش‌های ارسال و عملیات مدیریتی</caption>
              <thead className="bg-gray-50">
                <tr>
                  <th scope="col" className="p-4">نام روش</th>
                  <th scope="col" className="p-4">کد</th>
                  <th scope="col" className="p-4">هزینه (تومان)</th>
                  <th scope="col" className="p-4">زمان تحویل</th>
                  <th scope="col" className="p-4">وضعیت</th>
                  <th scope="col" className="p-4">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {methods.map(method => (
                  <tr key={method.id} className="border-t">
                    <td className="p-4 font-medium">{method.name}</td>
                    <td className="p-4">{method.code}</td>
                    <td className="p-4">{Number(method.price).toLocaleString("fa-IR")}</td>
                    <td className="p-4">{method.estimatedDays} روز</td>
                    <td className="p-4">
                      <span className={`rounded-full px-3 py-1 text-xs ${method.isActive ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-600"}`}>
                        {method.isActive ? "فعال" : "غیرفعال"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap p-4">
                      <button type="button" onClick={() => edit(method)} aria-label={`ویرایش روش ارسال ${method.name}`} className="ml-3 min-h-10 px-2 text-blue-600">ویرایش</button>
                      <button type="button" onClick={() => remove(method.id)} aria-label={`حذف روش ارسال ${method.name}`} className="min-h-10 px-2 text-red-600">حذف</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
