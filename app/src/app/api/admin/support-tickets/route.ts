import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { readLimitedJsonObject } from "@/lib/read-limited-json.mjs";
import { getAdminApiErrorStatus } from "@/lib/admin-api-errors.mjs";

export async function GET(request: Request) {
  try {
    await requirePermission("customers.view");
    const params = new URL(request.url).searchParams;
    const status = params.get("status") || "";
    const allowed = ["OPEN", "WAITING_CUSTOMER", "RESOLVED", "CLOSED"];
    const tickets = await prisma.supportTicket.findMany({
      where: allowed.includes(status) ? { status: status as "OPEN" | "WAITING_CUSTOMER" | "RESOLVED" | "CLOSED" } : {},
      select: { id: true, subject: true, status: true, createdAt: true, updatedAt: true, user: { select: { id: true, name: true, email: true, phone: true } }, messages: { select: { id: true, body: true, isStaff: true, createdAt: true, author: { select: { name: true } } }, orderBy: { createdAt: "asc" }, take: 100 } },
      orderBy: { updatedAt: "asc" },
      take: 200,
    });
    return NextResponse.json({ tickets }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ error: status === 401 ? "ابتدا وارد حساب شوید." : "دسترسی غیرمجاز." }, { status });
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requirePermission("customers.manage");
    const body = await readLimitedJsonObject(request, 8 * 1024);
    const ticketId = typeof body?.ticketId === "string" ? body.ticketId : "";
    const message = typeof body?.message === "string" ? body.message.trim() : "";
    const status = typeof body?.status === "string" ? body.status : "WAITING_CUSTOMER";
    if (!ticketId || !["OPEN", "WAITING_CUSTOMER", "RESOLVED", "CLOSED"].includes(status) || (message && (message.length < 2 || message.length > 4000))) {
      return NextResponse.json({ error: "اطلاعات پاسخ یا وضعیت نامعتبر است." }, { status: 400 });
    }
    const updated = await prisma.$transaction(async (tx) => {
      const ticket = await tx.supportTicket.findUnique({ where: { id: ticketId }, select: { id: true, userId: true, subject: true, status: true } });
      if (!ticket) return false;
      if (message) {
        await tx.supportMessage.create({ data: { ticketId, authorId: admin.id, body: message, isStaff: true } });
        await tx.notification.create({ data: { userId: ticket.userId, title: "پاسخ جدید پشتیبانی", body: "برای درخواست «" + ticket.subject + "» پاسخ جدیدی ثبت شد.", href: "/account/support" } });
      }
      await tx.supportTicket.update({ where: { id: ticketId }, data: { status: status as "OPEN" | "WAITING_CUSTOMER" | "RESOLVED" | "CLOSED" } });
      if (!message && ticket.status !== status) {
        const statusLabels: Record<string, string> = {
          OPEN: "باز",
          WAITING_CUSTOMER: "منتظر پاسخ شما",
          RESOLVED: "پاسخ داده‌شده",
          CLOSED: "بسته‌شده",
        };
        await tx.notification.create({
          data: {
            userId: ticket.userId,
            title: "تغییر وضعیت درخواست پشتیبانی",
            body: "وضعیت درخواست «" + ticket.subject + "» به «" + (statusLabels[status] || status) + "» تغییر کرد.",
            href: "/account/support",
          },
        });
      }
      return true;
    });
    if (!updated) return NextResponse.json({ error: "درخواست پشتیبانی پیدا نشد." }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ error: status === 401 ? "ابتدا وارد حساب شوید." : status === 403 ? "دسترسی غیرمجاز." : "ثبت پاسخ ناموفق بود." }, { status });
  }
}
