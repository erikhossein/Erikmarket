import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getSession } from "@/lib/auth";

export async function GET() {
  try {
    await requirePermission("content.manage");
    const pages = await prisma.sitePage.findMany({
      orderBy: { updatedAt: "desc" },
    });
    return NextResponse.json({ success: true, pages });
  } catch {
    return NextResponse.json({ success: false }, { status: 403 });
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("content.manage");
    const session = await getSession();
    if (!session) throw new Error("UNAUTHORIZED");

    const body = await request.json();
    const title = String(body.title || "").trim();
    const slug = String(body.slug || "").trim()
      .toLowerCase().replace(/[^a-z0-9-]/g, "-");

    if (!title || !slug) {
      return NextResponse.json(
        { success: false, message: "عنوان و آدرس صفحه الزامی است" },
        { status: 400 }
      );
    }

    const page = await prisma.sitePage.create({
      data: {
        title,
        slug,
        content: body.content ?? {},
        seoTitle: body.seoTitle || null,
        seoDescription: body.seoDescription || null,
        status: "DRAFT",
      },
    });

    await prisma.adminLog.create({
      data: {
        actorId: session.userId,
        action: "PAGE_CREATED",
        targetType: "SITE_PAGE",
        targetId: page.id,
        details: { title, slug },
      },
    });

    return NextResponse.json({ success: true, page });
  } catch {
    return NextResponse.json(
      { success: false, message: "ساخت صفحه ناموفق بود؛ احتمالاً آدرس تکراری است" },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    await requirePermission("content.manage");
    const session = await getSession();
    if (!session) throw new Error("UNAUTHORIZED");

    const body = await request.json();
    const id = String(body.id || "");
    if (!id) return NextResponse.json({ success: false }, { status: 400 });

    const data: any = {};
    for (const key of ["title", "slug", "seoTitle", "seoDescription"]) {
      if (typeof body[key] === "string") data[key] = body[key];
    }
    if (body.content !== undefined) data.content = body.content;

    if (body.action === "PUBLISH") {
      data.status = "PUBLISHED";
      data.publishedAt = new Date();
    } else if (body.action === "DRAFT") {
      data.status = "DRAFT";
      data.publishedAt = null;
    }

    const page = await prisma.sitePage.update({ where: { id }, data });

    await prisma.adminLog.create({
      data: {
        actorId: session.userId,
        action: body.action === "PUBLISH" ? "PAGE_PUBLISHED" :
          body.action === "DRAFT" ? "PAGE_UNPUBLISHED" : "PAGE_UPDATED",
        targetType: "SITE_PAGE",
        targetId: id,
        details: { title: page.title, status: page.status },
      },
    });

    return NextResponse.json({ success: true, page });
  } catch {
    return NextResponse.json(
      { success: false, message: "ویرایش صفحه ناموفق بود" },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    await requirePermission("content.manage");
    const session = await getSession();
    if (!session) throw new Error("UNAUTHORIZED");

    const body = await request.json();
    const id = String(body.id || "");
    if (!id) return NextResponse.json({ success: false }, { status: 400 });

    await prisma.sitePage.delete({ where: { id } });

    await prisma.adminLog.create({
      data: {
        actorId: session.userId,
        action: "PAGE_DELETED",
        targetType: "SITE_PAGE",
        targetId: id,
        details: {},
      },
    });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { success: false, message: "حذف صفحه ناموفق بود" },
      { status: 400 }
    );
  }
}
