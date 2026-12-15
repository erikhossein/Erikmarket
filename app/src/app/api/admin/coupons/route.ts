import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getSession } from "@/lib/auth";
import { getAdminApiErrorStatus } from "@/lib/admin-api-errors.mjs";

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

function isValidOptionalDate(value: unknown) {
  return value === undefined || value === null || value === "" ||
    (typeof value === "string" && Number.isFinite(new Date(value).getTime()));
}

function toOptionalDate(value: unknown): Date | null {
  return value === undefined || value === null || value === ""
    ? null
    : new Date(value as string);
}

export async function GET() {
  try {
    await requirePermission("finance.view");
    const coupons = await prisma.coupon.findMany({
      include: { _count: { select: { orders: true } } },
      orderBy: { createdAt: "desc" }
    });
    return NextResponse.json({ success: true, coupons }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : "دریافت کوپن‌ها ناموفق بود" }, { status });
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
    const value = body.value;
    const usageLimit = body.usageLimit == null ? null : body.usageLimit;

    if (!/^[A-Z0-9_-]{3,40}$/.test(code) ||
        (type !== "PERCENTAGE" && type !== "FIXED") ||
        typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > 9_999_999_999.99 ||
        Math.round(value * 100) !== value * 100 ||
        (type === "PERCENTAGE" && value > 100) ||
        (usageLimit !== null && (typeof usageLimit !== "number" || !Number.isInteger(usageLimit) || usageLimit < 1 || usageLimit > 2_147_483_647)) ||
        (body.isActive !== undefined && typeof body.isActive !== "boolean") ||
        !isValidOptionalDate(body.startsAt) || !isValidOptionalDate(body.expiresAt)) {
      return NextResponse.json({ success: false, message: "اطلاعات کوپن معتبر نیست" }, { status: 400 });
    }

    const startsAt = toOptionalDate(body.startsAt);
    const expiresAt = toOptionalDate(body.expiresAt);
    if (startsAt && expiresAt && startsAt > expiresAt) {
      return NextResponse.json({ success: false, message: "پایان اعتبار باید بعد از شروع اعتبار باشد" }, { status: 400 });
    }

    const coupon = await prisma.$transaction(async (tx) => {
      const created = await tx.coupon.create({
        data: {
          code, type, value, usageLimit, startsAt, expiresAt,
          isActive: body.isActive !== false
        }
      });
      await tx.adminLog.create({
        data: {
          actorId: session.userId,
          action: "COUPON_CREATED",
          targetType: "COUPON",
          targetId: created.id,
          details: { code }
        }
      });
      return created;
    });

    return NextResponse.json({ success: true, coupon });
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    const message = status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "اجازه ساخت کوپن را ندارید" : status === 409 ? "کد کوپن تکراری است یا عملیات هم‌زمان تداخل دارد" : "ساخت کوپن ناموفق بود";
    return NextResponse.json({ success: false, message }, { status });
  }
}

