import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { requireSuperAdmin } from "@/lib/super-admin";
import { AdminShell, ModulePlaceholder, adminSections } from "../_components/admin-ui";

const modules: Record<string, { title: string; description: string; features: string[] }> = {
  appearance: { title: "طراحی سایت و صفحه‌ساز", description: "مدیریت بصری قالب، صفحات و اجزای سایت.", features: ["قالب و پوسته سایت", "صفحه‌ساز کشیدن و رهاکردن", "مدیریت هدر و فوتر", "منوها و زیرمنوها", "بنر و اسلایدر", "پیش‌نمایش و انتشار", "نسخه‌بندی طراحی", "بازگردانی نسخه قبلی", "طراحی موبایل و دسکتاپ"] },
  products: { title: "مدیریت محصولات", description: "مدیریت کاتالوگ و گردش تأیید محصولات فروشندگان.", features: ["فهرست محصولات", "محصولات در انتظار بررسی", "تأیید و انتشار", "رد همراه دلیل", "درخواست اصلاح", "نسخه‌های محصول", "قیمت و تخفیف", "موجودی و انبار", "تصاویر و گالری", "ویژگی‌های محصول", "محصولات متغیر", "ویرایش گروهی", "ورود و خروج Excel"] },
  sellers: { title: "مدیریت فروشندگان", description: "مدیریت درخواست‌ها، فروشگاه‌ها و عملکرد فروشندگان.", features: ["درخواست‌های فروشندگی", "تأیید و رد فروشنده", "مدارک فروشنده", "پروفایل فروشگاه", "فعال‌سازی و تعلیق", "تعیین کمیسیون", "گزارش عملکرد", "اخطار و تخلف", "رتبه‌بندی فروشندگان"] },
  customers: { title: "مدیریت مشتریان", description: "مدیریت حساب‌ها و ارتباط با مشتریان.", features: ["فهرست مشتریان", "پروفایل و سوابق خرید", "آدرس‌ها", "علاقه‌مندی‌ها", "مسدودسازی حساب", "نظرات و امتیازها", "شکایت و پشتیبانی", "پیامک و اعلان"] },
  orders: { title: "مدیریت سفارش‌ها", description: "کنترل چرخه سفارش از پرداخت تا تحویل و مرجوعی.", features: ["تمام سفارش‌ها", "جزئیات سفارش", "تغییر وضعیت", "تأیید پرداخت", "لغو سفارش", "مرجوعی کالا", "بازپرداخت", "کد رهگیری", "فاکتور و برچسب ارسال", "تاریخچه سفارش"] },
  finance: { title: "مالی و تسویه‌حساب", description: "مدیریت تراکنش‌ها، کمیسیون و حساب فروشندگان.", features: ["گزارش فروش", "درآمد و سود", "کمیسیون سایت", "حساب فروشندگان", "تسویه‌حساب", "تراکنش‌ها", "بازپرداخت وجه", "فاکتورها", "گزارش بدهکاری و بستانکاری", "خروجی Excel و PDF"] },
  content: { title: "محتوا و وبلاگ", description: "مدیریت صفحات محتوایی و مطالب سایت.", features: ["ساخت مقاله", "ویرایشگر محتوا", "دسته‌بندی مقالات", "نویسندگان", "رسانه مقاله", "صفحات ثابت", "مدیریت نظرات", "زمان‌بندی انتشار", "صفحات فرود"] },
  shipping: { title: "ارسال و انبار", description: "مدیریت روش‌های ارسال، انبار و گردش کالا.", features: ["روش‌های ارسال", "هزینه ارسال", "ارسال رایگان", "شرکت‌های حمل‌ونقل", "مناطق ارسال", "مدیریت انبارها", "موجودی فروشندگان", "هشدار کاهش موجودی", "ورود و خروج کالا", "مرجوعی و کالای آسیب‌دیده"] },
  payments: { title: "درگاه‌های پرداخت", description: "مدیریت روش‌های پرداخت و تراکنش‌ها.", features: ["اتصال درگاه ایرانی", "درگاه پیش‌فرض", "فعال و غیرفعال‌سازی", "پرداخت موفق و ناموفق", "پرداخت معلق", "مغایرت تراکنش", "پرداخت در محل", "تنظیم تسویه"] },
  staff: { title: "کارکنان و دسترسی‌ها", description: "مدیریت کارکنان و مجوزهای دقیق مبتنی بر نقش.", features: ["ساخت حساب کارمند", "نقش‌های آماده", "نقش سفارشی", "مجوز مشاهده", "مجوز ایجاد", "مجوز ویرایش", "مجوز حذف", "محدودیت مالی", "تأیید محصولات", "گزارش فعالیت کارکنان"] },
};

async function SectionContent({ params }: { params: Promise<{ section: string[] }> }) {
  await connection();
  const { section } = await params;
  if (section.length !== 1) notFound();

  const slug = section[0];
  if (slug === "payments") redirect("/admin/payment-gateways");
  const sectionModule = modules[slug];
  if (!sectionModule) notFound();

  const admin = await requireSuperAdmin();
  const active = adminSections.find((item) => item.href === `/admin/${slug}`);

  return (
    <AdminShell activeHref={active?.href} adminName={admin.name || admin.email || "سوپر ادمین"}>
      <ModulePlaceholder title={sectionModule.title} description={sectionModule.description} features={sectionModule.features} />
    </AdminShell>
  );
}

export default function AdminSectionPage({ params }: { params: Promise<{ section: string[] }> }) {
  return (
    <Suspense fallback={<div className="p-8 text-center">در حال بارگذاری پنل مدیریت...</div>}>
      <SectionContent params={params} />
    </Suspense>
  );
}
