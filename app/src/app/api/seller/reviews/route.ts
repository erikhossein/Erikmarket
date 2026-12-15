import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readLimitedJsonObject } from "@/lib/read-limited-json.mjs";
import { buildSellerReviewOwnershipWhere } from "@/lib/seller-feedback-scope.mjs";

async function getApprovedSeller() {
  const session = await getSession();
  if (!session?.userId) return null;
  return prisma.sellerProfile.findFirst({
    where: { userId: session.userId, status: "APPROVED", user: { status: "ACTIVE" } },
    select: { id: true },
  });
}

export async function GET() {
  try {
    const seller = await getApprovedSeller();
    if (!seller) return NextResponse.json({ success: false, message: "دسترسی فروشنده تأییدشده لازم است." }, { status: 403 });

    const reviews = await prisma.productReview.findMany({
      where: buildSellerReviewOwnershipWhere(seller.id),
      select: {
        id: true,
        rating: true,
        title: true,
        comment: true,
        sellerReply: true,
        sellerRepliedAt: true,
        createdAt: true,
        user: { select: { name: true } },
        product: { select: { id: true, name: true, slug: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    return NextResponse.json({
      success: true,
      reviews,
      unansweredCount: reviews.filter((review) => !review.sellerReply).length,
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("SELLER_REVIEWS_GET:", error);
    return NextResponse.json({ success: false, message: "دریافت دیدگاه‌ها ناموفق بود." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const seller = await getApprovedSeller();
    if (!seller) return NextResponse.json({ success: false, message: "دسترسی فروشنده تأییدشده لازم است." }, { status: 403 });
    const body = await readLimitedJsonObject(request, 8 * 1024);
    const reviewId = typeof body?.reviewId === "string" ? body.reviewId : "";
    const reply = typeof body?.reply === "string" ? body.reply.trim() : "";
    if (!reviewId || reply.length < 2 || reply.length > 1500) {
      return NextResponse.json({ success: false, message: "پاسخ باید بین ۲ تا ۱۵۰۰ نویسه باشد." }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.productReview.findFirst({
        where: buildSellerReviewOwnershipWhere(seller.id, reviewId),
        select: { id: true, userId: true, sellerReply: true, product: { select: { name: true, slug: true } } },
      });
      if (!existing) return { error: "این دیدگاه متعلق به محصولات فروشگاه شما نیست یا پیدا نشد.", status: 404 as const };
      if (existing.sellerReply) return { error: "برای این دیدگاه قبلاً پاسخ ثبت شده است.", status: 409 as const };

      const changed = await tx.productReview.updateMany({
        where: { ...buildSellerReviewOwnershipWhere(seller.id, reviewId), sellerReply: null },
        data: { sellerReply: reply, sellerRepliedAt: new Date() },
      });
      if (changed.count !== 1) return { error: "دیدگاه هم‌زمان پاسخ داده شده است؛ فهرست را تازه‌سازی کنید.", status: 409 as const };

      await tx.notification.create({
        data: {
          userId: existing.userId,
          title: "پاسخ فروشنده به دیدگاه شما",
          body: "فروشنده به دیدگاه شما درباره «" + existing.product.name + "» پاسخ داد.",
          href: "/products/" + existing.product.slug + "#reviews",
        },
      });
      return { success: true };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if ("error" in result) return NextResponse.json({ success: false, message: result.error }, { status: result.status });
    return NextResponse.json({ success: true, message: "پاسخ شما ثبت و برای خریدار ارسال شد." });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json({ success: false, message: "دیدگاه هم‌زمان تغییر کرده است؛ فهرست را تازه‌سازی کنید." }, { status: 409 });
    }
    console.error("SELLER_REVIEWS_PATCH:", error);
    return NextResponse.json({ success: false, message: "ثبت پاسخ ناموفق بود." }, { status: 500 });
  }
}
