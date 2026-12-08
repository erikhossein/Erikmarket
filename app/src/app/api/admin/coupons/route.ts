import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getSession } from "@/lib/auth";

async function readCouponBody(request: Request): Promise<Record<string, unknown> | null> {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > 16 * 1024) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === "object" && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

export async function GET() {
  try {
    await requirePermission("finance.view");
    const coupons = await prisma.coupon.findMany({
      include: { _count: { select: { orders: true } } },
      orderBy: { createdAt: "desc" }
    });
    return NextResponse.json({ success: true, coupons }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch {
    return NextResponse.json({ success: false }, { status: 403 });
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("finance.manage");
    const session = await getSession();
    if (!session) throw new Error("UNAUTHORIZED");

    const body = await readCouponBody(request);
    if (!body) return NextResponse.json({ success: false, message: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    const code = String(body.code || "").trim().toUpperCase();
    const type = body.type;
    const value = Number(body.value);
    const usageLimit = body.usageLimit == null ? null : Number(body.usageLimit);

    if (!/^[A-Z0-9_-]{3,40}$/.test(code) ||
        !["PERCENTAGE", "FIXED"].includes(type) ||
        !Number.isFinite(value) || value <= 0 ||
        (type === "PERCENTAGE" && value > 100) ||
        (usageLimit !== null && (!Number.isInteger(usageLimit) || usageLimit < 1))) {
      return NextResponse.json({ success: false, message: "اطلاعات کوپن معتبر نیست" }, { status: 400 });
    }

    const coupon = await prisma.coupon.create({
      data: {
        code, type, value, usageLimit,
        startsAt: body.startsAt ? new Date(body.startsAt) : null,
        expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
        isActive: body.isActive !== false
      }
    });

    await prisma.adminLog.create({
      data: {
        actorId: session.userId,
        action: "COUPON_CREATED",
        targetType: "COUPON",
        targetId: coupon.id,
        details: { code }
      }
    });

    return NextResponse.json({ success: true, coupon });
  } catch {
    return NextResponse.json({ success: false, message: "ساخت کوپن ناموفق بود؛ کد تکراری نباشد" }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  try {
    await requirePermission("finance.manage");
    const session = await getSession();
    if (!session) throw new Error("UNAUTHORIZED");

    const body = await readCouponBody(request);
    if (!body) return NextResponse.json({ success: false, message: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    const id = String(body.id || "");
    if (!id) return NextResponse.json({ success: false }, { status: 400 });

    const data: any = {};
    if (typeof body.code === "string") data.code = body.code.trim().toUpperCase();
    if (body.type !== undefined) data.type = body.type;
    if (body.value !== undefined) data.value = Number(body.value);
    if (body.usageLimit !== undefined) data.usageLimit = body.usageLimit === null ? null : Number(body.usageLimit);
    if (body.startsAt !== undefined) data.startsAt = body.startsAt ? new Date(body.startsAt) : null;
    if (body.expiresAt !== undefined) data.expiresAt = body.expiresAt ? new Date(body.expiresAt) : null;
    if (typeof body.isActive === "boolean") data.isActive = body.isActive;

    const current = await prisma.coupon.findUnique({ where: { id } });
    if (!current) return NextResponse.json({ success: false, message: "کوپن پیدا نشد" }, { status: 404 });

    const type = data.type ?? current.type;
    const value = data.value ?? Number(current.value);
    if (!["PERCENTAGE", "FIXED"].includes(type) || !Number.isFinite(value) ||
        value <= 0 || (type === "PERCENTAGE" && value > 100) ||
        (data.usageLimit !== undefined && data.usageLimit !== null &&
        (!Number.isInteger(data.usageLimit) || data.usageLimit < 1))) {
      return NextResponse.json({ success: false, message: "مقادیر کوپن معتبر نیست" }, { status: 400 });
    }

    const coupon = await prisma.coupon.update({ where: { id }, data });
    await prisma.adminLog.create({
      data: {
        actorId: session.userId,
        action: "COUPON_UPDATED",
        targetType: "COUPON",
        targetId: id,
        details: { code: coupon.code }
      }
    });
    return NextResponse.json({ success: true, coupon });
  } catch {
    return NextResponse.json({ success: false, message: "ویرایش کوپن ناموفق بود" }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  try {
    await requirePermission("finance.manage");
    const session = await getSession();
    if (!session) throw new Error("UNAUTHORIZED");

    const body = await readCouponBody(request);
    if (!body) return NextResponse.json({ success: false, message: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    const id = String(body.id || "");
    const coupon = await prisma.coupon.findUnique({ where: { id } });
    if (!coupon) return NextResponse.json({ success: false, message: "کوپن پیدا نشد" }, { status: 404 });

    if (coupon.usedCount > 0) {
      return NextResponse.json({ success: false, message: "کوپن استفاده‌شده قابل حذف نیست؛ آن را غیرفعال کنید" }, { status: 409 });
    }

    await prisma.coupon.delete({ where: { id } });
    await prisma.adminLog.create({
      data: {
        actorId: session.userId,
        action: "COUPON_DELETED",
        targetType: "COUPON",
        targetId: id,
        details: { code: coupon.code }
      }
    });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ success: false, message: "حذف کوپن ناموفق بود" }, { status: 400 });
  }
}
