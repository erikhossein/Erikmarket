import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getSession } from "@/lib/auth";
import { getAdminApiErrorStatus } from "@/lib/admin-api-errors.mjs";


async function readRequestBody(request: Request): Promise<any | null> {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > 65536) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value as any : null;
  } catch { return null; }
}
const BANNER_POSITIONS = new Set(["HOME", "HOME_TOP", "HOME_MIDDLE", "HOME_BOTTOM", "CATEGORY"]);
function isSafeBannerUrl(value: string) {
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  try { const url = new URL(value); return url.protocol === "https:" || url.protocol === "http:"; }
  catch { return false; }
}

export async function GET() {
  try {
    await requirePermission("content.view");
    const banners = await prisma.siteBanner.findMany({
      orderBy: [{ position: "asc" }, { sortOrder: "asc" }, { createdAt: "desc" }]
    });
    return NextResponse.json({ success: true, banners });
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : "دریافت بنرها ناموفق بود" }, { status });
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("content.manage");
    const session = await getSession();
    if (!session) throw new Error("UNAUTHORIZED");

    const body = await readRequestBody(request);
    if (!body) return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    const action = String(body.action || (body.id ? "UPDATE" : "CREATE"));

    if (action === "CREATE" || action === "UPDATE") {
      const id = String(body.id || "");
      const title = String(body.title || "").trim();
      const imageUrl = String(body.imageUrl || "").trim();
      const position = String(body.position || "HOME");
      const sortOrder = Number(body.sortOrder || 0);

      if (!title || title.length > 150 || !imageUrl || imageUrl.length > 2048 || !isSafeBannerUrl(imageUrl) || !BANNER_POSITIONS.has(position) || !Number.isSafeInteger(sortOrder) || sortOrder < 0 || sortOrder > 10000) {
        return NextResponse.json({ success: false, message: "عنوان، تصویر یا ترتیب نامعتبر است" }, { status: 400 });
      }

      const data = {
        title,
        imageUrl,
        linkUrl: String(body.linkUrl || "").trim() || null,
        altText: String(body.altText || "").trim() || null,
        position,
        sortOrder,
        isActive: body.isActive !== false,
        startsAt: body.startsAt ? new Date(body.startsAt) : null,
        endsAt: body.endsAt ? new Date(body.endsAt) : null
      };

      if (data.startsAt && Number.isNaN(data.startsAt.getTime())) {
        return NextResponse.json({ success: false, message: "تاریخ شروع نامعتبر است" }, { status: 400 });
      }
      if (data.endsAt && Number.isNaN(data.endsAt.getTime())) {
        return NextResponse.json({ success: false, message: "تاریخ پایان نامعتبر است" }, { status: 400 });
      }
      if (data.startsAt && data.endsAt && data.endsAt <= data.startsAt) {
        return NextResponse.json({ success: false, message: "پایان نمایش باید بعد از شروع باشد" }, { status: 400 });
      }

      const banner = await prisma.$transaction(async tx => {
        const saved = action === "CREATE"
          ? await tx.siteBanner.create({ data })
          : await tx.siteBanner.update({ where: { id }, data });
        await tx.adminLog.create({
          data: {
            actorId: session.userId,
            action: `BANNER_${action}`,
            targetType: "SITE_BANNER",
            targetId: saved.id,
            details: { title: saved.title, position: saved.position }
          }
        });
        return saved;
      });

      return NextResponse.json({ success: true, banner });
    }

    if (action === "DELETE") {
      const id = String(body.id || "");
      if (!id) return NextResponse.json({ success: false, message: "شناسه بنر لازم است" }, { status: 400 });

      await prisma.$transaction(async tx => {
        await tx.siteBanner.delete({ where: { id } });
        await tx.adminLog.create({
          data: {
            actorId: session.userId,
            action: "BANNER_DELETED",
            targetType: "SITE_BANNER",
            targetId: id
          }
        });
      });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ success: false, message: "عملیات نامعتبر است" }, { status: 400 });
  } catch (error) {
    console.error("BANNER API ERROR:", error);
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : status === 404 ? "بنر پیدا نشد" : status === 409 ? "اطلاعات بنر تکراری یا متعارض است" : "عملیات بنر ناموفق بود" }, { status });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await readRequestBody(request);
      if (!body) return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    if (body.id && typeof body.isActive === "boolean" && Object.keys(body).length === 2) {
      await requirePermission("content.manage");
      const session = await getSession();
      if (!session) throw new Error("UNAUTHORIZED");
      const banner = await prisma.$transaction(async tx => {
        const updated = await tx.siteBanner.update({
          where: { id: String(body.id) },
          data: { isActive: body.isActive }
        });
        await tx.adminLog.create({
          data: {
            actorId: session.userId,
            action: "BANNER_STATUS_UPDATE",
            targetType: "SITE_BANNER",
            targetId: updated.id
          }
        });
        return updated;
      });
      return NextResponse.json({ success: true, banner });
    }
    const forwarded = new Request(request.url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, action: body.id ? "UPDATE" : "CREATE" })
    });
    return POST(forwarded);
  } catch (error) {
    console.error("BANNER_PATCH_ERROR", error);
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : status === 404 ? "بنر پیدا نشد" : "ویرایش بنر ناموفق بود" }, { status });
  }
}

export async function DELETE(request: Request) {
  try {
    await requirePermission("content.manage");
    const session = await getSession();
    if (!session) throw new Error("UNAUTHORIZED");
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return NextResponse.json({ success: false, message: "شناسه بنر الزامی است" }, { status: 400 });
    await prisma.$transaction(async tx => {
      await tx.siteBanner.delete({ where: { id } });
      await tx.adminLog.create({
        data: {
          actorId: session.userId,
          action: "BANNER_DELETED",
          targetType: "SITE_BANNER",
          targetId: id
        }
      });
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("BANNER_DELETE_ERROR", error);
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : status === 404 ? "بنر پیدا نشد" : "حذف بنر ناموفق بود" }, { status });
  }
}
