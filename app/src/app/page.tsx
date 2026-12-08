import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import SiteNavigation from "@/components/site/site-navigation";
import SiteBanners from "@/components/site/site-banners";
import SiteFooter from "@/components/site/site-footer";

export const metadata: Metadata = {
  title: "خرید آنلاین آرایشی، کفش و پوشاک",
  description: "خرید آنلاین محصولات آرایشی و بهداشتی، انواع کفش و پوشاک از Eriksport؛ مشاهده محصولات و انتخاب آسان.",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website", url: "https://erikmarket.ir/",
    title: "خرید آنلاین آرایشی، کفش و پوشاک | Eriksport",
    description: "دنیای پوشاک، کفش و محصولات آرایشی و بهداشتی در یک تجربه خرید متفاوت.",
    siteName: "Eriksport", locale: "fa_IR",
  },
};

export default async function Home() {
  const [categories, products, appearance] = await Promise.all([
    prisma.category.findMany({ where: { isActive: true, parentId: null }, orderBy: { sortOrder: "asc" }, take: 12 }),
    prisma.product.findMany({
      where: { status: "APPROVED", stock: { gt: 0 }, seller: { status: "APPROVED", user: { status: "ACTIVE" } }, category: { isActive: true } },
      include: { category: true, images: { orderBy: { sortOrder: "asc" } } },
      orderBy: { createdAt: "desc" }, take: 12,
    }),
    prisma.siteAppearance.findUnique({ where: { id: "main" } }),
  ]);
  const header = appearance?.headerConfig && typeof appearance.headerConfig === "object" && !Array.isArray(appearance.headerConfig)
    ? appearance.headerConfig as { announcementText?: string; showAnnouncement?: boolean } : {};
  const home = appearance?.homeConfig && typeof appearance.homeConfig === "object" && !Array.isArray(appearance.homeConfig)
    ? appearance.homeConfig as { heroEyebrow?: string; heroTitle?: string; heroDescription?: string; showHero?: boolean } : {};
  const showHero = home.showHero !== false;
  const siteName = appearance?.siteName || "Eriksport";

  return (
    <main dir="rtl" className="min-h-screen flex flex-col" style={{ backgroundColor: "var(--site-secondary)", color: "var(--site-primary)" }}>
      {header.showAnnouncement !== false && header.announcementText ? (
        <div className="px-4 py-2 text-center text-xs text-white" style={{ backgroundColor: "var(--site-primary)" }}>{header.announcementText}</div>
      ) : null}
      <SiteNavigation />
      <header className="mx-auto w-full max-w-7xl px-5 py-5">
        <form action="/products" className="flex gap-2">
          <input name="search" type="search" placeholder="جستجوی محصولات..." className="w-full rounded-xl border bg-white px-5 py-4 text-sm" />
          <button className="rounded-xl px-6 text-white" style={{ backgroundColor: "var(--site-primary)" }}>جستجو</button>
        </form>
      </header>
      <SiteBanners position="HOME" />
      {showHero ? (
        <section className="mx-auto w-full max-w-7xl px-5 py-5">
          <div className="overflow-hidden rounded-3xl px-7 py-14 text-white md:px-16 md:py-24" style={{ backgroundColor: "var(--site-primary)" }}>
            {home.heroEyebrow ? <p className="text-sm font-bold tracking-widest" style={{ color: "var(--site-accent)" }}>{home.heroEyebrow}</p> : null}
            <h1 className="mt-4 max-w-3xl text-4xl font-black leading-tight md:text-6xl">{home.heroTitle || "استایل تو، انتخاب تو."}</h1>
            <p className="mt-6 max-w-2xl text-sm leading-8 text-white/80">{home.heroDescription || "دنیای پوشاک، کفش و محصولات آرایشی و بهداشتی در یک تجربه خرید متفاوت."}</p>
            <Link href="/products" className="mt-8 inline-block rounded-xl px-7 py-4 font-bold" style={{ backgroundColor: "var(--site-accent)", color: "#ffffff" }}>مشاهده محصولات</Link>
          </div>
        </section>
      ) : null}
      <section id="categories" className="mx-auto w-full max-w-7xl px-5 py-12">
        <h2 className="mb-7 text-2xl font-black">دسته‌بندی‌های فروشگاه</h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {categories.map(category => <Link key={category.id} href={`/products?categoryId=${category.id}`} className="rounded-2xl border bg-white p-6 transition hover:shadow-lg"><h3 className="font-bold">{category.name}</h3><p className="mt-2 text-xs text-gray-500">مشاهده محصولات</p></Link>)}
          {categories.length === 0 ? <p className="text-sm text-gray-500">هنوز دسته‌بندی فعالی ثبت نشده است.</p> : null}
        </div>
      </section>
      <section id="products" className="mx-auto w-full max-w-7xl px-5 py-12">
        <h2 className="mb-7 text-2xl font-black">جدیدترین محصولات</h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {products.map(product => <Link key={product.id} href={`/products/${product.slug}`} className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
            <div className="aspect-square bg-[#f0eee8]">{product.images[0]?.url ? <img src={product.images[0].url} alt={product.images[0].altText || product.name} className="h-full w-full object-cover"/> : <div className="flex h-full items-center justify-center text-gray-400">بدون تصویر</div>}</div>
            <div className="p-4"><p className="text-xs text-gray-500">{product.category.name}</p><h3 className="mt-2 font-bold">{product.name}</h3><p className="mt-4 font-black" style={{color:"var(--site-primary)"}}>{Number(product.price).toLocaleString("fa-IR")} تومان</p></div>
          </Link>)}
          {products.length === 0 ? <p className="text-sm text-gray-500">هنوز محصول قابل‌فروشی ثبت نشده است.</p> : null}
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}
