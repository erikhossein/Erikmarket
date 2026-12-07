"use client";

import { useEffect, useState } from "react";

type Staff = {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  status: string;
  createdAt: string;
};

export default function StaffManager() {
  const [staff, setStaff] = useState<Staff[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");

  async function load() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/staff", {
        credentials: "include",
        cache: "no-store"
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error("دریافت اطلاعات ناموفق بود");
      setStaff(data.staff);
    } catch (error: any) {
      setMessage(error.message || "خطا در دریافت اطلاعات");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function changeStatus(person: Staff) {
    const action = person.status === "SUSPENDED" ? "ACTIVATE" : "SUSPEND";
    if (!confirm(action === "SUSPEND" ? "کارمند مسدود شود؟" : "کارمند فعال شود؟")) return;

    setBusy(person.id);
    try {
      const response = await fetch("/api/admin/staff", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ staffId: person.id, action })
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "عملیات ناموفق بود");
      setMessage(data.message);
      await load();
    } catch (error: any) {
      setMessage(error.message || "خطا در عملیات");
    } finally {
      setBusy("");
    }
  }

  const filtered = staff.filter(person =>
    [person.name, person.email, person.phone]
      .join(" ").toLowerCase().includes(search.toLowerCase())
  );

  const card = "rounded-2xl border border-gray-200 bg-white p-4 shadow-sm";

  return (
    <main dir="rtl" className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black">مدیریت کارکنان</h1>
            <p className="mt-1 text-sm text-gray-500">مدیریت حساب و وضعیت کارکنان Erikmarket</p>
          </div>
          <button onClick={load} className="rounded-xl bg-gray-900 px-4 py-2 text-sm font-bold text-white">
            بروزرسانی
          </button>
        </header>

        {message && <div className={card}>{message}</div>}

        <section className={card}>
          <p className="text-sm text-gray-500">تعداد کل کارکنان</p>
          <p className="mt-2 text-3xl font-black">{staff.length}</p>
        </section>

        <input
          value={search}
          onChange={event => setSearch(event.target.value)}
          placeholder="جست‌وجوی نام، ایمیل یا موبایل..."
          className="w-full rounded-xl border border-gray-300 bg-white p-3 text-sm"
        />

        {loading ? (
          <div className={card}>در حال دریافت اطلاعات...</div>
        ) : filtered.length === 0 ? (
          <div className={card + " text-center text-gray-500"}>
            کارمندی پیدا نشد.
          </div>
        ) : filtered.map(person => (
          <article key={person.id} className={card}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-black">{person.name || "بدون نام"}</h2>
                <p className="mt-1 text-sm text-gray-500">{person.email}</p>
                <p className="mt-1 text-sm text-gray-500">{person.phone || "بدون موبایل"}</p>
              </div>
              <span className="rounded-full bg-gray-100 px-3 py-2 text-sm font-bold">
                {person.status === "ACTIVE" ? "فعال" :
                 person.status === "SUSPENDED" ? "مسدود" : person.status}
              </span>
            </div>

            <p className="mt-3 text-xs text-gray-400">
              تاریخ عضویت: {new Date(person.createdAt).toLocaleDateString("fa-IR")}
            </p>

            <button
              disabled={!!busy}
              onClick={() => changeStatus(person)}
              className={
                "mt-4 rounded-xl px-4 py-2 text-sm font-bold text-white disabled:opacity-50 " +
                (person.status === "SUSPENDED" ? "bg-emerald-700" : "bg-red-600")
              }
            >
              {busy === person.id ? "در حال انجام..." :
               person.status === "SUSPENDED" ? "فعال‌سازی کارمند" : "مسدود کردن کارمند"}
            </button>
          </article>
        ))}
      </div>
    </main>
  );
}
