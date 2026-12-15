import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getAdminApiErrorStatus } from "@/lib/admin-api-errors.mjs";

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const attributeTypes = ["TEXT", "NUMBER", "SELECT", "COLOR", "BOOLEAN"];

async function readCategoryBody(request: Request): Promise<any | null> {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > 64 * 1024) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === "object" && !Array.isArray(value)
      ? value as any
      : null;
  } catch {
    return null;
  }
}


async function createsCategoryCycle(parentId: string | null, categoryId?: string): Promise<boolean> {
  const visited = new Set<string>();
  let cursor = parentId;
  while (cursor) {
    if (cursor === categoryId || visited.has(cursor)) return true;
    visited.add(cursor);
    const parent = await prisma.category.findUnique({
      where: { id: cursor },
      select: { parentId: true }
    });
    if (!parent) return false;
    cursor = parent.parentId;
  }
  return false;
}

function validName(value: unknown): value is string {
  return typeof value === "string" && value.trim().length >= 2 && value.trim().length <= 80;
}

function validSlug(value: unknown): value is string {
  return typeof value === "string" && value.length <= 100 && slugPattern.test(value);
}

function validSortOrder(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 100000;
}

function validOptions(value: unknown): value is string[] {
  return Array.isArray(value) && value.length <= 200 &&
    value.every(option => typeof option === "string" && option.trim().length > 0 && option.length <= 120);
}

