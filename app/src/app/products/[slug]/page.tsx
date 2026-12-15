import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import AddToCart from "./add-to-cart";
import ProductReviews from "./product-reviews";
import ProductQuestions from "./product-questions";
import CompareButton from "./compare-button";
import FavoriteButton from "./favorite-button";
import RecentlyViewedTracker from "./recently-viewed-tracker";
import SiteNavigation from "@/components/site/site-navigation";
import SiteFooter from "@/components/site/site-footer";

type Props = { params: Promise<{ slug: string }> };

async function getProduct(slug: string) {
  return prisma.product.findFirst({
    where: {
      slug,
      status: "APPROVED",
      stock: { gt: 0 },
      price: { gt: 0 },
      seller: { status: "APPROVED", user: { status: "ACTIVE" } },
      category: { isActive: true },
    },
    include: {
      category: true,
      brand: true,
      images: { orderBy: { sortOrder: "asc" } },
      seller: { select: { storeName: true, slug: true } },
      attributeValues: { include: { attribute: true } },
    },
  });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);

  if (!product) {
    return {
      title: "محصول پیدا نشد",
      robots: { index: false, follow: false },
    };
  }

  const description =
    product.description?.replace(/\s+/g, " ").trim().slice(0, 160) ||
    `خرید ${product.name} از فروشگاه Eriksport. مشاهده قیمت و مشخصات محصول.`;
  const image = product.images[0]?.url;

  return {
    title: product.name,
    description,
    alternates: {
      canonical: `/products/${product.slug}`,
    },
    openGraph: {
      type: "website",
      title: product.name,
      description,
      url: `https://erikmarket.ir/products/${product.slug}`,
      siteName: "Eriksport",
      locale: "fa_IR",
      ...(image ? { images: [{ url: image, alt: product.name }] } : {}),
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title: product.name,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const product = await getProduct(slug);

  if (!product) notFound();

  return (
    <main dir="rtl" className="min-h-screen bg-[#ffffff] text-[#171717]">
      <SiteNavigation />
      <RecentlyViewedTracker productId={product.id} />
      <div className="px-4 py-8 sm:px-6 sm:py-12">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Product",
          name: product.name,
          description: product.description?.replace(/\s+/g, " ").trim().slice(0, 500) || undefined,
          image: product.images.map((image) => image.url),
          sku: product.sku || undefined,
          category: product.category.name,
          brand: product.brand ? { "@type": "Brand", name: product.brand.name } : undefined,
          manufacturer: undefined,
        }).replace(/</g, "\\u003c") }} />
        <div className="mx-auto max-w-7xl">
          <nav aria-label="مسیر صفحه" className="mb-4 text-xs text-[#737373]">
            <Link href="/" className="hover:underline">خانه</Link>
            <span className="mx-2" aria-hidden="true">/</span>
            <Link href="/products" className="hover:underline">فروشگاه</Link>
            <span className="mx-2" aria-hidden="true">/</span>
            <span aria-current="page" className="font-bold text-[#303030]">{product.name}</span>
          </nav>
          <Link href="/products" className="inline-flex rounded-full border border-[#e7e7e7] bg-white px-4 py-2 text-xs font-bold text-[#555555]">← بازگشت به فروشگاه</Link>
          <div className="mt-7 grid min-w-0 gap-6 overflow-hidden rounded-[2rem] border border-[#e7e7e7] bg-white p-3 sm:gap-8 sm:p-7 md:grid-cols-2">
            <div className="min-w-0 overflow-hidden rounded-3xl bg-[#f4f4f5]">
              {product.images.length > 0 ? (
                <div className="grid grid-cols-2 gap-2 p-2">
                  {product.images.map((image) => (
                    <img key={image.id} src={image.url} alt={image.altText || product.name} className="aspect-square w-full rounded-xl object-cover" />
                  ))}
                </div>
              ) : (
                <div className="flex aspect-square items-center justify-center text-gray-400">بدون تصویر</div>
              )}
            </div>
            <section>
              <p className="text-sm text-gray-500">{product.category.name}</p>
              {product.brand && <p className="mt-1 text-sm text-gray-500">برند: <Link href={`/brands/${product.brand.slug}`} className="font-medium text-[var(--site-primary)] hover:underline">{product.brand.name}</Link></p>}
              <h1 className="mt-3 break-words text-2xl font-black leading-relaxed text-[#171717] sm:text-4xl">{product.name}</h1>
              <div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <p className="text-2xl font-black text-[#171717]">
                  {Number(product.price).toLocaleString("fa-IR")} تومان
                </p>
                {product.compareAtPrice && Number(product.compareAtPrice) > Number(product.price) ? (
                  <>
                    <del className="text-sm text-[#a3a3a3]">{Number(product.compareAtPrice).toLocaleString("fa-IR")} تومان</del>
                    <span className="rounded-full bg-[#fff1f2] px-3 py-1 text-xs font-bold text-[#e11d48]">
                      {Math.round((1 - Number(product.price) / Number(product.compareAtPrice)) * 100).toLocaleString("fa-IR")}٪ تخفیف
                    </span>
                  </>
                ) : null}
              </div>
              <div className="mt-5 flex flex-wrap gap-3 text-xs text-[#666666]">
                <span className="rounded-full bg-[#f5f5f5] px-4 py-2">موجود در انبار: {product.stock} عدد</span>
                <Link href={`/stores/${product.seller.slug}`} className="rounded-full bg-[#f5f5f5] px-4 py-2 transition hover:bg-rose-50 hover:text-rose-700">فروشگاه: {product.seller.storeName}</Link>
              </div>

              {product.description && (
                <div className="mt-8 border-t pt-6 leading-8">
                  <h2 className="mb-3 text-lg font-bold">توضیحات محصول</h2>
                  <p className="whitespace-pre-line text-gray-700">{product.description}</p>
                </div>
              )}
              {product.attributeValues.length > 0 && (
                <div className="mt-6 border-t pt-5">
                  <h2 className="mb-3 font-bold">مشخصات محصول</h2>
                  <div className="space-y-2">
                    {product.attributeValues.map((item) => (
                      <div key={item.id} className="flex min-w-0 flex-wrap items-start justify-between gap-x-4 gap-y-1 rounded-lg bg-white p-3 text-sm">
                        <span className="text-gray-500">{item.attribute.name}</span>
                        <span className="min-w-0 max-w-full break-words text-left font-medium">{item.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="mt-8">
                <AddToCart product={{ id: product.id, name: product.name, slug: product.slug, price: Number(product.price), image: product.images[0]?.url || "", stock: product.stock }} />
                <FavoriteButton productId={product.id} />
                <CompareButton slug={product.slug} />
              </div>
            </section>
          </div>
        </div>
      </div>
      <ProductReviews productId={product.id} />
      <ProductQuestions productId={product.id} />
      <SiteFooter />
    </main>
  );
}
