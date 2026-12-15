import Link from "next/link";
import { getUserPermissions } from "@/lib/permissions";

export const adminSections = [
  { title: "داشبورد مرکزی", href: "/admin", icon: "▦", group: "مدیریت", superAdminOnly: true },
  { title: "طراحی سایت و صفحه‌ساز", href: "/admin/appearance", icon: "🎨", group: "طراحی سایت", permission: "appearance.manage" },
  { title: "مدیریت بنرها و اسلایدرها", href: "/admin/banners", icon: "🖼️", group: "طراحی سایت", permission: "content.view" },
  { title: "کتابخانه رسانه", href: "/admin/media", icon: "🗃️", group: "طراحی سایت", permission: "content.view" },
  { title: "صفحه‌ساز و صفحات", href: "/admin/pages", icon: "📄", group: "طراحی سایت", permission: "content.manage" },
  { title: "مدیریت منوها", href: "/admin/menus", icon: "☰", group: "طراحی سایت", permission: "appearance.manage" },
  { title: "مدیریت محصولات", href: "/admin/products", icon: "📦", group: "فروشگاه", permission: "products.view" },
  { title: "مدیریت انبار", href: "/admin/inventory", icon: "📦", group: "فروشگاه", permission: "products.view" },
  { title: "دسته‌بندی و ویژگی‌ها", href: "/admin/categories", icon: "🗂️", group: "فروشگاه", permission: "products.view" },
  { title: "مدیریت برندها", href: "/admin/brands", icon: "🏷️", group: "فروشگاه", permission: "products.view" },
  { title: "مدیریت فروشندگان", href: "/admin/sellers", icon: "🏪", group: "فروشگاه", permission: "sellers.view" },
  { title: "مدیریت مشتریان", href: "/admin/customers", icon: "👥", group: "فروشگاه", permission: "customers.view" },
  { title: "مرکز پشتیبانی", href: "/admin/support", icon: "💬", group: "فروشگاه", permission: "customers.view" },
  { title: "اعلان‌های مدیریتی", href: "/admin/notifications", icon: "🔔", group: "فروشگاه", permission: "customers.view" },
  { title: "مدیریت سفارش‌ها", href: "/admin/orders", icon: "🛍️", group: "فروشگاه", permission: "orders.view" },
  { title: "درخواست‌های مرجوعی", href: "/admin/returns", icon: "↩️", group: "فروشگاه", superAdminOnly: true },
  { title: "مدیریت روش‌های ارسال", href: "/admin/shipping", icon: "🚚", group: "عملیات", permission: "orders.view" },
  { title: "درگاه‌های پرداخت", href: "/admin/payment-gateways", icon: "💳", group: "عملیات", permission: "orders.view" },
  { title: "تطبیق پرداخت‌های نامشخص", href: "/admin/payment-reconciliation", icon: "🔎", group: "عملیات", permission: "finance.view" },
  { title: "کدهای تخفیف", href: "/admin/coupons", icon: "🎟️", group: "بازاریابی", permission: "finance.view" },
  { title: "مالی و تسویه‌حساب", href: "/admin/finance", icon: "💳", group: "مالی", permission: "finance.view" },
  { title: "محتوا و وبلاگ", href: "/admin/content", icon: "📝", group: "محتوا و سئو", permission: "content.manage" },
  { title: "مدیریت سئو صفحات", href: "/admin/seo", icon: "🔎", group: "محتوا و سئو", permission: "content.manage" },
  { title: "گزارش فروش و سفارش‌ها", href: "/admin/reports/sales", icon: "📊", group: "گزارش‌ها", permission: "orders.view" },
  { title: "گزارش موجودی و انبار", href: "/admin/reports/inventory", icon: "📦", group: "گزارش‌ها", permission: "products.view" },
  { title: "گزارش مالی فروشندگان", href: "/admin/reports/sellers", icon: "💰", group: "گزارش‌ها", permission: "finance.view" },
  { title: "کارکنان و دسترسی‌ها", href: "/admin/staff", icon: "🛡️", group: "سیستم", permission: "staff.view" },
  { title: "مدیریت نقش‌ها و مجوزها", href: "/admin/staff/roles", icon: "🔑", group: "سیستم", permission: "staff.manage" },
  { title: "گزارش فعالیت مدیران", href: "/admin/activity-logs", icon: "🔐", group: "سیستم", permission: "staff.manage" },
];