export async function GET() {
  try {
    await requirePermission("products.view");
    const categories = await prisma.category.findMany({
      include: {
        children: { orderBy: { sortOrder: "asc" } },
        attributes: { orderBy: { sortOrder: "asc" } },
        _count: { select: { products: true } }
      },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }]
    });
    return NextResponse.json({ success: true, categories }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("ADMIN_CATEGORIES_GET:", error);
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ success: false, error: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : "دریافت دسته‌بندی‌ها ناموفق بود" }, { status });
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requirePermission("products.manage");
    const body = await readCategoryBody(request);
    if (!body) {
      return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ success: false, error: "درخواست نامعتبر است" }, { status: 400 });
    }

    if (body.action === "CREATE_ATTRIBUTE") {
      const categoryId = typeof body.categoryId === "string" ? body.categoryId : "";
      const name = typeof body.name === "string" ? body.name.trim() : "";
      const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
      const type = typeof body.type === "string" ? body.type : "TEXT";
      const sortOrder = body.sortOrder === undefined ? 0 : Number(body.sortOrder);
      const options = body.options;
      if (!categoryId || !validName(name) || !validSlug(slug) || !attributeTypes.includes(type) ||
          !validSortOrder(sortOrder) || (options !== undefined && options !== null && !validOptions(options)) ||
          (type === "SELECT" && (!validOptions(options) || options.length === 0))) {
        return NextResponse.json({ success: false, error: "اطلاعات ویژگی نامعتبر است" }, { status: 400 });
      }
      const category = await prisma.category.findUnique({ where: { id: categoryId }, select: { id: true } });
      if (!category) return NextResponse.json({ success: false, error: "دسته‌بندی پیدا نشد" }, { status: 404 });
      const attribute = await prisma.$transaction(async tx => {
        const created = await tx.categoryAttribute.create({
          data: {
            categoryId, name, slug, type,
            isRequired: body.isRequired === true,
            options: options ?? undefined,
            sortOrder
          }
        });
        await tx.adminLog.create({
          data: { actorId: admin.id, action: "CATEGORY_ATTRIBUTE_CREATED", targetType: "CategoryAttribute", targetId: created.id, details: { categoryId, name, slug, type } }
        });
        return created;
      });
      return NextResponse.json({ success: true, attribute }, { status: 201 });
    }

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
    const parentId = typeof body.parentId === "string" && body.parentId ? body.parentId : null;
    const sortOrder = body.sortOrder === undefined ? 0 : Number(body.sortOrder);
    if (!validName(name) || !validSlug(slug) || !validSortOrder(sortOrder)) {
      return NextResponse.json({ success: false, error: "نام، نامک یا ترتیب دسته‌بندی نامعتبر است" }, { status: 400 });
    }
    if (parentId && !(await prisma.category.findUnique({ where: { id: parentId }, select: { id: true } }))) {
      return NextResponse.json({ success: false, error: "دسته‌بندی والد پیدا نشد" }, { status: 404 });
    }
    if (await createsCategoryCycle(parentId)) {
      return NextResponse.json({ success: false, error: "ساختار والد دسته‌بندی دارای چرخه است" }, { status: 409 });
    }
    const category = await prisma.$transaction(async tx => {
      const created = await tx.category.create({
        data: { name, slug, parentId, image: typeof body.image === "string" ? body.image.trim() || null : null, sortOrder, isActive: body.isActive !== false }
      });
      await tx.adminLog.create({
        data: { actorId: admin.id, action: "CATEGORY_CREATED", targetType: "Category", targetId: created.id, details: { name, slug, parentId } }
      });
      return created;
    });
    return NextResponse.json({ success: true, category }, { status: 201 });
  } catch (error) {
    console.error("ADMIN_CATEGORIES_POST:", error);
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ success: false, error: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "اجازه مدیریت دسته‌بندی را ندارید" : status === 409 ? "نامک تکراری یا تعارض ساختاری/هم‌زمان" : "ثبت دسته‌بندی انجام نشد" }, { status });
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requirePermission("products.manage");
    const body = await readCategoryBody(request);
    if (!body) {
      return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    }
    if (!body || typeof body !== "object" || Array.isArray(body) || typeof body.id !== "string" || !body.id) {
      return NextResponse.json({ success: false, error: "شناسه یا اطلاعات درخواست نامعتبر است" }, { status: 400 });
    }

    if (["UPDATE_ATTRIBUTE", "TOGGLE_ATTRIBUTE"].includes(body.action)) {
      const existing = await prisma.categoryAttribute.findUnique({ where: { id: body.id } });
      if (!existing) return NextResponse.json({ success: false, error: "ویژگی پیدا نشد" }, { status: 404 });
      let data;
      if (body.action === "TOGGLE_ATTRIBUTE") {
        if (typeof body.isActive !== "boolean") return NextResponse.json({ success: false, error: "وضعیت ویژگی نامعتبر است" }, { status: 400 });
        data = { isActive: body.isActive };
      } else {
        const name = typeof body.name === "string" ? body.name.trim() : "";
        const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
        const type = typeof body.type === "string" ? body.type : "";
        const sortOrder = body.sortOrder === undefined ? existing.sortOrder : Number(body.sortOrder);
        if (!validName(name) || !validSlug(slug) || !attributeTypes.includes(type) || !validSortOrder(sortOrder) ||
            (body.options !== undefined && body.options !== null && !validOptions(body.options)) ||
            (type === "SELECT" && (!validOptions(body.options) || body.options.length === 0)) ||
            typeof body.isRequired !== "boolean") {
          return NextResponse.json({ success: false, error: "اطلاعات ویژگی نامعتبر است" }, { status: 400 });
        }
        data = { name, slug, type, sortOrder, isRequired: body.isRequired, options: body.options ?? null };
      }
      const attribute = await prisma.$transaction(async tx => {
        const updated = await tx.categoryAttribute.update({ where: { id: body.id }, data });
        await tx.adminLog.create({
          data: { actorId: admin.id, action: body.action === "TOGGLE_ATTRIBUTE" ? "CATEGORY_ATTRIBUTE_STATUS_CHANGED" : "CATEGORY_ATTRIBUTE_UPDATED", targetType: "CategoryAttribute", targetId: body.id, details: { previous: { name: existing.name, slug: existing.slug, isActive: existing.isActive }, updated: data } }
        });
        return updated;
      });
      return NextResponse.json({ success: true, attribute });
    }

    const existing = await prisma.category.findUnique({ where: { id: body.id } });
    if (!existing) return NextResponse.json({ success: false, error: "دسته‌بندی پیدا نشد" }, { status: 404 });
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
    const parentId = typeof body.parentId === "string" && body.parentId ? body.parentId : null;
    const sortOrder = body.sortOrder === undefined ? existing.sortOrder : Number(body.sortOrder);
    if (!validName(name) || !validSlug(slug) || !validSortOrder(sortOrder) || typeof body.isActive !== "boolean") {
      return NextResponse.json({ success: false, error: "اطلاعات دسته‌بندی نامعتبر است" }, { status: 400 });
    }
    if (parentId === body.id) return NextResponse.json({ success: false, error: "دسته‌بندی نمی‌تواند والد خودش باشد" }, { status: 400 });
    if (parentId && !(await prisma.category.findUnique({ where: { id: parentId }, select: { id: true } }))) {
      return NextResponse.json({ success: false, error: "دسته‌بندی والد پیدا نشد" }, { status: 404 });
    }
    if (await createsCategoryCycle(parentId, body.id)) {
      return NextResponse.json({ success: false, error: "انتخاب این والد باعث ایجاد چرخه در دسته‌بندی‌ها می‌شود" }, { status: 409 });
    }
    const category = await prisma.$transaction(async tx => {
      const updated = await tx.category.update({
        where: { id: body.id },
        data: { name, slug, parentId, image: body.image === undefined ? existing.image : (typeof body.image === "string" ? body.image.trim() || null : null), sortOrder, isActive: body.isActive }
      });
      await tx.adminLog.create({
        data: { actorId: admin.id, action: "CATEGORY_UPDATED", targetType: "Category", targetId: body.id, details: { previous: { name: existing.name, slug: existing.slug, parentId: existing.parentId, isActive: existing.isActive }, updated: { name, slug, parentId, isActive: body.isActive } } }
      });
      return updated;
    });
    return NextResponse.json({ success: true, category });
  } catch (error) {
    console.error("ADMIN_CATEGORIES_PATCH:", error);
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ success: false, error: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "اجازه ویرایش دسته‌بندی را ندارید" : status === 404 ? "دسته‌بندی یا ویژگی پیدا نشد" : status === 409 ? "نامک تکراری یا تعارض ساختاری/هم‌زمان" : "ویرایش دسته‌بندی انجام نشد" }, { status });
  }
}