export async function PATCH(request: Request) {
  try {
    await requirePermission("finance.manage");
    const session = await getSession();
    if (!session) throw new Error("UNAUTHORIZED");

    const body = await readCouponBody(request);
    if (!body) return NextResponse.json({ success: false, message: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    const id = typeof body.id === "string" ? body.id.trim() : "";
    if (!id) return NextResponse.json({ success: false }, { status: 400 });

    const data: {
      code?: string;
      type?: "PERCENTAGE" | "FIXED";
      value?: number;
      usageLimit?: number | null;
      startsAt?: Date | null;
      expiresAt?: Date | null;
      isActive?: boolean;
    } = {};
    if (body.code !== undefined && typeof body.code !== "string") {
      return NextResponse.json({ success: false, message: "کد کوپن معتبر نیست" }, { status: 400 });
    }
    if (typeof body.code === "string") {
      const code = body.code.trim().toUpperCase();
      if (!/^[A-Z0-9_-]{3,40}$/.test(code)) {
        return NextResponse.json({ success: false, message: "کد کوپن معتبر نیست" }, { status: 400 });
      }
      data.code = code;
    }
    if (body.type !== undefined) {
      if (body.type !== "PERCENTAGE" && body.type !== "FIXED") {
        return NextResponse.json({ success: false, message: "نوع کوپن معتبر نیست" }, { status: 400 });
      }
      data.type = body.type;
    }
    if (body.value !== undefined) {
      const value = body.value;
      if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > 9_999_999_999.99 ||
          Math.round(value * 100) !== value * 100) {
        return NextResponse.json({ success: false, message: "مقدار تخفیف معتبر نیست" }, { status: 400 });
      }
      data.value = value;
    }
    if (body.usageLimit !== undefined) {
      const usageLimit = body.usageLimit;
      if (usageLimit !== null && (typeof usageLimit !== "number" || !Number.isInteger(usageLimit) || usageLimit < 1 || usageLimit > 2_147_483_647)) {
        return NextResponse.json({ success: false, message: "سقف استفاده معتبر نیست" }, { status: 400 });
      }
      data.usageLimit = usageLimit;
    }
    if (body.isActive !== undefined) {
      if (typeof body.isActive !== "boolean") {
        return NextResponse.json({ success: false, message: "وضعیت کوپن معتبر نیست" }, { status: 400 });
      }
      data.isActive = body.isActive;
    }
    if (!isValidOptionalDate(body.startsAt) || !isValidOptionalDate(body.expiresAt)) {
      return NextResponse.json({ success: false, message: "تاریخ اعتبار کوپن معتبر نیست" }, { status: 400 });
    }
    if (body.startsAt !== undefined) data.startsAt = toOptionalDate(body.startsAt);
    if (body.expiresAt !== undefined) data.expiresAt = toOptionalDate(body.expiresAt);
    if (Object.keys(data).length === 0) {
      return NextResponse.json({ success: false, message: "هیچ تغییری برای ذخیره ارسال نشده است" }, { status: 400 });
    }

    const coupon = await prisma.$transaction(async (tx) => {
      const current = await tx.coupon.findUnique({ where: { id } });
      if (!current) throw new Error("COUPON_NOT_FOUND");

      const type = data.type ?? current.type;
      const value = data.value ?? Number(current.value);
      const startsAt = data.startsAt !== undefined ? data.startsAt : current.startsAt;
      const expiresAt = data.expiresAt !== undefined ? data.expiresAt : current.expiresAt;
      if ((type !== "PERCENTAGE" && type !== "FIXED") || !Number.isFinite(value) ||
          value <= 0 || value > 9_999_999_999.99 ||
          Math.round(value * 100) !== value * 100 ||
          (type === "PERCENTAGE" && value > 100) ||
          (data.usageLimit !== undefined && data.usageLimit !== null &&
          (!Number.isInteger(data.usageLimit) || data.usageLimit < 1 || data.usageLimit > 2_147_483_647)) ||
          (startsAt && expiresAt && startsAt > expiresAt)) {
        throw new Error("INVALID_COUPON");
      }

      const updated = await tx.coupon.update({ where: { id }, data });
      await tx.adminLog.create({
        data: {
          actorId: session.userId,
          action: "COUPON_UPDATED",
          targetType: "COUPON",
          targetId: id,
          details: { code: updated.code }
        }
      });
      return updated;
    }, { isolationLevel: "Serializable" });
    return NextResponse.json({ success: true, coupon });
  } catch (error) {
    if (error instanceof Error && error.message === "COUPON_NOT_FOUND") {
      return NextResponse.json({ success: false, message: "کوپن پیدا نشد" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "INVALID_COUPON") {
      return NextResponse.json({ success: false, message: "مقادیر کوپن معتبر نیست" }, { status: 400 });
    }
    const status = getAdminApiErrorStatus(error);
    const message = status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "اجازه ویرایش کوپن را ندارید" : status === 409 ? "تغییر هم‌زمان رخ داده است؛ دوباره تلاش کنید" : "ویرایش کوپن ناموفق بود";
    return NextResponse.json({ success: false, message }, { status });
  }
}

export async function DELETE(request: Request) {
  try {
    await requirePermission("finance.manage");
    const session = await getSession();
    if (!session) throw new Error("UNAUTHORIZED");

    const body = await readCouponBody(request);
    if (!body) return NextResponse.json({ success: false, message: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    const id = typeof body.id === "string" ? body.id.trim() : "";
    if (!id) return NextResponse.json({ success: false, message: "شناسه کوپن معتبر نیست" }, { status: 400 });

    await prisma.$transaction(async (tx) => {
      const coupon = await tx.coupon.findUnique({ where: { id } });
      if (!coupon) throw new Error("COUPON_NOT_FOUND");
      if (coupon.usedCount > 0) throw new Error("COUPON_ALREADY_USED");
      const deleted = await tx.coupon.deleteMany({ where: { id, usedCount: 0 } });
      if (deleted.count !== 1) throw new Error("COUPON_ALREADY_USED");
      await tx.adminLog.create({
        data: {
          actorId: session.userId,
          action: "COUPON_DELETED",
          targetType: "COUPON",
          targetId: id,
          details: { code: coupon.code }
        }
      });
    }, { isolationLevel: "Serializable" });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Error && error.message === "COUPON_NOT_FOUND") {
      return NextResponse.json({ success: false, message: "کوپن پیدا نشد" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "COUPON_ALREADY_USED") {
      return NextResponse.json({ success: false, message: "کوپن استفاده‌شده قابل حذف نیست؛ آن را غیرفعال کنید" }, { status: 409 });
    }
    const status = getAdminApiErrorStatus(error);
    const message = status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "اجازه حذف کوپن را ندارید" : status === 409 ? "تغییر هم‌زمان رخ داده است؛ دوباره تلاش کنید" : "حذف کوپن ناموفق بود";
    return NextResponse.json({ success: false, message }, { status });
  }
}
