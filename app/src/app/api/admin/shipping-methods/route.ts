import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getAdminApiErrorStatus } from "@/lib/admin-api-errors.mjs";

async function readShippingBody(request: Request): Promise<Record<string, unknown> | null> {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > 16 * 1024) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === "object" && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  } catch (error) {
    return null;
  }
}

export async function GET() {
  try {
    await requirePermission("orders.view");
    const methods = await prisma.shippingMethod.findMany({ orderBy: { sortOrder: "asc" } });
    return NextResponse.json({ methods }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ error: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : "دریافت روش‌های ارسال ناموفق بود" }, { status });
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requirePermission("orders.manage");
    const body = await readShippingBody(req);
    if (!body) return NextResponse.json({ error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    const name = String(body.name || "").trim();
    const code = String(body.code || "").trim().toUpperCase();
    const price = Number(body.price ?? 0);
    const estimatedDays = Number(body.estimatedDays ?? 3);
    const sortOrder = body.sortOrder === undefined ? 0 : Number(body.sortOrder);
    if (!name || name.length > 100 || !/^[A-Z0-9_-]{1,40}$/.test(code) ||
        !Number.isFinite(price) || price < 0 || !Number.isInteger(estimatedDays) || estimatedDays < 0 || estimatedDays > 365 ||
        !Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 100000 ||
        (body.isActive !== undefined && typeof body.isActive !== "boolean")) {
      return NextResponse.json({ error: "اطلاعات روش ارسال نامعتبر است" }, { status: 400 });
    }
    const method = await prisma.$transaction(async tx => {
      const created = await tx.shippingMethod.create({
        data: { name, code, price, estimatedDays, isActive: body.isActive !== false, sortOrder }
      });
      await tx.adminLog.create({ data: { actorId: admin.id, action: "SHIPPING_METHOD_CREATED", targetType: "ShippingMethod", targetId: created.id } });
      return created;
    });
    return NextResponse.json({ method });
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ error: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "اجازه مدیریت ارسال را ندارید" : status === 409 ? "کد روش ارسال تکراری است" : "خطا در ایجاد روش ارسال" }, { status });
  }
}

export async function PATCH(req: Request) {
  try {
    const admin = await requirePermission("orders.manage");
    const body = await readShippingBody(req);
    if (!body) return NextResponse.json({ error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    if (!body.id) return NextResponse.json({ error: "شناسه الزامی است" }, { status: 400 });
    const data: any = {};
    if (body.name !== undefined) data.name = String(body.name).trim();
    if (body.code !== undefined) data.code = String(body.code).trim().toUpperCase();
    if (body.price !== undefined) data.price = Number(body.price);
    if (body.estimatedDays !== undefined) data.estimatedDays = Number(body.estimatedDays);
    if (body.isActive !== undefined) data.isActive = Boolean(body.isActive);
    if (body.sortOrder !== undefined) data.sortOrder = Number(body.sortOrder);
    if ((data.name !== undefined && (!data.name || data.name.length > 100)) ||
        (data.code !== undefined && !/^[A-Z0-9_-]{1,40}$/.test(data.code)) ||
        (data.price !== undefined && (!Number.isFinite(data.price) || data.price < 0)) ||
        (data.estimatedDays !== undefined && (!Number.isInteger(data.estimatedDays) || data.estimatedDays < 0 || data.estimatedDays > 365)) ||
        (data.sortOrder !== undefined && (!Number.isInteger(data.sortOrder) || data.sortOrder < 0 || data.sortOrder > 100000)) ||
        (body.isActive !== undefined && typeof body.isActive !== "boolean")) {
      return NextResponse.json({ error: "اطلاعات روش ارسال نامعتبر است" }, { status: 400 });
    }
    const method = await prisma.$transaction(async tx => {
      const updated = await tx.shippingMethod.update({ where: { id: String(body.id) }, data });
      await tx.adminLog.create({ data: { actorId: admin.id, action: "SHIPPING_METHOD_UPDATED", targetType: "ShippingMethod", targetId: updated.id } });
      return updated;
    });
    return NextResponse.json({ method });
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ error: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "اجازه مدیریت ارسال را ندارید" : status === 404 ? "روش ارسال پیدا نشد" : status === 409 ? "کد روش ارسال تکراری یا عملیات هم‌زمان متداخل است" : "خطا در ویرایش روش ارسال" }, { status });
  }
}

export async function DELETE(req: Request) {
  try {
    const admin = await requirePermission("orders.manage");
    const body = await readShippingBody(req);
    if (!body) return NextResponse.json({ error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    if (!body.id) return NextResponse.json({ error: "شناسه الزامی است" }, { status: 400 });
    await prisma.$transaction(async tx => {
      await tx.shippingMethod.delete({ where: { id: String(body.id) } });
      await tx.adminLog.create({ data: { actorId: admin.id, action: "SHIPPING_METHOD_DELETED", targetType: "ShippingMethod", targetId: String(body.id) } });
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ error: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "اجازه مدیریت ارسال را ندارید" : status === 404 ? "روش ارسال پیدا نشد" : status === 409 ? "روش ارسال در سفارش‌ها استفاده شده یا عملیات تداخل دارد" : "خطا در حذف روش ارسال" }, { status });
  }
}
