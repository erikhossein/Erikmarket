import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import SiteNavigation from "@/components/site/site-navigation";
import SiteBanners from "@/components/site/site-banners";
import SiteFooter from "@/components/site/site-footer";

export const metadata: Metadata = {
  title: "خرید آنلاین آرایشی، کفش و پوشاک",
  description: "خرید آنلاین محصولات آرایشی و بهداشتی، انواع کفش و پوشاک از Eriksport؛ انتخابی ساده برای استایل هر روز شما.",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website", url: "https://erikmarket.ir/",
    title: "Eriksport | استایل تو، انتخاب تو",
    description: "دنیای پوشاک، کفش و محصولات آرایشی و بهداشتی در یک تجربه خرید متفاوت.",
    siteName: "Eriksport", locale: "fa_IR",
  },
};

const categoryFallback = [
  { title: "پوشاک", subtitle: "برای استایل هر روز", symbol: "✳", tone: "from-[#e9dfd2] to-[#f8f4ed]" },
  { title: "کفش", subtitle: "قدم‌های متفاوت", symbol: "↗", tone: "from-[#e8e8e8] to-[#fafafa]" },
  { title: "آرایشی و بهداشتی", subtitle: "زیبایی در جزئیات", symbol: "✧", tone: "from-[#fce7eb] to-[#fff5f6]" },
  { title: "اکسسوری", subtitle: "امضای استایل تو", symbol: "◇", tone: "from-[#efedf5] to-[#faf9fc]" },
];

