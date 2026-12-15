import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readLimitedJsonObject } from "@/lib/read-limited-json.mjs";

type Context = { params: Promise<{ ticketId: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    const session = await getSession();
    if (!session?.userId) return NextResponse.json({ error: "ابتدا وارد حساب کاربری شوید." }, { status: 401 });
    const body = await readLimitedJsonObject(request, 8 * 1024);
    const message = typeof body?.message === "string" ? body.message.trim() : "";
    if (message.length < 2 || message.length > 4000) return NextResponse.json({ error: "متن پیام باید بین ۲ تا ۴۰۰۰ نویسه باشد." }, { status: 400 });
    const { ticketId } = await params;
    const result = await prisma.$transaction(async (tx) => {
      const ticket = await tx.supportTicket.findFirst({ where: { id: ticketId, userId: session.userId }, select: { id: true, status: true, subject: true } });
      if (!ticket) return null;
      if (ticket.status === "CLOSED") throw new Error("TICKET_CLOSED");
      await tx.supportMessage.create({ data: { ticketId, authorId: session.userId, body: message, isStaff: false } });
      await tx.supportTicket.update({ where: { id: ticketId }, data: { status: "OPEN" } });
      const recipients = await tx.user.findMany({
        where: { role: { in: ["ADMIN", "SUPER_ADMIN"] }, status: "ACTIVE" },
        select: { id: true },
      });
      if (recipients.length) {
        await tx.notification.createMany({
          data: recipients.map((recipient) => ({
            userId: recipient.id,
            title: "پاسخ جدید مشتری در تیکت",
            body: "مشتری به درخواست «" + ticket.subject + "» پاسخ داده است.",
            href: "/admin/support",
          })),
        });
      }
      return { id: ticketId };
    });
    if (!result) return NextResponse.json({ error: "درخواست پشتیبانی پیدا نشد." }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Error && error.message === "TICKET_CLOSED") return NextResponse.json({ error: "این درخواست بسته شده است." }, { status: 409 });
    console.error("ACCOUNT_SUPPORT_MESSAGE:", error);
    return NextResponse.json({ error: "ارسال پیام ناموفق بود." }, { status: 500 });
  }
}
