import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";

const siteUrl = "https://erikmarket.ir";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();

  const [products, pages, brands, categories, stores] = await Promise.all([
    prisma.product.findMany({
      where: {
        status: "APPROVED",
        stock: { gt: 0 },
        seller: { status: "APPROVED", user: { status: "ACTIVE" } },
        category: { isActive: true },
      },
      select: {
        slug: true,
        updatedAt: true,
        images: {
          select: { url: true },
          orderBy: { sortOrder: "asc" },
          take: 1,
        },
      },
    }),
    prisma.sitePage.findMany({
      where: { status: "PUBLISHED" },
      select: { slug: true, updatedAt: true, publishedAt: true },
    }),
    prisma.brand.findMany({
      where: { isActive: true, products: { some: { status: "APPROVED", stock: { gt: 0 }, seller: { status: "APPROVED", user: { status: "ACTIVE" } }, category: { isActive: true } } } },
      select: { slug: true, updatedAt: true },
    }),
    prisma.category.findMany({
      where: { isActive: true, products: { some: { status: "APPROVED", stock: { gt: 0 }, seller: { status: "APPROVED", user: { status: "ACTIVE" } }, category: { isActive: true } } } },
      select: { slug: true, updatedAt: true },
    }),
    prisma.sellerProfile.findMany({
      where: { status: "APPROVED", user: { status: "ACTIVE" }, products: { some: { status: "APPROVED", stock: { gt: 0 }, category: { isActive: true } } } },
      select: { slug: true, updatedAt: true },
    }),
  ]);

  return [
    {
      url: siteUrl,
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: `${siteUrl}/products`,
      changeFrequency: "daily",
      priority: 0.9,
    },
    ...products.map((product) => ({
      url: `${siteUrl}/products/${product.slug}`,
      lastModified: product.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.8,
      ...(product.images[0]?.url ? { images: [product.images[0].url] } : {}),
    })),
    ...brands.map((brand) => ({
      url: `${siteUrl}/brands/${brand.slug}`,
      lastModified: brand.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...categories.map((category) => ({
      url: `${siteUrl}/categories/${category.slug}`,
      lastModified: category.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...stores.map((store) => ({
      url: siteUrl + "/stores/" + store.slug,
      lastModified: store.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
    ...pages.map((page) => ({
      url: `${siteUrl}/p/${page.slug}`,
      lastModified: page.publishedAt || page.updatedAt,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ];
}
