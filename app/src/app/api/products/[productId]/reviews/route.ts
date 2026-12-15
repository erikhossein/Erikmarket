import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readLimitedJsonObject } from "@/lib/read-limited-json.mjs";

type Context = { params: Promise<{ productId: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    const { productId } = await params;
    const [reviews, aggregate] = await Promise.all([
      prisma.productReview.findMany({
        where: { productId },
        select: {
          id: true,
          rating: true,
          title: true,
          comment: true,
          sellerReply: true,
          sellerRepliedAt: true,
          createdAt: true,
          user: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.productReview.aggregate({
        where: { productId },
        _avg: { rating: true },
        _count: { _all: true },
      }),
    ]);

    return NextResponse.json({
      reviews,
      summary: {
        averageRating: aggregate._avg.rating ?? 0,
        totalReviews: aggregate._count._all,
      },
    }, { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } });
  } catch (error) {
    console.error("PRODUCT_REVIEWS_GET_ERROR:", error);
    return NextResponse.json({ error: "دریافت دیدگاه‌ها ناموفق بود." }, { status: 500 });
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "برای ثبت دیدگاه وارد حساب کاربری شوید." }, { status: 401 });
    }

    const { productId } = await params;
    const body = await readLimitedJsonObject(request, 8 * 1024);
    if (!body) {
      return NextResponse.json({ error: "اطلاعات ارسالی نامعتبر است." }, { status: 400 });
    }

    const rating = Number(body.rating);
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const comment = typeof body.comment === "string" ? body.comment.trim() : "";

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json({ error: "امتیاز باید بین ۱ تا ۵ باشد." }, { status: 400 });
    }
    if (title.length > 100 || comment.length < 10 || comment.length > 2000) {
      return NextResponse.json({ error: "عنوان حداکثر ۱۰۰ و متن دیدگاه باید بین ۱۰ تا ۲۰۰۰ نویسه باشد." }, { status: 400 });
    }

    const [product, purchase] = await Promise.all([
      prisma.product.findUnique({ where: { id: productId }, select: { id: true } }),
      prisma.order.findFirst({
        where: {
          userId: session.userId,
          status: "DELIVERED",
          items: { some: { productId } },
        },
        select: { id: true },
      }),
    ]);

    if (!product) {
      return NextResponse.json({ error: "محصول پیدا نشد." }, { status: 404 });
    }
    if (!purchase) {
      return NextResponse.json({ error: "ثبت دیدگاه فقط پس از تحویل محصول خریداری‌شده امکان‌پذیر است." }, { status: 403 });
    }

    const review = await prisma.productReview.create({
      data: {
        productId,
        userId: session.userId,
        rating,
        title: title || null,
        comment,
      },
      select: { id: true, rating: true, title: true, comment: true, createdAt: true },
    });

    return NextResponse.json({ success: true, review }, { status: 201 });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "برای این محصول قبلاً دیدگاه ثبت کرده‌اید." }, { status: 409 });
    }
    console.error("PRODUCT_REVIEWS_POST_ERROR:", error);
    return NextResponse.json({ error: "ثبت دیدگاه ناموفق بود." }, { status: 500 });
  }
}
