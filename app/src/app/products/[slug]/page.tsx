import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import AddToCart from "./add-to-cart";
import SiteNavigation from "@/components/site/site-navigation";
import SiteFooter from "@/components/site/site-footer";

type Props = { params: Promise<{ slug: string }> };

async function getProduct(slug: string) {
  return prisma.product.findFirst({
    where: {
      slug,
      status: "APPROVED",
      stock: { gt: 0 },
      seller: { status: "APPROVED", user: { status: "ACTIVE" } },
      category: { isActive: true },
    },
    include: {
      category: true,
      brand: true,
      images: { orderBy: { sortOrder: "asc" } },
      seller: { select: { storeName: true } },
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
    `خرید ${product.name} از فروشگاه Erikmarket. مشاهده قیمت و مشخصات محصول.`;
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
      siteName: "Erikmarket",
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
    <main dir="rtl" className="min-h-screen bg-[#faf9f6] px-5 py-8 text-[#20251f]">
      <div className="mx-auto max-w-6xl">
        <Link href="/products" className="text-sm text-gray-500">بازگشت به فروشگاه</Link>
        <div className="mt-8 grid gap-8 md:grid-cols-2">
          <div className="overflow-hidden rounded-2xl bg-white">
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
            <h1 className="mt-3 text-3xl font-black">{product.name}</h1>
            <p className="mt-4 text-2xl font-black text-[var(--site-primary)]">
              {Number(product.price).toLocaleString("fa-IR")} تومان
            </p>
            <p className="mt-3 text-sm text-gray-600">موجودی: {product.stock} عدد</p>
            <p className="mt-2 text-sm text-gray-600">فروشنده: {product.seller.storeName}</p>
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
                    <div key={item.id} className="flex justify-between rounded-lg bg-white p-3 text-sm">
                      <span className="text-gray-500">{item.attribute.name}</span>
                      <span className="font-medium">{item.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-8">
              <AddToCart product={{ id: product.id, name: product.name, slug: product.slug, price: Number(product.price), image: product.images[0]?.url || "" }} />
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
