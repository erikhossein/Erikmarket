import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSuperAdmin } from "@/lib/super-admin";
import { AdminShell, adminSections } from "./_components/admin-ui";

async function DashboardContent() {
  await connection();
  const admin = await requireSuperAdmin();

  const [
    pendingSellers,
    approvedSellers,
    pendingProducts,
    totalProducts,
    totalOrders,
    pendingOrders,
    totalCustomers,
    deliveredRevenue,
    recentOrders,
    recentSellers,
  ] = await Promise.all([
    prisma.sellerProfile.count({ where: { status: "PENDING" } }),
    prisma.sellerProfile.count({ where: { status: "APPROVED" } }),
    prisma.product.count({ where: { status: "PENDING_REVIEW" } }),
    prisma.product.count(),
    prisma.order.count(),
    prisma.order.count({ where: { status: "PENDING" } }),
    prisma.user.count({ where: { role: "CUSTOMER" } }),
    prisma.order.aggregate({
      where: { status: "DELIVERED" },
      _sum: { totalAmount: true },
    }),
    prisma.order.findMany({
      take: 5,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        totalAmount: true,
        createdAt: true,
        user: { select: { name: true } },
      },
    }),
    prisma.sellerProfile.findMany({
      take: 5,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        storeName: true,
        status: true,
        createdAt: true,
      },
    }),
  ]);

  const stats = [
    { label: "فروشندگان تأییدشده", value: approvedSellers, detail: `${pendingSellers} درخواست در انتظار بررسی` },
    { label: "محصولات", value: totalProducts, detail: `${pendingProducts} محصول در انتظار بررسی` },
    { label: "سفارش‌ها", value: totalOrders, detail: `${pendingOrders} سفارش در انتظار اقدام` },
    { label: "مشتریان", value: totalCustomers, detail: "حساب‌های مشتری فعال در سامانه" },
  ];

  const money = new Intl.NumberFormat("fa-IR").format(Number(deliveredRevenue._sum.totalAmount || 0));

  return (
    <AdminShell adminName={admin.name || admin.email || "سوپر ادمین"}>
      <div className="space-y-7">
        <section>
          <div className="text-sm font-bold text-emerald-700">خوش آمدید</div>
          <h1 className="mt-2 text-3xl font-black">داشبورد مرکزی Erikmarket</h1>
          <p className="mt-2 text-sm text-slate-600">نمای زنده وضعیت فروشگاه و کارهای نیازمند رسیدگی</p>
        </section>

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((item) => (
            <div key={item.label} className="rounded-2xl border bg-white p-5 shadow-sm">
              <div className="text-3xl font-black text-emerald-700">{new Intl.NumberFormat("fa-IR").format(item.value)}</div>
              <div className="mt-2 font-bold">{item.label}</div>
              <div className="mt-1 text-xs text-slate-500">{item.detail}</div>
            </div>
          ))}
        </section>

        <section className="rounded-2xl border bg-white p-5">
          <div className="text-sm text-slate-500">مجموع مبلغ سفارش‌های تحویل‌شده</div>
          <div className="mt-2 text-2xl font-black text-emerald-700">{money} <span className="text-sm font-semibold text-slate-500">تومان</span></div>
          <p className="mt-2 text-xs text-slate-500">بر اساس سفارش‌هایی که وضعیت آن‌ها تحویل‌شده ثبت شده است؛ این عدد به معنی تسویه بانکی نیست.</p>
        </section>

        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-black">آخرین سفارش‌ها</h2>
              <Link href="/admin/orders" className="text-sm font-bold text-emerald-700">مشاهده همه</Link>
            </div>
            {recentOrders.length ? <div className="space-y-3">
              {recentOrders.map((order) => (
                <div key={order.id} className="flex items-center justify-between gap-3 border-b pb-3 last:border-0">
                  <div><div className="font-bold">{order.orderNumber}</div><div className="text-xs text-slate-500">{order.user.name} · {new Date(order.createdAt).toLocaleDateString("fa-IR")}</div></div>
                  <div className="text-left"><div className="font-bold">{new Intl.NumberFormat("fa-IR").format(Number(order.totalAmount))} تومان</div><div className="text-xs text-slate-500">{order.status}</div></div>
                </div>
              ))}
            </div> : <p className="text-sm text-slate-500">هنوز سفارشی ثبت نشده است.</p>}
          </div>

          <div className="rounded-2xl border bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-black">آخرین درخواست‌های فروشندگی</h2>
              <Link href="/admin/sellers" className="text-sm font-bold text-emerald-700">مدیریت فروشندگان</Link>
            </div>
            {recentSellers.length ? <div className="space-y-3">
              {recentSellers.map((seller) => (
                <div key={seller.id} className="flex items-center justify-between gap-3 border-b pb-3 last:border-0">
                  <div className="font-bold">{seller.storeName}</div>
                  <div className="text-xs text-slate-500">{seller.status === "PENDING" ? "در انتظار بررسی" : seller.status === "APPROVED" ? "تأییدشده" : seller.status === "REJECTED" ? "ردشده" : "تعلیق‌شده"}</div>
                </div>
              ))}
            </div> : <p className="text-sm text-slate-500">هنوز فروشنده‌ای ثبت‌نام نکرده است.</p>}
          </div>
        </section>

        <section>
          <h2 className="mb-4 text-xl font-black">دسترسی سریع به ماژول‌ها</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[
              ["مدیریت محصولات", "بررسی و تأیید محصولات فروشندگان", "/admin/products", "📦"],
              ["مدیریت فروشندگان", "درخواست‌ها، فروشگاه‌ها و وضعیت فروشندگان", "/admin/sellers", "🏪"],
              ["مدیریت سفارش‌ها", "پیگیری سفارش‌ها و وضعیت ارسال", "/admin/orders", "🛍️"],
              ["مالی و کمیسیون", "کمیسیون و حساب داخلی فروشندگان", "/admin/finance", "💳"],
              ["کارکنان و دسترسی‌ها", "نقش‌ها و مجوزهای مدیریتی", "/admin/staff", "🛡️"],
              ["دسته‌بندی‌ها", "مدیریت ساختار کاتالوگ", "/admin/categories", "🗂️"],
            ].map(([title, description, href, icon]) => (
              <Link key={href} href={href} className="rounded-2xl border bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:border-emerald-400">
                <div className="text-3xl">{icon}</div>
                <div className="mt-4 font-black">{title}</div>
                <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>
                <div className="mt-4 text-sm font-bold text-emerald-700">ورود به بخش ←</div>
              </Link>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border bg-white p-5">
          <h2 className="font-black">تمام ماژول‌های مدیریتی</h2>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {adminSections.map((item) => (
              <Link key={item.href} href={item.href} className="rounded-xl bg-slate-50 p-3 text-sm font-semibold hover:bg-emerald-50">
                <span className="ml-2">{item.icon}</span>{item.title}
              </Link>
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
