import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readLimitedJsonObject } from "@/lib/read-limited-json.mjs";

export async function GET() {
  try {
    const session = await getSession();
    if (!session?.userId) return NextResponse.json({ success: false, message: "ابتدا وارد حساب کاربری شوید." }, { status: 401 });

    const seller = await prisma.sellerProfile.findFirst({
      where: { userId: session.userId, status: "APPROVED", user: { status: "ACTIVE" } },
      select: { id: true },
    });
    if (!seller) return NextResponse.json({ success: false, message: "دسترسی فروشنده تأییدشده لازم است." }, { status: 403 });

    const requests = await prisma.returnRequest.findMany({
      where: { items: { some: { orderItem: { sellerId: seller.id } } } },
      select: {
        id: true,
        reason: true,
        description: true,
        status: true,
        adminNote: true,
        createdAt: true,
        updatedAt: true,
        order: { select: { orderNumber: true } },
        sellerNotes: { where: { sellerId: seller.id }, select: { note: true, updatedAt: true }, take: 1 },
        items: {
          where: { orderItem: { sellerId: seller.id } },
          select: {
            id: true,
            quantity: true,
            orderItem: { select: { productName: true, quantity: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return NextResponse.json({
      success: true,
      requests: requests.map((request) => ({
        id: request.id,
        reason: request.reason,
        description: request.description,
        status: request.status,
        adminNote: request.adminNote,
        sellerNote: request.sellerNotes[0]?.note ?? null,
        sellerNoteUpdatedAt: request.sellerNotes[0]?.updatedAt ?? null,
        createdAt: request.createdAt,
        updatedAt: request.updatedAt,
        orderNumber: request.order.orderNumber,
        items: request.items.map((item) => ({
          id: item.id,
          productName: item.orderItem.productName,
          quantity: item.quantity,
          purchasedQuantity: item.orderItem.quantity,
        })),
      })),
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("SELLER_RETURNS_GET:", error);
    return NextResponse.json({ success: false, message: "دریافت درخواست‌های مرجوعی ناموفق بود." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await getSession();
    if (!session?.userId) return NextResponse.json({ success: false, message: "ابتدا وارد حساب کاربری شوید." }, { status: 401 });
    const seller = await prisma.sellerProfile.findFirst({
      where: { userId: session.userId, status: "APPROVED", user: { status: "ACTIVE" } },
      select: { id: true },
    });
    if (!seller) return NextResponse.json({ success: false, message: "دسترسی فروشنده تأییدشده لازم است." }, { status: 403 });

    const body = await readLimitedJsonObject(request, 8 * 1024);
    const returnRequestId = typeof body?.returnRequestId === "string" ? body.returnRequestId.trim() : "";
    const note = typeof body?.note === "string" ? body.note.trim() : "";
    if (!returnRequestId || note.length < 5 || note.length > 2000) {
      return NextResponse.json({ success: false, message: "یادداشت باید بین ۵ تا ۲۰۰۰ نویسه باشد." }, { status: 400 });
    }

    const returnRequest = await prisma.returnRequest.findFirst({
      where: {
        id: returnRequestId,
        status: { in: ["PENDING", "APPROVED"] },
        items: { some: { orderItem: { sellerId: seller.id } } },
      },
      select: { id: true },
    });
    if (!returnRequest) {
      return NextResponse.json({ success: false, message: "درخواست مرجوعی فعال و متعلق به فروشگاه شما پیدا نشد." }, { status: 404 });
    }

    await prisma.sellerReturnNote.upsert({
      where: { returnRequestId_sellerId: { returnRequestId, sellerId: seller.id } },
      create: { returnRequestId, sellerId: seller.id, note },
      update: { note },
    });

    return NextResponse.json({ success: true, message: "توضیحات شما برای بررسی مدیریت ثبت شد." });
  } catch (error) {
    console.error("SELLER_RETURNS_PATCH:", error);
    return NextResponse.json({ success: false, message: "ثبت توضیحات مرجوعی ناموفق بود." }, { status: 500 });
  }
}
