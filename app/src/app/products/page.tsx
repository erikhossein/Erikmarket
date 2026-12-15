import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import SiteNavigation from "@/components/site/site-navigation";
import SiteFooter from "@/components/site/site-footer";

type ProductsPageProps = { searchParams: Promise<{ search?: string; categoryId?: string; brandId?: string; minPrice?: string; maxPrice?: string; sort?: string; page?: string }> };

export async function generateMetadata({ searchParams }: ProductsPageProps): Promise<Metadata> {
  const params = await searchParams;
  const hasFilters = Boolean(params.search?.trim() || params.categoryId || params.brandId || params.minPrice || params.maxPrice || (params.sort && params.sort !== "newest") || (params.page && params.page !== "1"));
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
  const parsePrice = (value?: string) => {
    if (!value || !/^[0-9]{1,12}$/.test(value)) return undefined;
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : undefined;
  };
  const minPrice = parsePrice(params.minPrice);
  const maxPrice = parsePrice(params.maxPrice);
  const validPriceRange = minPrice === undefined || maxPrice === undefined || minPrice <= maxPrice;
  const sort = ["newest", "price-asc", "price-desc"].includes(params.sort || "") ? params.sort || "newest" : "newest";
  const pageSize = 24;
  const requestedPage = Number.parseInt(params.page || "1", 10);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, 100000) : 1;
  const orderBy = sort === "price-asc" ? [{ price: "asc" as const }, { createdAt: "desc" as const }] : sort === "price-desc" ? [{ price: "desc" as const }, { createdAt: "desc" as const }] : [{ createdAt: "desc" as const }];
  const productsUrl = (nextCategoryId: string, nextBrandId: string, nextPage = 1) => {
    const query = new URLSearchParams();
    if (search) query.set("search", search);
    if (nextCategoryId) query.set("categoryId", nextCategoryId);
    if (nextBrandId) query.set("brandId", nextBrandId);
    if (minPrice !== undefined) query.set("minPrice", String(minPrice));
    if (maxPrice !== undefined) query.set("maxPrice", String(maxPrice));
    if (sort !== "newest") query.set("sort", sort);
    if (nextPage > 1) query.set("page", String(nextPage));
    const value = query.toString();
    return value ? `/products?${value}` : "/products";
  };

  const productWhere = {
    status: "APPROVED" as const, stock: { gt: 0 }, price: { gt: 0 },
    seller: { status: "APPROVED" as const, user: { status: "ACTIVE" as const } },
    category: { isActive: true },
    ...(categoryId ? { categoryId } : {}),
    ...(brandId ? { brandId, brand: { isActive: true } } : {}),
    ...(validPriceRange ? ((minPrice !== undefined || maxPrice !== undefined) ? { price: { gt: 0, ...(minPrice !== undefined ? { gte: minPrice } : {}), ...(maxPrice !== undefined ? { lte: maxPrice } : {}) } } : {}) : { id: "__invalid_price_range__" }),
    ...(search ? { OR: [
      { name: { contains: search, mode: "insensitive" as const } },
      { description: { contains: search, mode: "insensitive" as const } },
      { sku: { contains: search, mode: "insensitive" as const } },
      { brand: { is: { name: { contains: search, mode: "insensitive" as const } } } },
    ] } : {}),
  };
  const [products, totalProducts, brands, categories] = await Promise.all([
    prisma.product.findMany({
      where: productWhere,
      include: { category: true, brand: true, images: { orderBy: { sortOrder: "asc" } } },
      orderBy, skip: (page - 1) * pageSize, take: pageSize,
    }),
    prisma.product.count({ where: productWhere }),
    prisma.brand.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    prisma.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
  ]);

  return (
    <main dir="rtl" className="min-h-screen bg-[#ffffff] text-[#171717]">
      <SiteNavigation />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-8 rounded-3xl bg-[#f3f3f3] px-6 py-8 sm:px-10 sm:py-11">
          <p className="text-xs font-bold tracking-widest text-[#e11d48]">DISCOVER ERIKSPORT</p>
          <h1 className="mt-3 text-2xl font-black text-[#171717] sm:text-4xl">فروشگاه اریـک‌اسپورت</h1>
          <p className="mt-3 max-w-xl text-sm leading-7 text-[#666666]">محصول موردنظرت را پیدا کن؛ از پوشاک و کفش تا محصولات آرایشی و بهداشتی.</p>
          <form action="/products" role="search" aria-label="جستجوی محصولات" className="mt-6 flex w-full max-w-2xl gap-2 rounded-2xl bg-white p-1.5 shadow-sm sm:p-2">
            {categoryId && <input type="hidden" name="categoryId" value={categoryId} />}
            {brandId && <input type="hidden" name="brandId" value={brandId} />}
            <input name="search" type="search" aria-label="جستجوی نام محصول یا برند" defaultValue={search} placeholder="نام محصول، برند یا کلمه کلیدی..." className="min-w-0 flex-1 rounded-xl bg-transparent px-4 py-3 text-sm outline-none" />
            <button className="shrink-0 rounded-xl bg-[#171717] px-3 py-3 text-xs font-bold text-white transition hover:bg-[#303030] sm:px-6 sm:text-sm">جستجو</button>
          </form>
        </div>

        <div className="grid gap-8 lg:grid-cols-[230px_1fr]">
          <aside aria-label="فیلتر محصولات بر اساس دسته‌بندی و برند" className="h-fit max-h-72 overflow-y-auto rounded-3xl border border-[#e7e7e7] bg-white p-4 sm:p-5 lg:max-h-none lg:overflow-visible">
            <div className="flex items-center justify-between"><h2 className="font-black">دسته‌بندی‌ها</h2><Link href="/products" className="text-[11px] font-bold text-[#e11d48]">پاک‌کردن</Link></div>
            <div className="mt-4 space-y-1">
              <Link href={productsUrl("", brandId)} className={`block rounded-xl px-3 py-2.5 text-sm ${!categoryId ? "bg-[#f5f5f5] font-bold text-[#171717]" : "text-[#666666] hover:bg-[#fafafa]"}`}>همه دسته‌ها</Link>
              {categories.map(category => <Link key={category.id} href={productsUrl(category.id, brandId)} className={`block rounded-xl px-3 py-2.5 text-sm ${categoryId === category.id ? "bg-[#f5f5f5] font-bold text-[#171717]" : "text-[#666666] hover:bg-[#fafafa]"}`}>{category.name}</Link>)}
            </div>
            <div className="mt-7 border-t border-[#eeeeee] pt-6">
              <h2 className="font-black">برندها</h2>
              <div className="mt-3 space-y-1">
                <Link href={productsUrl(categoryId, "")} className={`block rounded-xl px-3 py-2.5 text-sm ${!brandId ? "bg-[#f5f5f5] font-bold text-[#171717]" : "text-[#666666] hover:bg-[#fafafa]"}`}>همه برندها</Link>
                {brands.map(brand => <Link key={brand.id} href={productsUrl(categoryId, brand.id)} className={`block rounded-xl px-3 py-2.5 text-sm ${brandId === brand.id ? "bg-[#f5f5f5] font-bold text-[#171717]" : "text-[#666666] hover:bg-[#fafafa]"}`}>{brand.name}</Link>)}
              </div>
            </div>
            <div className="mt-7 border-t border-[#eeeeee] pt-6">
              <h2 className="font-black">محدوده قیمت (تومان)</h2>
              <form action="/products" method="get" className="mt-3 grid grid-cols-2 gap-2">
                {search && <input type="hidden" name="search" value={search} />}
                {categoryId && <input type="hidden" name="categoryId" value={categoryId} />}
                {brandId && <input type="hidden" name="brandId" value={brandId} />}
                {sort !== "newest" && <input type="hidden" name="sort" value={sort} />}
                <label className="col-span-2 text-xs text-[#737373]" htmlFor="min-price">حداقل قیمت</label>
                <input id="min-price" name="minPrice" inputMode="numeric" pattern="[0-9]*" defaultValue={minPrice === undefined ? "" : String(minPrice)} placeholder="از" className="min-w-0 rounded-xl border border-[#e5e5e5] px-3 py-2.5 text-sm" />
                <label className="col-span-2 text-xs text-[#737373]" htmlFor="max-price">حداکثر قیمت</label>
                <input id="max-price" name="maxPrice" inputMode="numeric" pattern="[0-9]*" defaultValue={maxPrice === undefined ? "" : String(maxPrice)} placeholder="تا" className="min-w-0 rounded-xl border border-[#e5e5e5] px-3 py-2.5 text-sm" />
                <button className="col-span-2 rounded-xl bg-[#171717] px-3 py-2.5 text-xs font-bold text-white">اعمال محدوده قیمت</button>
              </form>
              {!validPriceRange && <p className="mt-2 text-xs text-[#e11d48]">حداقل قیمت نباید از حداکثر بیشتر باشد.</p>}
            </div>
          </aside>

          <section aria-label="فهرست محصولات" className="min-w-0">
            <div className="mb-5 flex min-w-0 flex-wrap items-center justify-between gap-3">
              <div><h2 className="text-xl font-black">{search ? `نتایج «${search}»` : "همه محصولات"}</h2><p className="mt-1 text-xs text-[#737373]">{totalProducts.toLocaleString("fa-IR")} محصول پیدا شد · صفحه {page.toLocaleString("fa-IR")} از {Math.max(1, Math.ceil(totalProducts / pageSize)).toLocaleString("fa-IR")}</p></div>
              <div className="flex flex-wrap items-center gap-3">
                <form action="/products" method="get" className="flex items-center gap-2 text-xs">
                  {search && <input type="hidden" name="search" value={search} />}
                  {categoryId && <input type="hidden" name="categoryId" value={categoryId} />}
                  {brandId && <input type="hidden" name="brandId" value={brandId} />}
                  {minPrice !== undefined && <input type="hidden" name="minPrice" value={String(minPrice)} />}
                  {maxPrice !== undefined && <input type="hidden" name="maxPrice" value={String(maxPrice)} />}
                  <label htmlFor="product-sort" className="text-[#737373]">مرتب‌سازی:</label>
                  <select id="product-sort" name="sort" defaultValue={sort} className="max-w-40 rounded-xl border border-[#e5e5e5] bg-white px-3 py-2.5 font-bold text-[#333]">
                    <option value="newest">جدیدترین</option>
                    <option value="price-asc">ارزان‌ترین</option>
                    <option value="price-desc">گران‌ترین</option>
                  </select>
                  <button className="rounded-xl bg-[#171717] px-3 py-2.5 font-bold text-white">اعمال</button>
                </form>
                {(search || categoryId || brandId || minPrice !== undefined || maxPrice !== undefined || sort !== "newest") ? <Link href="/products" className="text-xs font-bold text-[#e11d48]">حذف فیلترها</Link> : null}
              </div>
            </div>
            {products.length ? (
              <>
              <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 xl:grid-cols-4">
                {products.map(product => (
                  <Link key={product.id} href={`/products/${product.slug}`} className="product-card min-w-0 overflow-hidden rounded-3xl border border-[#e7e7e7] bg-white">
                    <div className="relative aspect-[4/4.7] overflow-hidden bg-[#f4f4f5]">
                      {product.images[0]?.url ? <img src={product.images[0].url} alt={product.images[0].altText || product.name} className="h-full w-full object-cover transition duration-500 hover:scale-105" /> : <div className="flex h-full items-center justify-center text-xs text-[#8a8a8a]">تصویر محصول</div>}
                      {product.stock <= 3 ? <span className="absolute right-3 top-3 rounded-full bg-white/90 px-3 py-1.5 text-[10px] font-bold text-[#e11d48]">تعداد محدود</span> : null}
                      {product.compareAtPrice && Number(product.compareAtPrice) > Number(product.price) ? <span className="absolute left-3 top-3 rounded-full bg-[#e11d48] px-3 py-1.5 text-[10px] font-bold text-white">پیشنهاد ویژه</span> : null}
                    </div>
                    <div className="p-3 sm:p-5"><p className="text-[11px] text-[#8a8a8a]">{product.category.name}</p>{product.brand ? <p className="mt-1 text-[11px] text-[#8a8a8a]">{product.brand.name}</p> : null}<h3 className="mt-2 line-clamp-2 min-h-12 break-words text-sm font-bold leading-6 text-[#262626]">{product.name}</h3><div className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1"><p className="text-sm font-black text-[#171717]">{Number(product.price).toLocaleString("fa-IR")} <span className="text-[10px] font-medium text-[#737373]">تومان</span></p>{product.compareAtPrice && Number(product.compareAtPrice) > Number(product.price) ? <del className="text-[11px] text-[#a3a3a3]">{Number(product.compareAtPrice).toLocaleString("fa-IR")}</del> : null}</div></div>
                  </Link>
                ))}
              </div>
              {totalProducts > pageSize ? (
                <nav aria-label="صفحه‌بندی محصولات" className="mt-8 flex flex-wrap items-center justify-center gap-2">
                  {page > 1 ? <Link rel="prev" href={productsUrl(categoryId, brandId, page - 1)} className="rounded-xl border border-[#e5e5e5] bg-white px-4 py-2.5 text-sm font-bold hover:border-[#171717]">صفحه قبل</Link> : null}
                  <span className="px-3 text-xs text-[#737373]">صفحه {page.toLocaleString("fa-IR")} از {Math.ceil(totalProducts / pageSize).toLocaleString("fa-IR")}</span>
                  {page < Math.ceil(totalProducts / pageSize) ? <Link rel="next" href={productsUrl(categoryId, brandId, page + 1)} className="rounded-xl border border-[#e5e5e5] bg-white px-4 py-2.5 text-sm font-bold hover:border-[#171717]">صفحه بعد</Link> : null}
                </nav>
              ) : null}
              </>
            ) : (
              <div className="rounded-3xl border border-dashed border-[#e5e5e5] bg-white px-6 py-16 text-center">
                <span className="text-4xl text-[#aab2a8]">⌕</span><h3 className="mt-4 font-black">محصولی پیدا نشد</h3><p className="mt-2 text-sm text-[#737373]">عبارت جستجو یا فیلترها را تغییر بده و دوباره امتحان کن.</p><Link href="/products" className="mt-5 inline-flex rounded-full bg-[#171717] px-6 py-3 text-xs font-bold text-white">نمایش همه محصولات</Link>
              </div>
            )}
          </section>
        </div>
      </div>
      <SiteFooter />
    </main>
  );
}
