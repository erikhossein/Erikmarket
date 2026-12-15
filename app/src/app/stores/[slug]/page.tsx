import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import SiteNavigation from "@/components/site/site-navigation";
import SiteFooter from "@/components/site/site-footer";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> };
const PAGE_SIZE = 24;

function parsePage(value?: string) {
  const parsed = Number.parseInt(value || "1", 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? Math.min(parsed, 100000) : 1;
}

async function getStore(slug: string, page: number) {
  return prisma.sellerProfile.findFirst({
    where: { slug, status: "APPROVED", user: { status: "ACTIVE" } },
    select: {
      id: true,
      slug: true,
      storeName: true,
      description: true,
      createdAt: true,
      products: {
        where: {
          status: "APPROVED",
          stock: { gt: 0 },
          price: { gt: 0 },
          category: { isActive: true },
        },
        orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: {
          id: true,
          name: true,
          slug: true,
          price: true,
          compareAtPrice: true,
          images: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true, altText: true } },
          category: { select: { name: true } },
        },
      },
    },
  });
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const page = parsePage(query.page);
  const store = await getStore(slug, 1);
  if (!store) return { title: "فروشگاه پیدا نشد", robots: { index: false, follow: false } };
  const description = store.description?.replace(/\s+/g, " ").trim().slice(0, 160) ||
    `مشاهده محصولات و خرید از فروشگاه ${store.storeName} در Eriksport.`;
  return {
    title: store.storeName,
    description,
    alternates: { canonical: `/stores/${store.slug}` },
    ...(page > 1 ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      type: "website",
      title: store.storeName,
      description,
      url: `https://erikmarket.ir/stores/${store.slug}`,
      siteName: "Eriksport",
      locale: "fa_IR",
    },
  };
}

export default async function StorePage({ params, searchParams }: Props) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const page = parsePage(query.page);
  const store = await getStore(slug, page);
  if (!store) notFound();
  const totalProducts = await prisma.product.count({ where: { sellerId: store.id, status: "APPROVED", stock: { gt: 0 }, price: { gt: 0 }, category: { isActive: true } } });
  const totalPages = Math.max(1, Math.ceil(totalProducts / PAGE_SIZE));
  const pageHref = (nextPage: number) => nextPage === 1 ? `/stores/${store.slug}` : `/stores/${store.slug}?page=${nextPage}`;

  return (
    <main dir="rtl" className="min-h-screen bg-[#faf9f6] text-neutral-900">
      <SiteNavigation />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
        <nav aria-label="مسیر صفحه" className="mb-5 text-xs text-neutral-500">
          <Link href="/" className="hover:underline">خانه</Link>
          <span className="mx-2">/</span>
          <Link href="/products" className="hover:underline">فروشگاه</Link>
          <span className="mx-2">/</span>
          <span aria-current="page" className="font-bold text-neutral-800">{store.storeName}</span>
        </nav>

        <header className="overflow-hidden rounded-[2rem] border border-neutral-200 bg-white">
          <div className="h-2 bg-gradient-to-l from-rose-600 via-neutral-900 to-amber-400" />
          <div className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-9">
            <div className="flex min-w-0 items-center gap-4">
              <div className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-neutral-950 text-2xl font-black text-white">
                {store.storeName.trim().slice(0, 1)}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-emerald-700">فروشگاه تأییدشده Eriksport</p>
                <h1 className="mt-1 break-words text-2xl font-black sm:text-3xl">{store.storeName}</h1>
                <p className="mt-2 text-sm text-neutral-500">{totalProducts.toLocaleString("fa-IR")} محصول فعال</p>
              </div>
            </div>
            <Link href="/products" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-neutral-200 px-5 text-sm font-bold transition hover:border-neutral-900">
              مشاهده همه فروشگاه
            </Link>
          </div>
          {store.description && <p className="border-t border-neutral-100 px-6 py-5 text-sm leading-8 text-neutral-600 sm:px-9">{store.description}</p>}
        </header>

        <section className="mt-9">
          <div className="mb-5 flex items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-black">محصولات این فروشگاه</h2>
              <p className="mt-1 text-sm text-neutral-500">محصولات تأییدشده و موجود برای خرید</p>
            </div>
            <span className="text-xs text-neutral-500">{totalProducts.toLocaleString("fa-IR")} کالا</span>
          </div>

          {store.products.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-neutral-300 bg-white px-5 py-16 text-center">
              <p className="font-bold">این فروشگاه فعلاً محصول موجودی ندارد.</p>
              <Link href="/products" className="mt-4 inline-flex text-sm font-bold text-rose-600 hover:underline">بازگشت به فروشگاه اصلی</Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
              {store.products.map((product) => {
                const image = product.images[0];
                const discounted = product.compareAtPrice && Number(product.compareAtPrice) > Number(product.price);
                return (
                  <article key={product.id} className="group min-w-0 overflow-hidden rounded-2xl border border-neutral-200 bg-white transition hover:-translate-y-1 hover:shadow-lg">
                    <Link href={`/products/${product.slug}`} className="block">
                      <div className="aspect-square overflow-hidden bg-neutral-100">
                        {image ? <img src={image.url} alt={image.altText || product.name} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" /> :
                          <div className="flex h-full items-center justify-center text-xs text-neutral-400">بدون تصویر</div>}
                      </div>
                      <div className="p-3 sm:p-4">
                        <p className="text-[11px] text-neutral-400">{product.category.name}</p>
                        <h3 className="mt-2 line-clamp-2 min-h-10 text-sm font-bold leading-6 text-neutral-800">{product.name}</h3>
                        <div className="mt-3 flex flex-wrap items-baseline gap-2">
                          <span className="text-sm font-black text-neutral-950">{Number(product.price).toLocaleString("fa-IR")} تومان</span>
                          {discounted && <del className="text-[11px] text-neutral-400">{Number(product.compareAtPrice).toLocaleString("fa-IR")}</del>}
                        </div>
                      </div>
                    </Link>
                  </article>
                );
              })}
            </div>
          )}
          {totalPages > 1 && (
            <nav aria-label="صفحه‌بندی محصولات فروشگاه" className="mt-8 flex flex-wrap items-center justify-center gap-3">
              {page > 1 ? <Link rel="prev" href={pageHref(page - 1)} className="rounded-xl border border-neutral-200 bg-white px-5 py-3 text-sm font-bold hover:border-neutral-900">صفحه قبل</Link> : null}
              <span className="text-sm text-neutral-500">صفحه {page.toLocaleString("fa-IR")} از {totalPages.toLocaleString("fa-IR")}</span>
              {page < totalPages ? <Link rel="next" href={pageHref(page + 1)} className="rounded-xl border border-neutral-200 bg-white px-5 py-3 text-sm font-bold hover:border-neutral-900">صفحه بعد</Link> : null}
            </nav>
          )}
        </section>
      </div>
      <SiteFooter />
    </main>
  );
}
