import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readLimitedJsonObject } from "@/lib/read-limited-json.mjs";
import { buildSellerQuestionOwnershipWhere } from "@/lib/seller-feedback-scope.mjs";

async function getApprovedSeller() {
  const session = await getSession();
  if (!session?.userId) return { session: null, seller: null };
  const seller = await prisma.sellerProfile.findFirst({
    where: { userId: session.userId, status: "APPROVED", user: { status: "ACTIVE" } },
    select: { id: true },
  });
  return { session, seller };
}

export async function GET() {
  try {
    const { seller } = await getApprovedSeller();
    if (!seller) return NextResponse.json({ success: false, message: "دسترسی فروشنده تأییدشده لازم است." }, { status: 403 });

    const questions = await prisma.productQuestion.findMany({
      where: buildSellerQuestionOwnershipWhere(seller.id),
      select: {
        id: true, question: true, answer: true, answeredAt: true, createdAt: true,
        product: { select: { id: true, name: true, slug: true } },
        user: { select: { name: true } },
      },
      orderBy: [{ answeredAt: "asc" }, { createdAt: "desc" }],
      take: 200,
    });
    return NextResponse.json({
      success: true,
      questions,
      unansweredCount: questions.filter((question) => !question.answer).length,
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("SELLER_QUESTIONS_GET:", error);
    return NextResponse.json({ success: false, message: "دریافت پرسش‌های محصولات ناموفق بود." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const { seller } = await getApprovedSeller();
    if (!seller) return NextResponse.json({ success: false, message: "دسترسی فروشنده تأییدشده لازم است." }, { status: 403 });
    const body = await readLimitedJsonObject(request, 8 * 1024);
    const questionId = typeof body?.questionId === "string" ? body.questionId : "";
    const answer = typeof body?.answer === "string" ? body.answer.trim() : "";
    if (!questionId || answer.length < 2 || answer.length > 1500) {
      return NextResponse.json({ success: false, message: "پاسخ باید بین ۲ تا ۱۵۰۰ نویسه باشد." }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.productQuestion.findFirst({
        where: buildSellerQuestionOwnershipWhere(seller.id, questionId),
        select: { id: true, userId: true, answer: true, product: { select: { slug: true, name: true } } },
      });
      if (!existing) return { error: "پرسش متعلق به فروشگاه شما نیست یا پیدا نشد.", status: 404 as const };
      if (existing.answer) return { error: "این پرسش قبلاً پاسخ داده شده است.", status: 409 as const };

      const changed = await tx.productQuestion.updateMany({
        where: { ...buildSellerQuestionOwnershipWhere(seller.id, questionId), answer: null },
        data: { answer, answeredAt: new Date() },
      });
      if (changed.count !== 1) return { error: "پرسش هم‌زمان پاسخ داده شده است؛ فهرست را تازه‌سازی کنید.", status: 409 as const };

      await tx.notification.create({
        data: {
          userId: existing.userId,
          title: "پاسخ جدید درباره محصول",
          body: "فروشنده به پرسش شما درباره «" + existing.product.name + "» پاسخ داد.",
          href: "/products/" + existing.product.slug + "#questions",
        },
      });
      return { success: true };
    }, { isolationLevel: "Serializable" });

    if ("error" in result) return NextResponse.json({ success: false, message: result.error }, { status: result.status });
    return NextResponse.json({ success: true, message: "پاسخ شما ثبت و برای خریدار ارسال شد." });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2034") return NextResponse.json({ success: false, message: "پرسش هم‌زمان تغییر کرده است؛ فهرست را تازه‌سازی کنید." }, { status: 409 });
    console.error("SELLER_QUESTIONS_PATCH:", error);
    return NextResponse.json({ success: false, message: "ثبت پاسخ ناموفق بود." }, { status: 500 });
  }
}
