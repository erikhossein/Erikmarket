import { Suspense } from "react";
import { connection } from "next/server";
import { requireSuperAdmin } from "@/lib/super-admin";
import { AdminShell, adminSections } from "./_components/admin-ui";

async function DashboardContent() {
  await connection();
  const admin = await requireSuperAdmin();

  const cards = [
    ["مدیریت محصولات", "بررسی، تأیید، رد و مدیریت کاتالوگ", "/admin/products", "📦"],
    ["مدیریت فروشندگان", "درخواست‌ها، فروشگاه‌ها و کمیسیون", "/admin/sellers", "🏪"],
    ["مدیریت سفارش‌ها", "پیگیری سفارش‌ها و وضعیت ارسال", "/admin/orders", "🛍️"],
    ["مالی و تسویه", "تراکنش‌ها، درآمد و تسویه فروشندگان", "/admin/finance", "💳"],
    ["طراحی و صفحه‌ساز", "مدیریت ظاهر و صفحات بدون کدنویسی", "/admin/appearance", "🎨"],
    ["کارکنان و دسترسی‌ها", "نقش‌ها و مجوزهای مدیریتی", "/admin/staff", "🛡️"],
  ];

  return (
    <AdminShell adminName={admin.name || admin.email || "سوپر ادمین"}>
      <div className="space-y-7">
        <section>
          <div className="text-sm font-bold text-emerald-700">خوش آمدید</div>
          <h1 className="mt-2 text-3xl font-black">داشبورد مرکزی Erikmarket</h1>
          <p className="mt-2 text-sm text-slate-600">مرکز کنترل و مدیریت تمام بخش‌های فروشگاه</p>
        </section>

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["۲۰", "ماژول مدیریتی"],
            ["۳", "دسته اصلی فروشگاه"],
            ["۱", "مرکز مدیریت"],
            ["۲۴/۷", "دسترسی مدیریتی"],
          ].map(([value, label]) => (
            <div key={label} className="rounded-2xl border bg-white p-5 shadow-sm">
              <div className="text-3xl font-black text-emerald-700">{value}</div>
              <div className="mt-2 text-sm text-slate-500">{label}</div>
            </div>
          ))}
        </section>

        <section>
          <h2 className="mb-4 text-xl font-black">دسترسی سریع</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {cards.map(([title, description, href, icon]) => (
              <a key={href} href={href} className="rounded-2xl border bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:border-emerald-400">
                <div className="text-3xl">{icon}</div>
                <div className="mt-4 font-black">{title}</div>
                <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>
                <div className="mt-4 text-sm font-bold text-emerald-700">ورود به بخش ←</div>
              </a>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border bg-white p-5">
          <h2 className="font-black">تمام ماژول‌های مدیریتی</h2>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {adminSections.map((item) => (
              <a key={item.href} href={item.href} className="rounded-xl bg-slate-50 p-3 text-sm font-semibold hover:bg-emerald-50">
                <span className="ml-2">{item.icon}</span>{item.title}
              </a>
            ))}
          </div>
        </section>
      </div>
    </AdminShell>
  );
}

export default function AdminPage() {
  return <Suspense fallback={<div className="p-8 text-center">در حال بارگذاری پنل مدیریت...</div>}><DashboardContent /></Suspense>;
}