export async function AdminShell({
  children,
  activeHref = "/admin",
  adminName = "مدیر ارشد",
}: {
  children: React.ReactNode;
  activeHref?: string;
  adminName?: string;
}) {
  const access = await getUserPermissions();
  const visibleSections = adminSections.filter((item) =>
    access.isSuperAdmin || (!item.superAdminOnly && (
      access.permissions.includes("*") ||
      (item.permission ? access.permissions.includes(item.permission) : false)
    ))
  );
  const groups = [...new Set(visibleSections.map((item) => item.group))];

  return (
    <div dir="rtl" className="min-h-screen bg-slate-100 text-slate-900">
      <div className="flex min-h-screen">
        <aside className="hidden w-72 shrink-0 border-l border-slate-200 bg-slate-950 text-white lg:block">
          <div className="border-b border-white/10 px-6 py-6">
            <div className="text-2xl font-black tracking-tight">Eriksport</div>
            <div className="mt-1 text-xs text-slate-400">مرکز مدیریت فروشگاه</div>
          </div>
          <nav className="space-y-5 px-3 py-5">
            {groups.map((group) => (
              <div key={group}>
                <div className="mb-2 px-3 text-xs font-bold text-slate-500">{group}</div>
                <div className="space-y-1">
                  {visibleSections.filter((item) => item.group === group).map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition ${
                        activeHref === item.href
                          ? "bg-rose-500 font-bold text-white"
                          : "text-slate-300 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      <span className="text-lg">{item.icon}</span>
                      <span>{item.title}</span>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </nav>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-3 py-3 backdrop-blur sm:px-4 sm:py-4 md:px-8">
            <div>
              <div className="font-black">پنل سوپر ادمین</div>
              <div className="mt-1 text-xs text-slate-500">مدیریت کامل Eriksport</div>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Link href="/" className="rounded-xl border px-2.5 py-2 text-[11px] font-bold sm:px-3 sm:text-xs">مشاهده سایت</Link>
              <div className="max-w-[42vw] truncate rounded-xl bg-rose-50 px-2.5 py-2 text-[11px] font-bold text-rose-800 sm:max-w-none sm:px-3 sm:text-xs">{adminName}</div>
            </div>
          </header>

          <div className="border-b bg-white px-3 py-2 lg:hidden">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {visibleSections.map((item) => (
                <Link key={item.href} href={item.href}
                  className={`shrink-0 rounded-lg px-3 py-2 text-xs ${
                    activeHref === item.href ? "bg-rose-600 text-white" : "bg-slate-100"
                  }`}>
                  {item.title}
                </Link>
              ))}
            </div>
          </div>

          <main className="mx-auto w-full max-w-[1600px] p-4 md:p-8">{children}</main>
        </div>
      </div>
    </div>
  );
}

export function ModulePlaceholder({
  title,
  description,
  features,
}: {
  title: string;
  description: string;
  features: string[];
}) {
  return (
    <section className="space-y-6">
      <div>
        <div className="text-sm font-bold text-rose-700">مدیریت Eriksport</div>
        <h1 className="mt-2 text-2xl font-black md:text-3xl">{title}</h1>
        <p className="mt-2 max-w-3xl text-sm leading-7 text-slate-600">{description}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {features.map((feature, index) => (
          <div key={feature} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 font-black text-rose-700">{index + 1}</div>
            <div className="font-bold">{feature}</div>
            <div className="mt-2 text-xs text-slate-500">بخش برنامه‌ریزی‌شده پنل مدیریت</div>
          </div>
        ))}
      </div>
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-7 text-amber-900">
        این صفحه هنوز عملیاتی نیست و صرفاً نقشه قابلیت‌های آینده را نشان می‌دهد. برای جلوگیری از اشتباه، هیچ عملیات مدیریتی در این بخش انجام نمی‌شود.
      </div>
    </section>
  );
}
