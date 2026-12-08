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
    openGraph: {
      type: "website",
      url: "https://erikmarket.ir/products",
      title: "فروشگاه Eriksport | خرید آرایشی، کفش و پوشاک",
      description: "محصولات متنوع آرایشی و بهداشتی، کفش و پوشاک را در Eriksport ببینید.",
      siteName: "Eriksport",
      locale: "fa_IR",
    },
  };
}

export default async function ProductsPage({ searchParams }: ProductsPageProps) {
  const params = await searchParams;
  const search = params.search?.trim() || "";
  const categoryId = params.categoryId || "";
  const brandId = params.brandId || "";

  const products = await prisma.product.findMany({
    where: {
      status: "APPROVED",
      stock: { gt: 0 },
      seller: { status: "APPROVED", user: { status: "ACTIVE" } },
      category: { isActive: true },
      ...(categoryId ? { categoryId } : {}),
      ...(brandId ? { brandId, brand: { isActive: true } } : {}),
      ...(search ? {
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { description: { contains: search, mode: "insensitive" } },
          { sku: { contains: search, mode: "insensitive" } },
        ],
      } : {}),
    },
    include: { category: true, brand: true, images: { orderBy: { sortOrder: "asc" } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const brands = await prisma.brand.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });

  const categories = await prisma.category.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
  });

  return (
    <main dir="rtl" className="min-h-screen bg-[#faf9f6] px-5 py-8 text-[#20251f]">
      <div className="mx-auto max-w-7xl">
        <Link href="/" className="text-sm text-gray-500">صفحه اصلی</Link>
        <h1 className="my-6 text-3xl font-black">فروشگاه Eriksport</h1>
        <form className="mb-6 flex gap-2">
          {categoryId && <input type="hidden" name="categoryId" value={categoryId} />}
          {brandId && <input type="hidden" name="brandId" value={brandId} />}
          <input name="search" defaultValue={search} placeholder="جستجوی محصول..." className="w-full rounded-xl border bg-white px-4 py-3" />
          <button className="rounded-xl bg-[var(--site-primary)] px-6 text-white">جستجو</button>
        </form>
        <div className="mb-8 flex flex-wrap gap-2">
          <Link href="/products" className="rounded-full border bg-white px-4 py-2 text-sm">همه محصولات</Link>
          {categories.map((category) => (
            <Link key={category.id} href={`/products?categoryId=${category.id}${brandId ? `&brandId=${brandId}` : ""}`} className={`rounded-full border px-4 py-2 text-sm ${categoryId === category.id ? "bg-[#263c32] text-white" : "bg-white"}`}>
              {category.name}
            </Link>
          ))}
        </div>
        <div className="mb-6 flex flex-wrap gap-2">
          <span className="py-2 text-sm font-bold">برندها:</span>
          <Link href="/products" className={`rounded-full border px-3 py-2 text-sm ${!brandId ? "bg-[#263c32] text-white" : "bg-white"}`}>همه برندها</Link>
          {brands.map(brand => <Link key={brand.id} href={`/products?${categoryId ? `categoryId=${categoryId}&` : ""}brandId=${brand.id}`} className={`rounded-full border px-3 py-2 text-sm ${brandId === brand.id ? "bg-[#263c32] text-white" : "bg-white"}`}>{brand.name}</Link>)}
        </div>
        <p className="mb-5 text-sm text-gray-500">{products.length} محصول</p>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {products.map((product) => (
            <Link key={product.id} href={`/products/${product.slug}`} className="overflow-hidden rounded-2xl border bg-white">
              <div className="aspect-square bg-gray-100">
                {product.images[0]?.url ? (
                  <img src={product.images[0].url} alt={product.images[0].altText || product.name} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-gray-400">بدون تصویر</div>
                )}
              </div>
              <div className="p-4">
                <p className="text-xs text-gray-500">{product.category.name}</p>
                {product.brand && <p className="mt-1 text-xs text-gray-500">برند: <span className="font-medium">{product.brand.name}</span></p>}
                <h2 className="mt-2 font-bold">{product.name}</h2>
                <p className="mt-4 font-black text-[var(--site-primary)]">{Number(product.price).toLocaleString("fa-IR")} تومان</p>
              </div>
            </Link>
          ))}
        </div>
        {products.length === 0 && <p className="py-16 text-center text-gray-500">محصولی با این مشخصات پیدا نشد.</p>}
      </div>
    </main>
  );
}
