import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readLimitedJsonObject } from "@/lib/read-limited-json.mjs";

export async function GET() {
  try {
    const session = await getSession();
    if (!session?.userId) return NextResponse.json({ error: "ابتدا وارد حساب کاربری شوید." }, { status: 401 });
    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: session.userId },
        select: { id: true, title: true, body: true, href: true, readAt: true, createdAt: true },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      prisma.notification.count({ where: { userId: session.userId, readAt: null } }),
    ]);
    return NextResponse.json({ notifications, unreadCount }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("ACCOUNT_NOTIFICATIONS_GET:", error);
    return NextResponse.json({ error: "دریافت اعلان‌ها ناموفق بود." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await getSession();
    if (!session?.userId) return NextResponse.json({ error: "ابتدا وارد حساب کاربری شوید." }, { status: 401 });
    const body = await readLimitedJsonObject(request, 4 * 1024);
    const notificationId = typeof body?.notificationId === "string" ? body.notificationId : "";
    const markAll = body?.markAll === true;
    if (!notificationId && !markAll) return NextResponse.json({ error: "شناسه اعلان نامعتبر است." }, { status: 400 });
    const result = await prisma.notification.updateMany({
      where: { userId: session.userId, readAt: null, ...(markAll ? {} : { id: notificationId }) },
      data: { readAt: new Date() },
    });
    return NextResponse.json({ success: true, updated: result.count });
  } catch (error) {
    console.error("ACCOUNT_NOTIFICATIONS_PATCH:", error);
    return NextResponse.json({ error: "به‌روزرسانی اعلان ناموفق بود." }, { status: 500 });
  }
}
