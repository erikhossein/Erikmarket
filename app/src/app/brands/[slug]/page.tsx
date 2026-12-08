import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";

type Props = { params: Promise<{ slug: string }> };

async function getBrand(slug: string) {
  return prisma.brand.findFirst({
    where: { slug, isActive: true },
    include: {
      products: {
        where: {
          status: "APPROVED",
          stock: { gt: 0 },
          seller: { status: "APPROVED", user: { status: "ACTIVE" } },
          category: { isActive: true },
        },
        include: { category: true, images: { orderBy: { sortOrder: "asc" } } },
        orderBy: { createdAt: "desc" },
        take: 100,
      },
    },
  });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const brand = await getBrand(slug);
  if (!brand) return { title: "برند پیدا نشد", robots: { index: false, follow: false } };
  const description = brand.description?.trim().slice(0, 160) || `مشاهده و خرید محصولات برند ${brand.name} در Eriksport.`;
  return {
    title: `محصولات ${brand.name}`,
    description,
    alternates: { canonical: `/brands/${brand.slug}` },
    openGraph: { type: "website", title: `محصولات ${brand.name} | Eriksport`, description, url: `https://erikmarket.ir/brands/${brand.slug}`, siteName: "Eriksport", locale: "fa_IR", ...(brand.logoUrl ? { images: [{ url: brand.logoUrl, alt: brand.name }] } : {}) },
  };
}

export default async function BrandPage({ params }: Props) {
  const { slug } = await params;
  const brand = await getBrand(slug);
  if (!brand) notFound();

  return (
    <main dir="rtl" className="min-h-screen bg-[#faf9f6] px-5 py-8 text-[#20251f]">
      <div className="mx-auto max-w-7xl">
        <Link href="/products" className="text-sm text-gray-500">بازگشت به فروشگاه</Link>
        <header className="my-8 flex flex-wrap items-center gap-4 rounded-2xl border bg-white p-4 sm:gap-5 sm:p-6">
          {brand.logoUrl && <img src={brand.logoUrl} alt={brand.name} className="h-20 w-20 rounded-xl object-contain" />}
          <div className="min-w-0 flex-1">
            <h1 className="break-words text-2xl font-black sm:text-3xl">محصولات برند {brand.name}</h1>
            {brand.description && <p className="mt-3 max-w-3xl leading-7 text-gray-600">{brand.description}</p>}
            <p className="mt-2 text-sm text-gray-500">{brand.products.length} محصول</p>
          </div>
        </header>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
          {brand.products.map(product => (
            <Link key={product.id} href={`/products/${product.slug}`} className="min-w-0 overflow-hidden rounded-2xl border bg-white">
              <div className="aspect-square bg-gray-100">
                {product.images[0]?.url ? <img src={product.images[0].url} alt={product.images[0].altText || product.name} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-sm text-gray-400">بدون تصویر</div>}
              </div>
              <div className="min-w-0 p-3 sm:p-4">
                <p className="text-xs text-gray-500">{product.category.name}</p>
                <h2 className="mt-2 break-words font-bold">{product.name}</h2>
                <p className="mt-4 break-words text-sm font-black text-[var(--site-primary)] sm:text-base">{Number(product.price).toLocaleString("fa-IR")} تومان</p>
              </div>
            </Link>
          ))}
        </div>
        {brand.products.length === 0 && <p className="py-16 text-center text-gray-500">در حال حاضر محصول فعالی از این برند موجود نیست.</p>}
      </div>
    </main>
  );
}
