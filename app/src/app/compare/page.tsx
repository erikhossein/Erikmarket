import Link from "next/link";
import { prisma } from "@/lib/prisma";
import SiteNavigation from "@/components/site/site-navigation";
import SiteFooter from "@/components/site/site-footer";

type Props = { searchParams: Promise<{ products?: string | string[] }> };

export const metadata = {
  title: "مقایسه محصولات",
  description: "مشخصات، قیمت و ویژگی محصولات منتخب را در Eriksport کنار هم مقایسه کنید.",
  robots: { index: false, follow: true },
};

export default async function ComparePage({ searchParams }: Props) {
  const params = await searchParams;
  const raw = typeof params.products === "string" ? params.products : Array.isArray(params.products) ? params.products.join(",") : "";
  const requested = [...new Set(raw.split(",").map((slug) => slug.trim()).filter((slug) => /^[a-zA-Z0-9_-]{1,160}$/.test(slug)))].slice(0, 4);

  const found = requested.length ? await prisma.product.findMany({
    where: {
      slug: { in: requested },
      status: "APPROVED",
      stock: { gt: 0 },
      price: { gt: 0 },
      seller: { status: "APPROVED", user: { status: "ACTIVE" } },
      category: { isActive: true },
    },
    select: {
      id: true, name: true, slug: true, price: true, compareAtPrice: true,
      description: true, stock: true,
      category: { select: { name: true } },
      brand: { select: { name: true } },
      seller: { select: { storeName: true } },
      images: { where: { isPrimary: true }, take: 1, select: { url: true, altText: true } },
      attributeValues: { include: { attribute: { select: { name: true } } } },
    },
  }) : [];
  const products = requested.map((slug) => found.find((product) => product.slug === slug)).filter((product): product is (typeof found)[number] => Boolean(product));
  const attributeNames = [...new Set(products.flatMap((product) => product.attributeValues.map((item) => item.attribute.name)))];

  return (
    <main dir="rtl" className="min-h-screen bg-[#f7f7f7] text-[#171717]">
      <SiteNavigation />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black sm:text-3xl">مقایسه محصولات</h1>
            <p className="mt-2 text-sm text-gray-500">حداکثر چهار محصول را از نظر قیمت و مشخصات کنار هم ببینید.</p>
          </div>
          <Link href="/products" className="rounded-full bg-[#171717] px-5 py-3 text-sm font-bold text-white">بازگشت به فروشگاه</Link>
        </div>

        {products.length === 0 ? (
          <section className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center">
            <p className="font-bold">هنوز محصولی برای مقایسه انتخاب نشده است.</p>
            <p className="mt-2 text-sm text-gray-500">از صفحه هر محصول گزینه «افزودن به مقایسه» را انتخاب کنید.</p>
            <Link href="/products" className="mt-5 inline-flex rounded-full bg-[#171717] px-5 py-3 text-sm font-bold text-white">انتخاب محصولات</Link>
          </section>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <tbody>
                <tr className="border-b border-gray-100">
                  <th scope="row" className="w-36 bg-gray-50 p-4 text-right">محصول</th>
                  {products.map((product) => (
                    <td key={product.id} className="min-w-52 p-4 align-top">
                      {product.images[0] ? <img src={product.images[0].url} alt={product.images[0].altText || product.name} className="mb-3 h-36 w-full rounded-xl bg-gray-50 object-contain" /> : <div className="mb-3 flex h-36 items-center justify-center rounded-xl bg-gray-50 text-gray-400">بدون تصویر</div>}
                      <Link href={`/products/${product.slug}`} className="font-bold leading-7 hover:text-rose-700">{product.name}</Link>
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-gray-100"><th scope="row" className="bg-gray-50 p-4 text-right">قیمت</th>{products.map((p) => <td key={p.id} className="p-4 font-black">{Number(p.price).toLocaleString("fa-IR")} تومان</td>)}</tr>
                <tr className="border-b border-gray-100"><th scope="row" className="bg-gray-50 p-4 text-right">قیمت قبل</th>{products.map((p) => <td key={p.id} className="p-4">{p.compareAtPrice ? Number(p.compareAtPrice).toLocaleString("fa-IR") + " تومان" : "—"}</td>)}</tr>
                <tr className="border-b border-gray-100"><th scope="row" className="bg-gray-50 p-4 text-right">دسته‌بندی</th>{products.map((p) => <td key={p.id} className="p-4">{p.category.name}</td>)}</tr>
                <tr className="border-b border-gray-100"><th scope="row" className="bg-gray-50 p-4 text-right">برند</th>{products.map((p) => <td key={p.id} className="p-4">{p.brand?.name || "—"}</td>)}</tr>
                <tr className="border-b border-gray-100"><th scope="row" className="bg-gray-50 p-4 text-right">فروشنده</th>{products.map((p) => <td key={p.id} className="p-4">{p.seller.storeName}</td>)}</tr>
                <tr className="border-b border-gray-100"><th scope="row" className="bg-gray-50 p-4 text-right">موجودی</th>{products.map((p) => <td key={p.id} className="p-4">{p.stock.toLocaleString("fa-IR")} عدد</td>)}</tr>
                <tr className="border-b border-gray-100"><th scope="row" className="bg-gray-50 p-4 text-right">توضیحات</th>{products.map((p) => <td key={p.id} className="max-w-xs whitespace-pre-line p-4 leading-7 text-gray-600">{p.description || "—"}</td>)}</tr>
                {attributeNames.map((name) => <tr key={name} className="border-b border-gray-100"><th scope="row" className="bg-gray-50 p-4 text-right">{name}</th>{products.map((p) => <td key={p.id} className="p-4">{p.attributeValues.find((item) => item.attribute.name === name)?.value || "—"}</td>)}</tr>)}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <SiteFooter />
    </main>
  );
}
