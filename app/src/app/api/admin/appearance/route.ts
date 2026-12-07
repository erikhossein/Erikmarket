import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getSession } from "@/lib/auth";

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
    const data: any = {};

    for (const key of [
      "siteName", "logoUrl", "faviconUrl",
      "primaryColor", "secondaryColor",
      "accentColor", "fontFamily",
    ]) {
      if (typeof body[key] === "string") data[key] = body[key];
    }

    for (const key of ["headerConfig", "footerConfig", "homeConfig"]) {
      if (body[key] && typeof body[key] === "object") {
        data[key] = body[key];
      }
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