export default async function Home() {
  const [categories, products, brands, appearance] = await Promise.all([
    prisma.category.findMany({ where: { isActive: true, parentId: null }, orderBy: { sortOrder: "asc" }, take: 12 }),
    prisma.product.findMany({
      where: { status: "APPROVED", stock: { gt: 0 }, price: { gt: 0 }, seller: { status: "APPROVED", user: { status: "ACTIVE" } }, category: { isActive: true } },
      include: { category: true, images: { orderBy: { sortOrder: "asc" } } },
      orderBy: { createdAt: "desc" }, take: 8,
    }),
    prisma.brand.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], take: 8 }),
    prisma.siteAppearance.findUnique({ where: { id: "main" } }),
  ]);
  const header = appearance?.headerConfig && typeof appearance.headerConfig === "object" && !Array.isArray(appearance.headerConfig)
    ? appearance.headerConfig as { announcementText?: string; showAnnouncement?: boolean } : {};
  const home = appearance?.homeConfig && typeof appearance.homeConfig === "object" && !Array.isArray(appearance.homeConfig)
    ? appearance.homeConfig as { heroEyebrow?: string; heroTitle?: string; heroDescription?: string; showHero?: boolean } : {};
  const showHero = home.showHero !== false;
  const siteName = appearance?.siteName || "Eriksport";

  return (
    <main dir="rtl" className="min-h-screen overflow-hidden bg-[#ffffff] text-[#171717]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: siteName,
        url: "https://erikmarket.ir/",
        description: "خرید آنلاین پوشاک، کفش و محصولات آرایشی و بهداشتی از Eriksport",
        inLanguage: "fa-IR",
        potentialAction: { "@type": "SearchAction", target: "https://erikmarket.ir/products?search={search_term_string}", "query-input": "required name=search_term_string" },
      }).replace(/</g, "\\u003c") }} />
      {header.showAnnouncement !== false ? (
        <div className="bg-[#171717] px-4 py-2.5 text-center text-xs font-medium text-white">
          {header.announcementText || "به Eriksport خوش آمدید؛ انتخاب‌های تازه برای استایل تازه"}
        </div>
      ) : null}
      <SiteNavigation />
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {showHero ? (
          <section className="relative mt-5 grid min-h-[420px] overflow-hidden rounded-[2rem] bg-[#f3f3f3] md:mt-8 md:min-h-[500px] md:grid-cols-[1.05fr_.95fr]">
            <div className="relative z-10 flex flex-col justify-center px-7 py-12 sm:px-12 md:px-16">
              <span className="mb-5 inline-flex w-fit items-center gap-2 rounded-full border border-[#27372c]/15 bg-white/55 px-4 py-2 text-xs font-bold text-[#303030]">
                <span className="h-2 w-2 rounded-full bg-[#e11d48]" /> {home.heroEyebrow || "انتخاب‌های تازه، حال‌وهوای تازه"}
              </span>
              <h1 className="max-w-xl text-4xl font-black leading-[1.45] tracking-tight text-[#171717] sm:text-5xl md:text-[3.7rem]">
                {home.heroTitle || "استایل تو،\nانتخاب تو."}
              </h1>
              <p className="mt-5 max-w-lg text-sm leading-8 text-[#555555] sm:text-base">
                {home.heroDescription || "از پوشاک و کفش تا جزئیات زیبایی؛ چیزهایی را پیدا کن که به سبک زندگی تو می‌آیند."}
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link href="/products" className="inline-flex items-center gap-3 rounded-full bg-[#171717] px-7 py-4 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:bg-[#303030]">
                  خرید از فروشگاه <span aria-hidden>←</span>
                </Link>
                <Link href="#categories" className="rounded-full border border-[#171717]/25 px-6 py-4 text-sm font-bold text-[#171717] transition hover:bg-white/60">دسته‌بندی‌ها</Link>
              </div>
              <div className="mt-10 flex items-center gap-6 text-xs font-medium text-[#666666]">
                <span>انتخاب متنوع</span><span className="h-1 w-1 rounded-full bg-[#e11d48]" /><span>خرید آسان</span><span className="h-1 w-1 rounded-full bg-[#e11d48]" /><span>فروشندگان منتخب</span>
              </div>
            </div>
            <div className="hero-art relative min-h-[280px] overflow-hidden md:min-h-full">
              {products[0]?.images[0]?.url ? (
                <div className="absolute inset-5 overflow-hidden rounded-[1.5rem] border border-white/50 shadow-2xl sm:inset-8">
                  <img src={products[0].images[0].url} alt={products[0].images[0].altText || products[0].name} fetchPriority="high" decoding="async" className="h-full w-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#241b1e]/65 via-transparent to-transparent" />
                  <div className="absolute bottom-5 right-5 left-5 rounded-2xl border border-white/30 bg-white/80 p-4 shadow-xl backdrop-blur-md sm:bottom-7 sm:right-7 sm:left-7">
                    <p className="text-[10px] font-bold tracking-[.18em] text-[#8a7667]">SELECTED FOR YOU</p>
                    <p className="mt-1 line-clamp-1 text-base font-black text-[#171717] sm:text-lg">{products[0].name}</p>
                    <p className="mt-1 text-sm font-bold text-[#333333]">{Number(products[0].price).toLocaleString("fa-IR")} تومان</p>
                    <Link href={`/products/${products[0].slug}`} className="mt-3 inline-flex rounded-full bg-[#171717] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#303030]">مشاهده محصول ←</Link>
                  </div>
                </div>
              ) : (
                <>
                  <div className="hero-orbit hero-orbit-one" /><div className="hero-orbit hero-orbit-two" />
                  <div className="hero-shape hero-shape-one" /><div className="hero-shape hero-shape-two" />
                  <div className="absolute bottom-8 right-7 z-10 rounded-2xl border border-white/50 bg-white/70 px-5 py-4 shadow-xl backdrop-blur-md sm:bottom-12 sm:right-12">
                    <p className="text-[10px] font-bold tracking-[.18em] text-[#8a7667]">NEW SEASON</p>
                    <p className="mt-1 text-lg font-black text-[#171717]">فصل انتخاب‌های تو</p>
                  </div>
                  <div className="absolute left-8 top-8 z-10 flex h-20 w-20 rotate-12 items-center justify-center rounded-full bg-[#e11d48] text-3xl text-white shadow-lg sm:left-14 sm:top-14">✳</div>
                </>
              )}
            </div>
          </section>
        ) : null}

        <section className="py-14 sm:py-20" id="categories">
          <div className="mb-7 flex items-end justify-between gap-4">
            <div><p className="mb-2 text-xs font-bold tracking-widest text-[#e11d48]">EXPLORE YOUR STYLE</p><h2 className="text-2xl font-black sm:text-3xl">دسته‌بندی‌ها</h2><p className="mt-2 text-sm text-[#7a817a]">از همین‌جا انتخابت را شروع کن</p></div>
            <Link href="/products" className="shrink-0 text-xs font-bold text-[#303030] hover:underline">همه محصولات ←</Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-5">
            {(categories.length ? categories.map((c, i) => ({ id: c.id, title: c.name, image: c.image, href: `/products?categoryId=${c.id}`, symbol: ["✳", "↗", "✧", "◇"][i % 4], tone: ["from-[#e9dfd2] to-[#f8f4ed]", "from-[#e8e8e8] to-[#fafafa]", "from-[#fce7eb] to-[#fff5f6]", "from-[#efedf5] to-[#faf9fc]"][i % 4] })) : categoryFallback.map(c => ({ ...c, image: null, href: "/products" }))).map((category, i) => (
              <Link key={"id" in category ? category.id : category.title} href={category.href} className={`group relative flex min-h-44 flex-col justify-between overflow-hidden rounded-3xl bg-gradient-to-br ${category.tone} p-5 transition duration-300 hover:-translate-y-1 hover:shadow-lg sm:min-h-52 sm:p-7`}>
                {category.image ? <img src={category.image} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105" /> : null}
                <div className="absolute inset-0 bg-gradient-to-t from-[#211a1b]/80 via-[#211a1b]/10 to-black/5" />
                <span className="relative z-10 text-xs font-bold text-white/80">۰{i + 1}</span>
                <span className="absolute left-4 top-5 z-10 text-6xl font-light text-white/35 transition duration-300 group-hover:scale-110 sm:left-7 sm:top-7 sm:text-7xl">{category.symbol}</span>
                <div className="relative z-10"><h3 className="text-lg font-black text-white sm:text-xl">{category.title}</h3><p className="mt-1 text-xs text-white/80">مشاهده و انتخاب <span className="inline-block transition group-hover:-translate-x-1">←</span></p></div>
              </Link>
            ))}
          </div>
        </section>

        <SiteBanners position="HOME" />

        {brands.length ? (
          <section className="pb-14 sm:pb-18" aria-labelledby="brands-heading">
            <div className="mb-6 flex items-end justify-between gap-4">
              <div><p className="mb-2 text-xs font-bold tracking-widest text-[#e11d48]">BRANDS TO KNOW</p><h2 id="brands-heading" className="text-2xl font-black sm:text-3xl">برندهای منتخب</h2><p className="mt-2 text-sm text-[#7a817a]">برند موردعلاقه‌ات را پیدا کن</p></div>
              <Link href="/products" className="shrink-0 text-xs font-bold text-[#303030] hover:underline">همه برندها ←</Link>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
              {brands.map(brand => (
                <Link key={brand.id} href={`/products?brandId=${brand.id}`} className="group flex min-w-0 flex-col items-center justify-center gap-3 rounded-2xl border border-[#e7e7e7] bg-white px-3 py-5 text-center transition hover:-translate-y-1 hover:border-[#e11d48] hover:shadow-md">
                  <span className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl bg-[#f5f5f5] text-xl font-black text-[#333333]">
                    {brand.logoUrl ? <img src={brand.logoUrl} alt={brand.name} className="h-full w-full object-contain p-2" /> : brand.name.slice(0, 1)}
                  </span>
                  <span className="line-clamp-1 w-full text-xs font-bold text-[#303030] group-hover:text-[#e11d48]">{brand.name}</span>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        <section className="pb-16 sm:pb-20" id="products">
          <div className="mb-7 flex items-end justify-between gap-4">
            <div><p className="mb-2 text-xs font-bold tracking-widest text-[#e11d48]">JUST ARRIVED</p><h2 className="text-2xl font-black sm:text-3xl">تازه‌های فروشگاه</h2><p className="mt-2 text-sm text-[#7a817a]">محصولات تازه از فروشندگان اریـک‌اسپورت</p></div>
            <Link href="/products" className="shrink-0 text-xs font-bold text-[#303030] hover:underline">مشاهده همه ←</Link>
          </div>
          {products.length ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
              {products.map((product) => (
                <Link key={product.id} href={`/products/${product.slug}`} className="product-card group overflow-hidden rounded-3xl border border-[#e7e7e7] bg-white">
                  <div className="relative aspect-[4/4.7] overflow-hidden bg-[#f4f4f5]">
                    {product.images[0]?.url ? <img src={product.images[0].url} alt={product.images[0].altText || product.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" /> : <div className="flex h-full items-center justify-center text-sm text-[#8a8a8a]">تصویر محصول</div>}
                    <span className="absolute right-3 top-3 rounded-full bg-white/90 px-3 py-1.5 text-[10px] font-bold text-[#555555]">تازه رسیده</span>
                    {product.compareAtPrice && Number(product.compareAtPrice) > Number(product.price) ? <span className="absolute left-3 top-3 rounded-full bg-[#e11d48] px-3 py-1.5 text-[10px] font-bold text-white">پیشنهاد ویژه</span> : null}
                  </div>
                  <div className="p-4 sm:p-5"><p className="text-[11px] text-[#8a8a8a]">{product.category.name}</p><h3 className="mt-2 line-clamp-2 min-h-12 text-sm font-bold leading-6 text-[#262626]">{product.name}</h3><div className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1"><p className="text-sm font-black text-[#171717]">{Number(product.price).toLocaleString("fa-IR")} <span className="text-[10px] font-medium text-[#737373]">تومان</span></p>{product.compareAtPrice && Number(product.compareAtPrice) > Number(product.price) ? <del className="text-[11px] text-[#a3a3a3]">{Number(product.compareAtPrice).toLocaleString("fa-IR")}</del> : null}</div></div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-3xl border border-dashed border-[#e5e5e5] bg-white/70 px-6 py-12 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f5f5f5] text-2xl text-[#e11d48]">✳</div>
              <h3 className="mt-4 font-black">به‌زودی، انتخاب‌های تازه اینجا هستند</h3>
              <p className="mt-2 text-sm text-[#737373]">در حال آماده‌سازی ویترین محصولات هستیم.</p>
              <Link href="/products" className="mt-5 inline-flex rounded-full bg-[#171717] px-6 py-3 text-xs font-bold text-white">رفتن به فروشگاه</Link>
            </div>
          )}
        </section>

        <section className="mb-16 grid gap-4 sm:mb-20 md:grid-cols-3">
          {[
            { icon: "◇", title: "انتخاب متنوع", text: "دسته‌های مختلف برای سلیقه‌های متفاوت" },
            { icon: "↗", title: "خرید ساده و امن", text: "مسیر روشن از انتخاب تا ثبت سفارش" },
            { icon: "✳", title: "فروشندگان مستقل", text: "محصولات از فروشگاه‌های گوناگون" },
          ].map(item => <div key={item.title} className="flex items-center gap-4 rounded-2xl border border-[#e7e7e7] bg-white p-5"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#f5f5f5] text-2xl text-[#333333]">{item.icon}</span><div><h3 className="text-sm font-black">{item.title}</h3><p className="mt-1 text-xs leading-6 text-[#737373]">{item.text}</p></div></div>)}
        </section>

        <section className="mb-16 overflow-hidden rounded-[2rem] bg-[#171717] px-7 py-10 text-white sm:mb-20 sm:px-12 sm:py-14">
          <div className="grid items-center gap-8 md:grid-cols-[1fr_auto]">
            <div><p className="text-xs font-bold tracking-widest text-[#e11d48]">GROW WITH ERIKSPORT</p><h2 className="mt-3 text-2xl font-black sm:text-3xl">فروشنده‌ای؟ جای تو اینجاست.</h2><p className="mt-3 max-w-xl text-sm leading-7 text-white/70">فروشگاهت را بساز، محصولاتت را معرفی کن و به جمع فروشندگان اریـک‌اسپورت بپیوند.</p></div>
            <Link href="/seller/register" className="inline-flex w-fit items-center gap-3 rounded-full bg-[#e11d48] px-7 py-4 text-sm font-black text-white shadow-lg shadow-rose-900/15 transition hover:-translate-y-0.5 hover:bg-[#be123c]">شروع همکاری <span>←</span></Link>
          </div>
        </section>
      </div>
      <SiteFooter />
    </main>
  );
}