export async function DELETE(request: Request) {
  try {
    const admin = await requirePermission("products.manage");
    const body = await readCategoryBody(request);
    if (!body) {
      return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    }
    if (!body || typeof body !== "object" || typeof body.id !== "string" || !body.id) {
      return NextResponse.json({ success: false, error: "شناسه نامعتبر است" }, { status: 400 });
    }

    if (body.type === "ATTRIBUTE") {
      const existing = await prisma.categoryAttribute.findUnique({ where: { id: body.id }, select: { id: true, name: true, categoryId: true } });
      if (!existing) return NextResponse.json({ success: false, error: "ویژگی پیدا نشد" }, { status: 404 });
      await prisma.$transaction(async tx => {
        await tx.categoryAttribute.delete({ where: { id: body.id } });
        await tx.adminLog.create({ data: { actorId: admin.id, action: "CATEGORY_ATTRIBUTE_DELETED", targetType: "CategoryAttribute", targetId: body.id, details: { name: existing.name, categoryId: existing.categoryId } } });
      });
      return NextResponse.json({ success: true });
    }

    const [children, products, existing] = await Promise.all([
      prisma.category.count({ where: { parentId: body.id } }),
      prisma.product.count({ where: { categoryId: body.id } }),
      prisma.category.findUnique({ where: { id: body.id }, select: { id: true, name: true, slug: true } })
    ]);
    if (!existing) return NextResponse.json({ success: false, error: "دسته‌بندی پیدا نشد" }, { status: 404 });
    if (children || products) return NextResponse.json({ success: false, error: "ابتدا زیر‌دسته‌ها و محصولات این دسته را منتقل یا حذف کنید" }, { status: 409 });
    await prisma.$transaction(async tx => {
      await tx.category.delete({ where: { id: body.id } });
      await tx.adminLog.create({ data: { actorId: admin.id, action: "CATEGORY_DELETED", targetType: "Category", targetId: body.id, details: { name: existing.name, slug: existing.slug } } });
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("ADMIN_CATEGORIES_DELETE:", error);
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ success: false, error: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "اجازه حذف دسته‌بندی را ندارید" : status === 404 ? "دسته‌بندی یا ویژگی پیدا نشد" : status === 409 ? "دسته‌بندی دارای زیرمجموعه یا محصول مرتبط است" : "حذف دسته‌بندی انجام نشد" }, { status });
  }
}
