import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readLimitedJsonObject } from "@/lib/read-limited-json.mjs";

export async function GET() {
  try {
    const session = await getSession();
    if (!session?.userId) return NextResponse.json({ error: "ابتدا وارد حساب کاربری شوید." }, { status: 401 });
    const tickets = await prisma.supportTicket.findMany({
      where: { userId: session.userId },
      select: { id: true, subject: true, status: true, createdAt: true, updatedAt: true, messages: { select: { id: true, body: true, isStaff: true, createdAt: true, author: { select: { name: true } } }, orderBy: { createdAt: "asc" }, take: 100 } },
      orderBy: { updatedAt: "desc" },
      take: 50,
    });
    return NextResponse.json({ tickets }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("ACCOUNT_SUPPORT_GET:", error);
    return NextResponse.json({ error: "دریافت درخواست‌های پشتیبانی ناموفق بود." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session?.userId) return NextResponse.json({ error: "ابتدا وارد حساب کاربری شوید." }, { status: 401 });
    const body = await readLimitedJsonObject(request, 8 * 1024);
    const subject = typeof body?.subject === "string" ? body.subject.trim() : "";
    const message = typeof body?.message === "string" ? body.message.trim() : "";
    if (subject.length < 4 || subject.length > 120 || message.length < 10 || message.length > 4000) {
      return NextResponse.json({ error: "عنوان باید ۴ تا ۱۲۰ و متن پیام ۱۰ تا ۴۰۰۰ نویسه باشد." }, { status: 400 });
    }
    const ticket = await prisma.$transaction(async (tx) => {
      const created = await tx.supportTicket.create({
        data: { userId: session.userId, subject, messages: { create: { authorId: session.userId, body: message, isStaff: false } } },
        select: { id: true, subject: true, status: true, createdAt: true },
      });
      const recipients = await tx.user.findMany({
        where: { role: { in: ["ADMIN", "SUPER_ADMIN"] }, status: "ACTIVE" },
        select: { id: true },
      });
      if (recipients.length) {
        await tx.notification.createMany({
          data: recipients.map((recipient) => ({
            userId: recipient.id,
            title: "درخواست پشتیبانی جدید",
            body: "درخواست «" + subject + "» توسط مشتری ثبت شد.",
            href: "/admin/support",
          })),
        });
      }
      return created;
    });
    return NextResponse.json({ success: true, ticket }, { status: 201 });
  } catch (error) {
    console.error("ACCOUNT_SUPPORT_POST:", error);
    return NextResponse.json({ error: "ثبت درخواست پشتیبانی ناموفق بود." }, { status: 500 });
  }
}
