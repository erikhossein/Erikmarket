import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";

type Props = { params: Promise<{ slug: string }> };

async function getCategory(slug: string) {
  const category = await prisma.category.findFirst({
    where: { slug, isActive: true },
    include: {
      children: { where: { isActive: true }, orderBy: { sortOrder: "asc" } },
      parent: { select: { id: true, name: true, slug: true, parentId: true } },
    },
  });
  if (!category) return null;

  const categoryIds = [category.id];
  let frontier = [category.id];
  for (let depth = 0; frontier.length > 0 && depth < 20; depth += 1) {
    const children = await prisma.category.findMany({
      where: { parentId: { in: frontier }, isActive: true },
      select: { id: true },
    });
    frontier = children.map(child => child.id).filter(id => !categoryIds.includes(id));
    categoryIds.push(...frontier);
  }

  const [products, ancestors] = await Promise.all([
    prisma.product.findMany({
      where: {
        categoryId: { in: categoryIds },
        status: "APPROVED",
        stock: { gt: 0 },
        seller: { status: "APPROVED", user: { status: "ACTIVE" } },
        category: { isActive: true },
      },
      include: { category: { select: { name: true } }, brand: true, images: { orderBy: { sortOrder: "asc" } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    (async () => {
      const result: { name: string; slug: string }[] = [];
      let parentId = category.parent?.id || null;
      for (let depth = 0; parentId && depth < 20; depth += 1) {
        const parent = await prisma.category.findFirst({
          where: { id: parentId, isActive: true },
          select: { id: true, name: true, slug: true, parentId: true },
        });
        if (!parent) break;
        result.unshift({ name: parent.name, slug: parent.slug });
        parentId = parent.parentId;
      }
      return result;
    })(),
  ]);

  return { ...category, products, ancestors };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategory(slug);
  if (!category) return { title: "دسته‌بندی پیدا نشد", robots: { index: false, follow: false } };
  const description = `مشاهده و خرید ${category.name} در Eriksport. محصولات منتخب فروشندگان تأییدشده را بررسی کنید.`;
  return {
    title: category.name,
    description,
    alternates: { canonical: `/categories/${category.slug}` },
    openGraph: {
      type: "website",
      title: `${category.name} | Eriksport`,
      description,
      url: `https://erikmarket.ir/categories/${category.slug}`,
      siteName: "Eriksport",
      locale: "fa_IR",
    },
  };
}

export default async function CategoryPage({ params }: Props) {
  const { slug } = await params;
  const category = await getCategory(slug);
  if (!category) notFound();

  return (
    <main dir="rtl" className="min-h-screen bg-[#faf9f6] px-5 py-8 text-[#20251f]">
      <div className="mx-auto max-w-7xl">
        <nav className="flex flex-wrap items-center gap-y-1 break-words text-sm text-gray-500">
          <Link href="/">صفحه اصلی</Link>
          <span className="mx-2">/</span>
          <Link href="/products">فروشگاه</Link>
          {category.ancestors.map(ancestor => <span key={ancestor.slug}><span className="mx-2">/</span><Link href={`/categories/${ancestor.slug}`} className="hover:underline">{ancestor.name}</Link></span>)}
        </nav>
        <header className="my-8 rounded-2xl border bg-white p-4 sm:p-6">
          <h1 className="break-words text-2xl font-black sm:text-3xl">{category.name}</h1>
          <p className="mt-3 text-gray-600">محصولات دسته‌بندی {category.name} در Eriksport</p>
        </header>
        {category.children.length > 0 && (
          <section className="mb-8">
            <h2 className="mb-4 text-lg font-bold">زیر دسته‌بندی‌ها</h2>
            <div className="flex flex-wrap gap-2">
              {category.children.map(child => <Link key={child.id} href={`/categories/${child.slug}`} className="rounded-full border bg-white px-4 py-2 text-sm">{child.name}</Link>)}
            </div>
          </section>
        )}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="min-w-0 break-words text-lg font-bold sm:text-xl">محصولات {category.name}</h2>
          <Link href={`/products?categoryId=${category.id}`} className="shrink-0 text-xs text-[var(--site-primary)] hover:underline sm:text-sm">مشاهده همه محصولات</Link>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
          {category.products.map(product => (
            <Link key={product.id} href={`/products/${product.slug}`} className="min-w-0 overflow-hidden rounded-2xl border bg-white">
              <div className="aspect-square bg-gray-100">
                {product.images[0]?.url ? <img src={product.images[0].url} alt={product.images[0].altText || product.name} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-sm text-gray-400">بدون تصویر</div>}
              </div>
              <div className="min-w-0 p-3 sm:p-4">
                <p className="text-xs text-gray-500">{product.category.name}</p>
                {product.brand && <p className="text-xs text-gray-500">{product.brand.name}</p>}
                <h3 className="mt-2 break-words font-bold">{product.name}</h3>
                <p className="mt-4 break-words text-sm font-black text-[var(--site-primary)] sm:text-base">{Number(product.price).toLocaleString("fa-IR")} تومان</p>
              </div>
            </Link>
          ))}
        </div>
        {category.products.length === 0 && <p className="py-16 text-center text-gray-500">در حال حاضر محصول فعالی در این دسته‌بندی موجود نیست.</p>}
      </div>
    </main>
  );
}
