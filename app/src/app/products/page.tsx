import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import SiteNavigation from "@/components/site/site-navigation";
import SiteFooter from "@/components/site/site-footer";

type ProductsPageProps = { searchParams: Promise<{ search?: string; categoryId?: string; brandId?: string }> };

export async function generateMetadata({ searchParams }: ProductsPageProps): Promise<Metadata> {
  const params = await searchParams;
  const hasFilters = Boolean(params.search?.trim() || params.categoryId || params.brandId);
  return {
    title: hasFilters ? "نتایج جستجو و محصولات" : "فروشگاه محصولات",
    description: "مشاهده و خرید آنلاین محصولات آرایشی و بهداشتی، کفش و پوشاک در فروشگاه Eriksport.",
    alternates: { canonical: "/products" },
    ...(hasFilters ? { robots: { index: false, follow: true } } : {}),
    openGraph: { type: "website", url: "https://erikmarket.ir/products", title: "فروشگاه Eriksport | خرید آرایشی، کفش و پوشاک", description: "محصولات متنوع آرایشی و بهداشتی، کفش و پوشاک را در Eriksport ببینید.", siteName: "Eriksport", locale: "fa_IR" },
  };
}

export default async function ProductsPage({ searchParams }: ProductsPageProps) {
  const params = await searchParams;
  const search = params.search?.trim() || "";
  const categoryId = params.categoryId || "";
  const brandId = params.brandId || "";
  const productsUrl = (nextCategoryId: string, nextBrandId: string) => {
    const query = new URLSearchParams();
    if (search) query.set("search", search);
    if (nextCategoryId) query.set("categoryId", nextCategoryId);
    if (nextBrandId) query.set("brandId", nextBrandId);
    const value = query.toString();
    return value ? `/products?${value}` : "/products";
  };

  const [products, brands, categories] = await Promise.all([
    prisma.product.findMany({
      where: {
        status: "APPROVED", stock: { gt: 0 },
        seller: { status: "APPROVED", user: { status: "ACTIVE" } },
        category: { isActive: true },
        ...(categoryId ? { categoryId } : {}),
        ...(brandId ? { brandId, brand: { isActive: true } } : {}),
        ...(search ? { OR: [
          { name: { contains: search, mode: "insensitive" } },
          { description: { contains: search, mode: "insensitive" } },
          { sku: { contains: search, mode: "insensitive" } },
          { brand: { is: { name: { contains: search, mode: "insensitive" } } } },
        ] } : {}),
      },
      include: { category: true, brand: true, images: { orderBy: { sortOrder: "asc" } } },
      orderBy: { createdAt: "desc" }, take: 100,
    }),
    prisma.brand.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    prisma.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
  ]);

  return (
    <main dir="rtl" className="min-h-screen bg-[#faf9f6] text-[#20251f]">
      <SiteNavigation />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-8 rounded-3xl bg-[#e8e4dc] px-6 py-8 sm:px-10 sm:py-11">
          <p className="text-xs font-bold tracking-widest text-[#a36c58]">DISCOVER ERIKSPORT</p>
          <h1 className="mt-3 text-2xl font-black text-[#26372c] sm:text-4xl">فروشگاه اریـک‌اسپورت</h1>
          <p className="mt-3 max-w-xl text-sm leading-7 text-[#667168]">محصول موردنظرت را پیدا کن؛ از پوشاک و کفش تا محصولات آرایشی و بهداشتی.</p>
          <form action="/products" role="search" aria-label="جستجوی محصولات" className="mt-6 flex w-full max-w-2xl gap-2 rounded-2xl bg-white p-1.5 shadow-sm sm:p-2">
            {categoryId && <input type="hidden" name="categoryId" value={categoryId} />}
            {brandId && <input type="hidden" name="brandId" value={brandId} />}
            <input name="search" type="search" aria-label="جستجوی نام محصول یا برند" defaultValue={search} placeholder="نام محصول، برند یا کلمه کلیدی..." className="min-w-0 flex-1 rounded-xl bg-transparent px-4 py-3 text-sm outline-none" />
            <button className="shrink-0 rounded-xl bg-[#26372c] px-3 py-3 text-xs font-bold text-white transition hover:bg-[#354a3b] sm:px-6 sm:text-sm">جستجو</button>
          </form>
        </div>

        <div className="grid gap-8 lg:grid-cols-[230px_1fr]">
          <aside aria-label="فیلتر محصولات بر اساس دسته‌بندی و برند" className="h-fit max-h-72 overflow-y-auto rounded-3xl border border-[#e9e7e1] bg-white p-4 sm:p-5 lg:max-h-none lg:overflow-visible">
            <div className="flex items-center justify-between"><h2 className="font-black">دسته‌بندی‌ها</h2><Link href="/products" className="text-[11px] font-bold text-[#a36c58]">پاک‌کردن</Link></div>
            <div className="mt-4 space-y-1">
              <Link href={productsUrl("", brandId)} className={`block rounded-xl px-3 py-2.5 text-sm ${!categoryId ? "bg-[#edf0eb] font-bold text-[#26372c]" : "text-[#667168] hover:bg-[#f7f6f2]"}`}>همه دسته‌ها</Link>
              {categories.map(category => <Link key={category.id} href={productsUrl(category.id, brandId)} className={`block rounded-xl px-3 py-2.5 text-sm ${categoryId === category.id ? "bg-[#edf0eb] font-bold text-[#26372c]" : "text-[#667168] hover:bg-[#f7f6f2]"}`}>{category.name}</Link>)}
            </div>
            <div className="mt-7 border-t border-[#eeece6] pt-6">
              <h2 className="font-black">برندها</h2>
              <div className="mt-3 space-y-1">
                <Link href={productsUrl(categoryId, "")} className={`block rounded-xl px-3 py-2.5 text-sm ${!brandId ? "bg-[#edf0eb] font-bold text-[#26372c]" : "text-[#667168] hover:bg-[#f7f6f2]"}`}>همه برندها</Link>
                {brands.map(brand => <Link key={brand.id} href={productsUrl(categoryId, brand.id)} className={`block rounded-xl px-3 py-2.5 text-sm ${brandId === brand.id ? "bg-[#edf0eb] font-bold text-[#26372c]" : "text-[#667168] hover:bg-[#f7f6f2]"}`}>{brand.name}</Link>)}
              </div>
            </div>
          </aside>

          <section aria-label="فهرست محصولات" className="min-w-0">
            <div className="mb-5 flex min-w-0 flex-wrap items-center justify-between gap-3">
              <div><h2 className="text-xl font-black">{search ? `نتایج «${search}»` : "همه محصولات"}</h2><p className="mt-1 text-xs text-[#858b83]">{products.length.toLocaleString("fa-IR")} محصول پیدا شد</p></div>
              {(search || categoryId || brandId) ? <Link href="/products" className="text-xs font-bold text-[#a36c58]">حذف فیلترها</Link> : null}
            </div>
            {products.length ? (
              <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 xl:grid-cols-4">
                {products.map(product => (
                  <Link key={product.id} href={`/products/${product.slug}`} className="product-card min-w-0 overflow-hidden rounded-3xl border border-[#e9e7e1] bg-white">
                    <div className="relative aspect-[4/4.7] overflow-hidden bg-[#f0eee8]">
                      {product.images[0]?.url ? <img src={product.images[0].url} alt={product.images[0].altText || product.name} className="h-full w-full object-cover transition duration-500 hover:scale-105" /> : <div className="flex h-full items-center justify-center text-xs text-[#9a9d96]">تصویر محصول</div>}
                      {product.stock <= 3 ? <span className="absolute right-3 top-3 rounded-full bg-white/90 px-3 py-1.5 text-[10px] font-bold text-[#a36c58]">تعداد محدود</span> : null}
                      {product.compareAtPrice && Number(product.compareAtPrice) > Number(product.price) ? <span className="absolute left-3 top-3 rounded-full bg-[#a65343] px-3 py-1.5 text-[10px] font-bold text-white">پیشنهاد ویژه</span> : null}
                    </div>
                    <div className="p-3 sm:p-5"><p className="text-[11px] text-[#969a93]">{product.category.name}</p>{product.brand ? <p className="mt-1 text-[11px] text-[#969a93]">{product.brand.name}</p> : null}<h3 className="mt-2 line-clamp-2 min-h-12 break-words text-sm font-bold leading-6 text-[#29352c]">{product.name}</h3><div className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1"><p className="text-sm font-black text-[#26372c]">{Number(product.price).toLocaleString("fa-IR")} <span className="text-[10px] font-medium text-[#8b9189]">تومان</span></p>{product.compareAtPrice && Number(product.compareAtPrice) > Number(product.price) ? <del className="text-[11px] text-[#a0a49d]">{Number(product.compareAtPrice).toLocaleString("fa-IR")}</del> : null}</div></div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="rounded-3xl border border-dashed border-[#d9d9d0] bg-white px-6 py-16 text-center">
                <span className="text-4xl text-[#aab2a8]">⌕</span><h3 className="mt-4 font-black">محصولی پیدا نشد</h3><p className="mt-2 text-sm text-[#858b83]">عبارت جستجو یا فیلترها را تغییر بده و دوباره امتحان کن.</p><Link href="/products" className="mt-5 inline-flex rounded-full bg-[#26372c] px-6 py-3 text-xs font-bold text-white">نمایش همه محصولات</Link>
              </div>
            )}
          </section>
        </div>
      </div>
      <SiteFooter />
    </main>
  );
}
