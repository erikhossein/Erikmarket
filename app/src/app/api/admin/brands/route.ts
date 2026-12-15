import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getAdminApiErrorStatus } from "@/lib/admin-api-errors.mjs";


async function readRequestBody(request: Request): Promise<any | null> {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > 16384) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value as any : null;
  } catch { return null; }
}
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function validText(value: unknown, min: number, max: number): value is string {
  return typeof value === "string" && value.trim().length >= min && value.trim().length <= max;
}

export async function GET() {
  try {
    await requirePermission("products.view");
    const brands = await prisma.brand.findMany({
      include: { _count: { select: { products: true } } },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }]
    });
    return NextResponse.json({ success: true, brands });
  } catch (error) {
    console.error("ADMIN_BRANDS_GET:", error);
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ success: false, error: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : "دریافت برندها ناموفق بود" }, { status });
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requirePermission("products.manage");
    const body = await readRequestBody(request);
    if (!body) return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const logoUrl = typeof body.logoUrl === "string" ? body.logoUrl.trim() : "";
    const sortOrder = body.sortOrder === undefined ? 0 : Number(body.sortOrder);
    if (!validText(name, 2, 100) || !validText(slug, 2, 120) || !slugPattern.test(slug) ||
        !Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 100000 ||
        description.length > 1000 || logoUrl.length > 2048) {
      return NextResponse.json({ success: false, error: "اطلاعات برند نامعتبر است" }, { status: 400 });
    }
    const brand = await prisma.$transaction(async tx => {
      const created = await tx.brand.create({
        data: { name, slug, description: description || null, logoUrl: logoUrl || null, sortOrder, isActive: body.isActive !== false }
      });
      await tx.adminLog.create({
        data: { actorId: admin.id, action: "BRAND_CREATED", targetType: "Brand", targetId: created.id, details: { name, slug } }
      });
      return created;
    });
    return NextResponse.json({ success: true, brand }, { status: 201 });
  } catch (error) {
    console.error("ADMIN_BRANDS_POST:", error);
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ success: false, error: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "اجازه ثبت برند را ندارید" : status === 409 ? "نامک برند تکراری است یا عملیات هم‌زمان تداخل دارد" : "ثبت برند انجام نشد" }, { status });
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requirePermission("products.manage");
    const body = await readRequestBody(request);
    if (!body) return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    if (typeof body.id !== "string" || !body.id) {
      return NextResponse.json({ success: false, error: "شناسه برند نامعتبر است" }, { status: 400 });
    }
    const existing = await prisma.brand.findUnique({ where: { id: body.id } });
    if (!existing) return NextResponse.json({ success: false, error: "برند پیدا نشد" }, { status: 404 });
    if (body.action === "TOGGLE") {
      if (typeof body.isActive !== "boolean") return NextResponse.json({ success: false, error: "وضعیت نامعتبر است" }, { status: 400 });
      const updated = await prisma.$transaction(async tx => {
        const result = await tx.brand.update({ where: { id: body.id }, data: { isActive: body.isActive } });
        await tx.adminLog.create({ data: { actorId: admin.id, action: "BRAND_STATUS_CHANGED", targetType: "Brand", targetId: body.id, details: { previous: existing.isActive, isActive: body.isActive } } });
        return result;
      });
      return NextResponse.json({ success: true, brand: updated });
    }
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const logoUrl = typeof body.logoUrl === "string" ? body.logoUrl.trim() : "";
    const sortOrder = body.sortOrder === undefined ? existing.sortOrder : Number(body.sortOrder);
    if (!validText(name, 2, 100) || !validText(slug, 2, 120) || !slugPattern.test(slug) ||
        !Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 100000 ||
        description.length > 1000 || logoUrl.length > 2048 || typeof body.isActive !== "boolean") {
      return NextResponse.json({ success: false, error: "اطلاعات برند نامعتبر است" }, { status: 400 });
    }
    const updated = await prisma.$transaction(async tx => {
      const result = await tx.brand.update({
        where: { id: body.id },
        data: { name, slug, description: description || null, logoUrl: logoUrl || null, sortOrder, isActive: body.isActive }
      });
      await tx.adminLog.create({ data: { actorId: admin.id, action: "BRAND_UPDATED", targetType: "Brand", targetId: body.id, details: { previous: { name: existing.name, slug: existing.slug }, updated: { name, slug } } } });
      return result;
    });
    return NextResponse.json({ success: true, brand: updated });
  } catch (error) {
    console.error("ADMIN_BRANDS_PATCH:", error);
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ success: false, error: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "اجازه ویرایش برند را ندارید" : status === 404 ? "برند پیدا نشد" : status === 409 ? "نامک تکراری یا تعارض هم‌زمان" : "ویرایش برند انجام نشد" }, { status });
  }
}

export async function DELETE(request: Request) {
  try {
    const admin = await requirePermission("products.manage");
    const body = await readRequestBody(request);
    if (!body) return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    if (typeof body.id !== "string" || !body.id) {
      return NextResponse.json({ success: false, error: "شناسه برند نامعتبر است" }, { status: 400 });
    }
    const existing = await prisma.brand.findUnique({ where: { id: body.id }, select: { id: true, name: true, slug: true } });
    if (!existing) return NextResponse.json({ success: false, error: "برند پیدا نشد" }, { status: 404 });
    const productCount = await prisma.product.count({ where: { brandId: body.id } });
    if (productCount > 0) return NextResponse.json({ success: false, error: "ابتدا برند محصولات مرتبط را تغییر دهید" }, { status: 409 });
    await prisma.$transaction(async tx => {
      await tx.brand.delete({ where: { id: body.id } });
      await tx.adminLog.create({ data: { actorId: admin.id, action: "BRAND_DELETED", targetType: "Brand", targetId: body.id, details: { name: existing.name, slug: existing.slug } } });
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("ADMIN_BRANDS_DELETE:", error);
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ success: false, error: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "اجازه حذف برند را ندارید" : status === 404 ? "برند پیدا نشد" : status === 409 ? "برند دارای محصول مرتبط است یا عملیات تداخل دارد" : "حذف برند انجام نشد" }, { status });
  }
}
