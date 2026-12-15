import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getSession } from "@/lib/auth";
import { getAdminApiErrorStatus } from "@/lib/admin-api-errors.mjs";


async function readRequestBody(request: Request): Promise<any | null> {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > 262144) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value as any : null;
  } catch { return null; }
}
const BLOCK_TYPES = new Set(["heading", "text", "image", "slider", "banner", "button", "products", "columns"]);
function normalizeSlug(value: unknown) {
  return String(value || "").trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120);
}
function isSafeContentUrl(value: unknown) {
  if (typeof value !== "string" || value.length > 2048) return false;
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  try { const url = new URL(value); return url.protocol === "https:" || url.protocol === "http:"; }
  catch { return false; }
}
function validatePageContent(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const content = value as { blocks?: unknown; body?: unknown };
  if (content.body !== undefined && typeof content.body !== "string") return false;
  if (typeof content.body === "string" && content.body.length > 100000) return false;
  if (content.blocks === undefined) return true;
  if (!Array.isArray(content.blocks) || content.blocks.length > 80) return false;
  return content.blocks.every((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
    const block = entry as Record<string, unknown>;
    if (typeof block.type !== "string" || !BLOCK_TYPES.has(block.type)) return false;
    for (const key of ["title", "content", "imageUrl", "linkUrl", "id"]) {
      if (block[key] !== undefined && (typeof block[key] !== "string" || block[key].length > 10000)) return false;
    }
    if ((block.type === "image" || block.type === "banner") && block.imageUrl && !isSafeContentUrl(block.imageUrl)) return false;
    if (block.type === "button" && block.linkUrl && !isSafeContentUrl(block.linkUrl)) return false;
    if (block.type === "slider" && typeof block.content === "string" && block.content.trim()) {
      const slides = block.content.split("\n").map(url => url.trim()).filter(Boolean);
      if (slides.length > 20 || slides.some(url => !isSafeContentUrl(url))) return false;
    }
    return true;
  });
}

export async function GET() {
  try {
    await requirePermission("content.view");
    const pages = await prisma.sitePage.findMany({
      orderBy: { updatedAt: "desc" },
    });
    return NextResponse.json({ success: true, pages });
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : "دریافت صفحات ناموفق بود" }, { status });
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("content.manage");
    const session = await getSession();
    if (!session) throw new Error("UNAUTHORIZED");

    const body = await readRequestBody(request);
      if (!body) return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    if (!body) return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    const title = String(body.title || "").trim();
    const slug = normalizeSlug(body.slug);

    if (!title || title.length > 180 || !slug || !validatePageContent(body.content ?? {})) {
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
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json(
      { success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : status === 409 ? "آدرس صفحه تکراری است" : "ساخت صفحه ناموفق بود" },
      { status }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    await requirePermission("content.manage");
    const session = await getSession();
    if (!session) throw new Error("UNAUTHORIZED");

    const body = await readRequestBody(request);
      if (!body) return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    if (!body) return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    const id = String(body.id || "");
    if (!id) return NextResponse.json({ success: false }, { status: 400 });

    const data: any = {};
    if (typeof body.title === "string") {
      const title = body.title.trim();
      if (!title || title.length > 180) return NextResponse.json({ success: false, message: "عنوان صفحه نامعتبر است" }, { status: 400 });
      data.title = title;
    }
    if (typeof body.slug === "string") {
      const slug = normalizeSlug(body.slug);
      if (!slug) return NextResponse.json({ success: false, message: "نشانی صفحه نامعتبر است" }, { status: 400 });
      data.slug = slug;
    }
    for (const key of ["seoTitle", "seoDescription"]) {
      if (typeof body[key] === "string") data[key] = body[key].slice(0, key === "seoTitle" ? 180 : 500);
    }
    if (body.content !== undefined) {
      if (!validatePageContent(body.content)) return NextResponse.json({ success: false, message: "ساختار محتوای صفحه نامعتبر است" }, { status: 400 });
      data.content = body.content;
    }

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
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json(
      { success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : status === 404 ? "صفحه پیدا نشد" : "ویرایش صفحه ناموفق بود" },
      { status }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    await requirePermission("content.manage");
    const session = await getSession();
    if (!session) throw new Error("UNAUTHORIZED");

    const body = await readRequestBody(request);
      if (!body) return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    if (!body) return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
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
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json(
      { success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : status === 404 ? "صفحه پیدا نشد" : "حذف صفحه ناموفق بود" },
      { status }
    );
  }
}
