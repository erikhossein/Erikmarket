import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getAdminApiErrorStatus } from "@/lib/admin-api-errors.mjs";
import { getSession } from "@/lib/auth";


async function readRequestBody(request: Request): Promise<any | null> {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > 262144) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value as any : null;
  } catch { return null; }
}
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
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json(
      { success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : "دریافت تنظیمات ظاهر ناموفق بود" },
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
    const data: any = {};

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
    const configRules = {
      headerConfig: { textFields: ["announcementText"], booleanFields: ["showAnnouncement"] },
      footerConfig: { textFields: ["tagline", "copyright"], booleanFields: ["showFooter"] },
      homeConfig: { textFields: ["heroEyebrow", "heroTitle", "heroDescription"], booleanFields: ["showHero"] },
    } as const;
    for (const key of Object.keys(configRules) as Array<keyof typeof configRules>) {
      if (body[key] === undefined) continue;
      const config = body[key];
      if (!config || typeof config !== "object" || Array.isArray(config)) {
        return NextResponse.json({ success: false, message: "ساختار تنظیمات صفحه نامعتبر است" }, { status: 400 });
      }
      const rules = configRules[key];
      const normalized: Record<string, string | boolean> = {};
      for (const field of rules.textFields) {
        const value = (config as Record<string, unknown>)[field];
        if (value !== undefined) {
          if (typeof value !== "string" || value.length > (field === "heroDescription" ? 1000 : 240)) {
            return NextResponse.json({ success: false, message: "متن تنظیمات بیش از حد مجاز یا نامعتبر است" }, { status: 400 });
          }
          normalized[field] = value.trim();
        }
      }
      for (const field of rules.booleanFields) {
        const value = (config as Record<string, unknown>)[field];
        if (value !== undefined) {
          if (typeof value !== "boolean") return NextResponse.json({ success: false, message: "مقدار وضعیت باید درست یا نادرست باشد" }, { status: 400 });
          normalized[field] = value;
        }
      }
      if (Object.keys(config as object).some(field => ![...rules.textFields, ...rules.booleanFields].includes(field as never))) {
        return NextResponse.json({ success: false, message: "فیلد تنظیمات ناشناخته است" }, { status: 400 });
      }
      data[key] = normalized;
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        { success: false, message: "اطلاعاتی برای ذخیره ارسال نشده" },
        { status: 400 }
      );
    }

    const settings = await prisma.$transaction(async tx => {
      const updated = await tx.siteAppearance.upsert({
        where: { id: "main" },
        create: { id: "main", ...data },
        update: data,
      });
      await tx.adminLog.create({
        data: {
          actorId: session.userId,
          action: "APPEARANCE_UPDATED",
          targetType: "SITE_APPEARANCE",
          targetId: "main",
          details: { changedFields: Object.keys(data) },
        },
      });
      return updated;
    });

    return NextResponse.json({
      success: true,
      message: "تنظیمات ظاهر ذخیره شد",
      settings,
    });
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json(
      { success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "اجازه تغییر ظاهر را ندارید" : "خطا در ذخیره تنظیمات" },
      { status }
    );
  }
}
