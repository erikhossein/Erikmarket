"use client";

import { useState } from "react";

type Profile = { name?: string; email?: string | null; phone?: string | null; role?: string };
export default function ProfileEditor({ user, onSaved }: { user: Profile; onSaved: (user: Profile) => void }) {
  const [name, setName] = useState(user.name || "");
  const [email, setEmail] = useState(user.email || "");
  const [phone, setPhone] = useState(user.phone || "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/account/profile", {
        method: "PATCH", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || "ذخیره اطلاعات انجام نشد.");
      onSaved(data.user);
      setMessage("اطلاعات حساب با موفقیت به‌روزرسانی شد.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "ارتباط با سرور برقرار نشد.");
    } finally { setSaving(false); }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-2 text-sm font-bold">نام و نام خانوادگی
          <input required minLength={2} maxLength={100} value={name} onChange={e => setName(e.target.value)} className="min-h-12 rounded-xl border border-slate-200 px-3 font-normal outline-none focus:border-emerald-600" />
        </label>
        <label className="grid gap-2 text-sm font-bold">ایمیل
          <input type="email" maxLength={254} value={email} onChange={e => setEmail(e.target.value)} placeholder="اختیاری" dir="ltr" className="min-h-12 rounded-xl border border-slate-200 px-3 font-normal outline-none focus:border-emerald-600" />
        </label>
        <label className="grid gap-2 text-sm font-bold">شماره موبایل
          <input type="tel" inputMode="numeric" pattern="09[0-9]{9}" maxLength={11} value={phone} onChange={e => setPhone(e.target.value.replace(/[^0-9]/g, ""))} placeholder="09xxxxxxxxx" dir="ltr" className="min-h-12 rounded-xl border border-slate-200 px-3 font-normal outline-none focus:border-emerald-600" />
        </label>
        <div className="grid gap-2 text-sm font-bold">نوع حساب
          <div className="flex min-h-12 items-center rounded-xl bg-slate-50 px-3 font-normal">{user.role === "ADMIN" || user.role === "SUPER_ADMIN" ? "مدیر" : user.role === "SELLER" ? "فروشنده" : "مشتری"}</div>
        </div>
      </div>
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {message && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{message}</p>}
      <button type="submit" disabled={saving} className="min-h-12 rounded-xl bg-emerald-800 px-6 py-3 text-sm font-bold text-white disabled:opacity-60">{saving ? "در حال ذخیره..." : "ذخیره تغییرات"}</button>
      <p className="text-xs leading-6 text-slate-500">ایمیل و شماره موبایل باید یکتا باشند. برای تغییر شماره یا ایمیل، در این نسخه تأیید جداگانه ارسال نمی‌شود.</p>
    </form>
  );
}
