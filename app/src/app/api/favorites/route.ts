import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readLimitedJsonObject } from "@/lib/read-limited-json.mjs";

export async function GET() {
  try {
    const session = await getSession();

    if (!session?.userId) {
      return NextResponse.json(
        { error: "لطفاً وارد حساب کاربری شوید." },
        { status: 401 }
      );
    }

    const favorites = await prisma.favorite.findMany({
      where: {
        userId: session.userId,
        product: {
          status: "APPROVED",
          stock: { gt: 0 },
          price: { gt: 0 },
          seller: { status: "APPROVED", user: { status: "ACTIVE" } },
          category: { isActive: true },
        },
      },
      select: {
        id: true,
        productId: true,
        createdAt: true,
        product: {
          select: {
            id: true,
            name: true,
            slug: true,
            price: true,
            images: {
              orderBy: { sortOrder: "asc" },
              take: 1,
              select: { url: true, altText: true },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return NextResponse.json({ favorites }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("FAVORITES_GET_ERROR:", error);
    return NextResponse.json(
      { error: "دریافت علاقه‌مندی‌ها ناموفق بود." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession();

    if (!session?.userId) {
      return NextResponse.json(
        { error: "لطفاً وارد حساب کاربری شوید." },
        { status: 401 }
      );
    }

    const body = await readLimitedJsonObject(request, 16 * 1024);
    if (!body) return NextResponse.json({ error: "اطلاعات درخواست نامعتبر است." }, { status: 400 });
    const productId = String(body.productId || "").trim();

    if (!productId) {
      return NextResponse.json(
        { error: "شناسه محصول الزامی است." },
        { status: 400 }
      );
    }

    const product = await prisma.product.findFirst({
      where: {
        id: productId,
        status: "APPROVED",
        stock: { gt: 0 },
        price: { gt: 0 },
        seller: { status: "APPROVED", user: { status: "ACTIVE" } },
        category: { isActive: true },
      },
      select: { id: true },
    });

    if (!product) {
      return NextResponse.json(
        { error: "محصول موردنظر پیدا نشد." },
        { status: 404 }
      );
    }

    const favorite = await prisma.favorite.upsert({
      where: {
        userId_productId: {
          userId: session.userId,
          productId,
        },
      },
      update: {},
      create: {
        userId: session.userId,
        productId,
      },
    });

    return NextResponse.json({ success: true, favorite });
  } catch (error) {
    console.error("FAVORITES_POST_ERROR:", error);
    return NextResponse.json(
      { error: "افزودن علاقه‌مندی ناموفق بود." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const session = await getSession();

    if (!session?.userId) {
      return NextResponse.json(
        { error: "لطفاً وارد حساب کاربری شوید." },
        { status: 401 }
      );
    }

    const body = await readLimitedJsonObject(request, 16 * 1024);
    if (!body) return NextResponse.json({ error: "اطلاعات درخواست نامعتبر است." }, { status: 400 });
    const productId = String(body.productId || "").trim();

    if (!productId) {
      return NextResponse.json(
        { error: "شناسه محصول الزامی است." },
        { status: 400 }
      );
    }

    await prisma.favorite.deleteMany({
      where: {
        userId: session.userId,
        productId,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("FAVORITES_DELETE_ERROR:", error);
    return NextResponse.json(
      { error: "حذف علاقه‌مندی ناموفق بود." },
      { status: 500 }
    );
  }
}
