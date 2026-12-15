import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getAdminApiErrorStatus } from "@/lib/admin-api-errors.mjs";
import { getSession } from "@/lib/auth";


async function readRequestBody(request: Request): Promise<any | null> {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > 65536) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value as any : null;
  } catch { return null; }
}
const MENU_LOCATIONS = new Set(["HEADER", "FOOTER", "MOBILE"]);
function isSafeMenuUrl(value: string) {
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch { return false; }
}

export async function GET() {
  try {
    await requirePermission("appearance.manage");
    const menus = await prisma.siteMenu.findMany({
      include: {
        items: { orderBy: { sortOrder: "asc" } },
      },
      orderBy: { name: "asc" },
    });
    return NextResponse.json({ success: true, menus });
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : "دریافت منوها ناموفق بود" }, { status });
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("appearance.manage");
    const session = await getSession();
    if (!session) throw new Error("UNAUTHORIZED");

    const body = await readRequestBody(request);
    if (!body) return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    const name = String(body.name || "").trim();
    const location = String(body.location || "").trim();

    if (!name || name.length > 80 || !MENU_LOCATIONS.has(location)) {
      return NextResponse.json(
        { success: false, message: "نام و محل منو الزامی است" },
        { status: 400 }
      );
    }

    const menu = await prisma.$transaction(async tx => {
      const created = await tx.siteMenu.create({ data: { name, location } });
      await tx.adminLog.create({
        data: {
          actorId: session.userId,
          action: "MENU_CREATED",
          targetType: "SITE_MENU",
          targetId: created.id,
          details: { name, location },
        },
      });
      return created;
    });

    return NextResponse.json({ success: true, menu });
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json(
      { success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "اجازه مدیریت منو را ندارید" : status === 409 ? "محل منو تکراری است" : "ساخت منو ناموفق بود" },
      { status }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    await requirePermission("appearance.manage");
    const session = await getSession();
    if (!session) throw new Error("UNAUTHORIZED");

    const body = await readRequestBody(request);
    if (!body) return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    const menuId = String(body.menuId || "");
    const action = String(body.action || "");

    if (action === "ADD_ITEM") {
      const label = String(body.label || "").trim();
      const url = String(body.url || "").trim();
      if (!menuId || !label || label.length > 100 || !url || url.length > 2048 || !isSafeMenuUrl(url)) {
        return NextResponse.json({ success: false }, { status: 400 });
      }

      const menu = await prisma.siteMenu.findUnique({ where: { id: menuId }, select: { id: true } });
      if (!menu) return NextResponse.json({ success: false, message: "منو پیدا نشد" }, { status: 404 });
      const parentId = body.parentId ? String(body.parentId) : null;
      if (parentId) {
        const parent = await prisma.siteMenuItem.findFirst({ where: { id: parentId, menuId, parentId: null } });
        if (!parent) return NextResponse.json({ success: false, message: "والد باید یک پیوند اصلی از همین منو باشد" }, { status: 400 });
      }
      const sortOrder = body.sortOrder === undefined ? 0 : Number(body.sortOrder);
      if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10000) {
        return NextResponse.json({ success: false, message: "ترتیب نمایش نامعتبر است" }, { status: 400 });
      }
      if (body.target !== undefined && body.target !== "_self" && body.target !== "_blank") {
        return NextResponse.json({ success: false, message: "نحوه باز شدن پیوند نامعتبر است" }, { status: 400 });
      }
      const item = await prisma.$transaction(async tx => {
        const created = await tx.siteMenuItem.create({
          data: { menuId, label, url, parentId, sortOrder, target: body.target || "_self" },
        });
        await tx.adminLog.create({
          data: {
            actorId: session.userId,
            action: "MENU_ITEM_ADDED",
            targetType: "SITE_MENU_ITEM",
            targetId: created.id,
            details: { menuId, label, url },
          },
        });
        return created;
      });

      return NextResponse.json({ success: true, item });
    }

    if (action === "UPDATE_ITEM") {
      const itemId = String(body.itemId || "");
      if (!menuId || !itemId) {
        return NextResponse.json({ success: false, message: "شناسه منو و پیوند الزامی است" }, { status: 400 });
      }
      const existing = await prisma.siteMenuItem.findFirst({ where: { id: itemId, menuId } });
      if (!existing) return NextResponse.json({ success: false, message: "پیوند متعلق به این منو نیست" }, { status: 404 });

      const data: { label?: string; url?: string; target?: string; sortOrder?: number; parentId?: string | null } = {};
      if (typeof body.label === "string") {
        const label = body.label.trim();
        if (!label || label.length > 100) return NextResponse.json({ success: false, message: "عنوان پیوند نامعتبر است" }, { status: 400 });
        data.label = label;
      }
      if (typeof body.url === "string") {
        const url = body.url.trim();
        if (!url || url.length > 2048 || !isSafeMenuUrl(url)) return NextResponse.json({ success: false, message: "نشانی پیوند باید یک مسیر داخلی یا آدرس HTTP/HTTPS معتبر باشد" }, { status: 400 });
        data.url = url;
      }
      if (typeof body.target === "string") {
        if (body.target !== "_self" && body.target !== "_blank") return NextResponse.json({ success: false }, { status: 400 });
        data.target = body.target;
      }
      if (body.sortOrder !== undefined) {
        const sortOrder = Number(body.sortOrder);
        if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10000) return NextResponse.json({ success: false }, { status: 400 });
        data.sortOrder = sortOrder;
      }
      if (body.parentId !== undefined) {
        const parentId = body.parentId ? String(body.parentId) : null;
        if (parentId === itemId) return NextResponse.json({ success: false, message: "یک پیوند نمی‌تواند والد خودش باشد" }, { status: 400 });
        if (parentId) {
          const parent = await prisma.siteMenuItem.findFirst({ where: { id: parentId, menuId, parentId: null } });
          if (!parent) return NextResponse.json({ success: false, message: "والد باید یک پیوند اصلی از همین منو باشد" }, { status: 400 });
        }
        data.parentId = parentId;
      }

      const item = await prisma.$transaction(async tx => {
        const updated = await tx.siteMenuItem.update({ where: { id: itemId }, data });
        await tx.adminLog.create({
          data: {
            actorId: session.userId,
            action: "MENU_ITEM_UPDATED",
            targetType: "SITE_MENU_ITEM",
            targetId: updated.id,
            details: data,
          },
        });
        return updated;
      });

      return NextResponse.json({ success: true, item });
    }

    if (action === "DELETE_ITEM") {
      const itemId = String(body.itemId || "");
      if (!menuId || !itemId) return NextResponse.json({ success: false }, { status: 400 });
      const existing = await prisma.siteMenuItem.findFirst({ where: { id: itemId, menuId } });
      if (!existing) return NextResponse.json({ success: false, message: "پیوند پیدا نشد" }, { status: 404 });
      await prisma.$transaction(async tx => {
        await tx.siteMenuItem.delete({ where: { id: itemId } });
        await tx.adminLog.create({
          data: {
            actorId: session.userId,
            action: "MENU_ITEM_DELETED",
            targetType: "SITE_MENU_ITEM",
            targetId: itemId,
            details: {},
          },
        });
      });

      return NextResponse.json({ success: true });
    }

    return NextResponse.json(
      { success: false, message: "عملیات نامعتبر است" },
      { status: 400 }
    );
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json(
      { success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "اجازه مدیریت منو را ندارید" : status === 404 ? "منو یا پیوند پیدا نشد" : status === 409 ? "عملیات با داده‌های موجود تداخل دارد" : "عملیات منو ناموفق بود" },
      { status }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    await requirePermission("appearance.manage");
    const session = await getSession();
    if (!session) throw new Error("UNAUTHORIZED");

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ success: false }, { status: 400 });

    await prisma.$transaction(async tx => {
      await tx.siteMenu.delete({ where: { id } });
      await tx.adminLog.create({
        data: {
          actorId: session.userId,
          action: "MENU_DELETED",
          targetType: "SITE_MENU",
          targetId: id,
          details: {},
        },
      });
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "اجازه حذف منو را ندارید" : status === 404 ? "منو پیدا نشد" : "حذف منو ناموفق بود" }, { status });
  }
}
