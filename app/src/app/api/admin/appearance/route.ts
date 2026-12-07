import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getSession } from "@/lib/auth";

const FONT_FAMILIES = new Set(["Vazirmatn", "Tahoma", "Arial", "sans-serif"]);
const COLOR_KEYS = ["primaryColor", "secondaryColor", "accentColor"] as const;
function validAssetUrl(value: string) {
  if (!value) return true;
  try { const url = new URL(value); return url.protocol === "https:" || url.protocol === "http:"; }
  catch { return false; }
}

export async function GET() {
  try {
    await requirePermission("appearance.manage");
    const settings = await prisma.siteAppearance.findUnique({
      where: { id: "main" },
    });
    return NextResponse.json({ success: true, settings });
  } catch {
    return NextResponse.json(
      { success: false, message: "دسترسی غیرمجاز" },
      { status: 403 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    await requirePermission("appearance.manage");
    const session = await getSession();
    if (!session) throw new Error("UNAUTHORIZED");

    const body = await request.json();
    const data: Record<string, unknown> = {};

    if (typeof body.siteName === "string") {
      const siteName = body.siteName.trim();
      if (!siteName || siteName.length > 80) return NextResponse.json({ success: false, message: "نام فروشگاه باید بین ۱ تا ۸۰ نویسه باشد" }, { status: 400 });
      data.siteName = siteName;
    }
    for (const key of ["logoUrl", "faviconUrl"] as const) {
      if (typeof body[key] === "string") {
        const value = body[key].trim();
        if (value.length > 2048 || !validAssetUrl(value)) return NextResponse.json({ success: false, message: "نشانی لوگو یا فاوآیکون باید HTTP یا HTTPS معتبر باشد" }, { status: 400 });
        data[key] = value;
      }
    }
    for (const key of COLOR_KEYS) {
      if (typeof body[key] === "string") {
        if (!/^#[0-9a-fA-F]{6}$/.test(body[key])) return NextResponse.json({ success: false, message: "رنگ باید با قالب HEX شش‌رقمی باشد" }, { status: 400 });
        data[key] = body[key];
      }
    }
    if (typeof body.fontFamily === "string") {
      if (!FONT_FAMILIES.has(body.fontFamily)) return NextResponse.json({ success: false, message: "فونت انتخاب‌شده پشتیبانی نمی‌شود" }, { status: 400 });
      data.fontFamily = body.fontFamily;
    }
    for (const key of ["headerConfig", "footerConfig", "homeConfig"] as const) {
      if (body[key] && typeof body[key] === "object" && !Array.isArray(body[key])) data[key] = body[key];
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        { success: false, message: "اطلاعاتی برای ذخیره ارسال نشده" },
        { status: 400 }
      );
    }

    const settings = await prisma.siteAppearance.upsert({
      where: { id: "main" },
      create: { id: "main", ...data },
      update: data,
    });

    await prisma.adminLog.create({
      data: {
        actorId: session.userId,
        action: "APPEARANCE_UPDATED",
        targetType: "SITE_APPEARANCE",
        targetId: "main",
        details: { changedFields: Object.keys(data) },
      },
    });

    return NextResponse.json({
      success: true,
      message: "تنظیمات ظاهر ذخیره شد",
      settings,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "خطا در ذخیره تنظیمات" },
      { status: 400 }
    );
  }
}
