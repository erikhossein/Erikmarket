import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getSession } from "@/lib/auth";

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
  } catch {
    return NextResponse.json({ success: false }, { status: 403 });
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("appearance.manage");
    const session = await getSession();
    if (!session) throw new Error("UNAUTHORIZED");

    const body = await request.json();
    const name = String(body.name || "").trim();
    const location = String(body.location || "").trim();

    if (!name || !location) {
      return NextResponse.json(
        { success: false, message: "نام و محل منو الزامی است" },
        { status: 400 }
      );
    }

    const menu = await prisma.siteMenu.create({
      data: { name, location },
    });

    await prisma.adminLog.create({
      data: {
        actorId: session.userId,
        action: "MENU_CREATED",
        targetType: "SITE_MENU",
        targetId: menu.id,
        details: { name, location },
      },
    });

    return NextResponse.json({ success: true, menu });
  } catch {
    return NextResponse.json(
      { success: false, message: "ساخت منو ناموفق بود؛ احتمالاً محل آن تکراری است" },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    await requirePermission("appearance.manage");
    const session = await getSession();
    if (!session) throw new Error("UNAUTHORIZED");

    const body = await request.json();
    const menuId = String(body.menuId || "");
    const action = String(body.action || "");

    if (action === "ADD_ITEM") {
      const label = String(body.label || "").trim();
      const url = String(body.url || "").trim();
      if (!menuId || !label || !url) {
        return NextResponse.json({ success: false }, { status: 400 });
      }

      const item = await prisma.siteMenuItem.create({
        data: {
          menuId,
          label,
          url,
          parentId: body.parentId || null,
          sortOrder: Number(body.sortOrder || 0),
          target: body.target === "_blank" ? "_blank" : "_self",
        },
      });

      await prisma.adminLog.create({
        data: {
          actorId: session.userId,
          action: "MENU_ITEM_ADDED",
          targetType: "SITE_MENU_ITEM",
          targetId: item.id,
          details: { menuId, label, url },
        },
      });

      return NextResponse.json({ success: true, item });
    }

    if (action === "UPDATE_ITEM") {
      const itemId = String(body.itemId || "");
      const data: any = {};
      for (const key of ["label", "url", "target"]) {
        if (typeof body[key] === "string") data[key] = body[key];
      }
      if (body.sortOrder !== undefined) data.sortOrder = Number(body.sortOrder);
      if (body.parentId !== undefined) data.parentId = body.parentId || null;

      const item = await prisma.siteMenuItem.update({
        where: { id: itemId },
        data,
      });

      await prisma.adminLog.create({
        data: {
          actorId: session.userId,
          action: "MENU_ITEM_UPDATED",
          targetType: "SITE_MENU_ITEM",
          targetId: item.id,
          details: data,
        },
      });

      return NextResponse.json({ success: true, item });
    }

    if (action === "DELETE_ITEM") {
      const itemId = String(body.itemId || "");
      await prisma.siteMenuItem.delete({ where: { id: itemId } });

      await prisma.adminLog.create({
        data: {
          actorId: session.userId,
          action: "MENU_ITEM_DELETED",
          targetType: "SITE_MENU_ITEM",
          targetId: itemId,
          details: {},
        },
      });

      return NextResponse.json({ success: true });
    }

    return NextResponse.json(
      { success: false, message: "عملیات نامعتبر است" },
      { status: 400 }
    );
  } catch {
    return NextResponse.json(
      { success: false, message: "عملیات منو ناموفق بود" },
      { status: 400 }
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

    await prisma.siteMenu.delete({ where: { id } });

    await prisma.adminLog.create({
      data: {
        actorId: session.userId,
        action: "MENU_DELETED",
        targetType: "SITE_MENU",
        targetId: id,
        details: {},
      },
    });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ success: false }, { status: 400 });
  }
}
