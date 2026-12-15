import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readLimitedJsonObject } from "@/lib/read-limited-json.mjs";

type Context = { params: Promise<{ productId: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    const { productId } = await params;
    const product = await prisma.product.findFirst({
      where: { id: productId, status: "APPROVED", seller: { status: "APPROVED", user: { status: "ACTIVE" } } },
      select: { id: true, sellerId: true },
    });
    if (!product) return NextResponse.json({ error: "محصول پیدا نشد." }, { status: 404 });
    const session = await getSession();
    const seller = session?.userId ? await prisma.sellerProfile.findFirst({
      where: { id: product.sellerId, userId: session.userId, status: "APPROVED", user: { status: "ACTIVE" } },
      select: { id: true },
    }) : null;
    const questions = await prisma.productQuestion.findMany({
      where: { productId },
      select: { id: true, question: true, answer: true, answeredAt: true, createdAt: true, user: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return NextResponse.json({ questions, canAnswer: Boolean(seller) }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("PRODUCT_QUESTIONS_GET:", error);
    return NextResponse.json({ error: "دریافت پرسش‌ها ناموفق بود." }, { status: 500 });
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const session = await getSession();
    if (!session?.userId) return NextResponse.json({ error: "برای ثبت پرسش وارد حساب کاربری شوید." }, { status: 401 });
    const body = await readLimitedJsonObject(request, 8 * 1024);
    const question = typeof body?.question === "string" ? body.question.trim() : "";
    if (question.length < 5 || question.length > 1000) return NextResponse.json({ error: "متن پرسش باید بین ۵ تا ۱۰۰۰ نویسه باشد." }, { status: 400 });
    const { productId } = await params;
    const product = await prisma.product.findFirst({
      where: { id: productId, status: "APPROVED", seller: { status: "APPROVED", user: { status: "ACTIVE" } } },
      select: { id: true, sellerId: true },
    });
    if (!product) return NextResponse.json({ error: "محصول پیدا نشد." }, { status: 404 });
    const created = await prisma.productQuestion.create({
      data: { productId, userId: session.userId, sellerId: product.sellerId, question },
      select: { id: true, question: true, createdAt: true },
    });
    return NextResponse.json({ success: true, question: created }, { status: 201 });
  } catch (error) {
    console.error("PRODUCT_QUESTIONS_POST:", error);
    return NextResponse.json({ error: "ثبت پرسش ناموفق بود." }, { status: 500 });
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const session = await getSession();
    if (!session?.userId) return NextResponse.json({ error: "ابتدا وارد حساب کاربری شوید." }, { status: 401 });
    const seller = await prisma.sellerProfile.findFirst({
      where: { userId: session.userId, status: "APPROVED", user: { status: "ACTIVE" } },
      select: { id: true },
    });
    if (!seller) return NextResponse.json({ error: "دسترسی فروشنده تأییدشده لازم است." }, { status: 403 });
    const body = await readLimitedJsonObject(request, 8 * 1024);
    const questionId = typeof body?.questionId === "string" ? body.questionId : "";
    const answer = typeof body?.answer === "string" ? body.answer.trim() : "";
    if (!questionId || answer.length < 2 || answer.length > 1500) return NextResponse.json({ error: "پاسخ باید بین ۲ تا ۱۵۰۰ نویسه باشد." }, { status: 400 });
    const { productId } = await params;
    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.productQuestion.findFirst({
        where: { id: questionId, productId, sellerId: seller.id },
        select: { id: true, userId: true, answer: true, product: { select: { slug: true, name: true } } },
      });
      if (!existing || existing.answer) return null;
      const changed = await tx.productQuestion.updateMany({
        where: { id: questionId, productId, sellerId: seller.id, answer: null },
        data: { answer, answeredAt: new Date() },
      });
      if (changed.count !== 1) return null;
      const question = await tx.productQuestion.findUniqueOrThrow({
        where: { id: questionId },
        select: { id: true, question: true, answer: true, answeredAt: true },
      });
      await tx.notification.create({
        data: { userId: existing.userId, title: "پاسخ جدید درباره محصول", body: "فروشنده به پرسش شما درباره «" + existing.product.name + "» پاسخ داد.", href: "/products/" + existing.product.slug + "#questions" },
      });
      return question;
    }, { isolationLevel: "Serializable" });
    if (!updated) return NextResponse.json({ error: "پرسش پیدا نشده، متعلق به فروشگاه شما نیست یا قبلاً پاسخ داده شده است." }, { status: 409 });
    return NextResponse.json({ success: true, question: updated });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2034") return NextResponse.json({ error: "پرسش هم‌زمان پاسخ داده شده است؛ دوباره فهرست را تازه‌سازی کنید." }, { status: 409 });
    console.error("PRODUCT_QUESTIONS_PATCH:", error);
    return NextResponse.json({ error: "ثبت پاسخ ناموفق بود." }, { status: 500 });
  }
}
