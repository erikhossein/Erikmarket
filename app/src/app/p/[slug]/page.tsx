import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import SiteNavigation from "@/components/site/site-navigation";

type Props = { params: Promise<{ slug: string }> };

async function getPage(slug: string) {
  return prisma.sitePage.findFirst({
    where: { slug, status: "PUBLISHED" },
  });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPage(slug);

  if (!page) {
    return { title: "صفحه پیدا نشد", robots: { index: false, follow: false } };
  }

  const description = page.seoDescription || `${page.title} در Erikmarket`;
  return {
    title: page.seoTitle || page.title,
    description,
    alternates: { canonical: `/p/${page.slug}` },
    openGraph: {
      type: "article",
      url: `https://erikmarket.ir/p/${page.slug}`,
      title: page.seoTitle || page.title,
      description,
      siteName: "Erikmarket",
      locale: "fa_IR",
    },
  };
}

export default async function PublicPage({ params }: Props) {
  const { slug } = await params;
  const page = await getPage(slug);

  if (!page) notFound();

  const content = page.content as any;
  const blocks = Array.isArray(content?.blocks) ? content.blocks : [];

  return (
    <main dir="rtl" className="min-h-screen bg-white text-gray-900">
      <SiteNavigation />
      <article className="mx-auto max-w-5xl space-y-8 px-5 py-12">
        <h1 className="text-3xl font-black">{page.title}</h1>

        {blocks.length === 0 && content?.body && (
          <p className="whitespace-pre-wrap leading-9">{content.body}</p>
        )}

        {blocks.map((block: any, index: number) => {
          let element = null;

          switch (block.type) {
            case "heading":
              element = <h2 className="text-2xl font-black">{block.title}</h2>;
              break;
            case "text":
              element = <p className="whitespace-pre-wrap leading-9">{block.content}</p>;
              break;
            case "image":
            case "banner":
              element = block.imageUrl ? (
                <img src={block.imageUrl} alt={block.title || page.title}
                  className="h-auto max-h-[600px] w-full rounded-2xl object-cover" />
              ) : null;
              break;
            case "button":
              element = (
                <Link href={block.linkUrl || "#"}
                  className="inline-block rounded-xl bg-gray-900 px-7 py-3 font-bold text-white">
                  {block.title || "مشاهده"}
                </Link>
              );
              break;
            case "products":
              element = (
                <section className="rounded-2xl border p-6 text-center">
                  <h2 className="text-xl font-bold">محصولات Erikmarket</h2>
                  <Link href="/products" className="mt-3 inline-block underline">
                    مشاهده محصولات
                  </Link>
                </section>
              );
              break;
            case "columns":
              element = (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-xl bg-gray-50 p-6 whitespace-pre-wrap">{block.content}</div>
                  <div className="rounded-xl bg-gray-50 p-6 whitespace-pre-wrap">{block.title}</div>
                </div>
              );
              break;
          }

          return element ? <div key={block.id || index}>{element}</div> : null;
        })}
      </article>
      <footer className="mt-12 bg-gray-900 p-8 text-center text-white">
        Erikmarket
      </footer>
    </main>
  );
}
