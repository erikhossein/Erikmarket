import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search")?.trim() || "";
    const categoryId = searchParams.get("categoryId");

    const where: any = {
      status: "APPROVED",
      stock: { gt: 0 },
      seller: { status: "APPROVED", user: { status: "ACTIVE" } },
      category: { isActive: true },
    };

    if (categoryId) where.categoryId = categoryId;

    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
        { sku: { contains: search, mode: "insensitive" } },
      ];
    }

    const products = await prisma.product.findMany({
      where,
      include: {
        category: true,
        brand: true,
        images: true,
        seller: { select: { id: true, storeName: true } },
        attributeValues: { include: { attribute: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return NextResponse.json({ products });
  } catch (error) {
    console.error("STORE_PRODUCTS_ERROR:", error);
    return NextResponse.json(
      { error: "دریافت محصولات با مشکل مواجه شد." },
      { status: 500 }
    );
  }
}
