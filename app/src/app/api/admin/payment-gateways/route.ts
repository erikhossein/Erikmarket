import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";

const GATEWAY_CODE = "ZIBAL";

async function readGatewayBody(request: Request): Promise<Record<string, unknown> | null> {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > 16 * 1024) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === "object" && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

export async function GET() {
  try {
    await requirePermission("orders.view");
    const gateway = await prisma.paymentGateway.findUnique({
      where: { code: GATEWAY_CODE },
      select: { id: true, name: true, code: true, isActive: true, isTest: true, createdAt: true, updatedAt: true },
    });
    return NextResponse.json({
      gateway,
      configured: Boolean(process.env.ZIBAL_MERCHANT?.trim()),
      provider: "Zibal",
      integrationStatus: "NOT_CONNECTED",
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return NextResponse.json({ error: "دسترسی غیرمجاز" }, { status: message === "UNAUTHORIZED" ? 401 : 403 });
  }
}

export async function POST() {
  try {
    const admin = await requirePermission("orders.manage");
    if (!process.env.ZIBAL_MERCHANT?.trim()) {
      return NextResponse.json({ error: "برای فعال‌سازی زیبال، ابتدا متغیر امن ZIBAL_MERCHANT باید تنظیم شود." }, { status: 400 });
    }

    const gateway = await prisma.$transaction(async (tx) => {
      await tx.paymentGateway.updateMany({ where: { NOT: { code: GATEWAY_CODE } }, data: { isActive: false } });
      const result = await tx.paymentGateway.upsert({
        where: { code: GATEWAY_CODE },
        create: { name: "زیبال", code: GATEWAY_CODE, isActive: true, isTest: true },
        update: { name: "زیبال", isActive: true, merchantId: null, apiKey: null },
        select: { id: true, name: true, code: true, isActive: true, isTest: true },
      });
      await tx.adminLog.create({
        data: { actorId: admin.id, action: "ZIBAL_GATEWAY_ENABLED", targetType: "PaymentGateway", targetId: result.id, details: { integrationStatus: "NOT_CONNECTED" } },
      });
      return result;
    });

    return NextResponse.json({ success: true, gateway, message: "زیبال به‌عنوان درگاه منتخب ثبت شد؛ اتصال عملیاتی هنوز انجام نشده است." });
  } catch (error) {
    console.error("ADMIN_ZIBAL_ENABLE:", error);
    return NextResponse.json({ error: "ثبت تنظیمات زیبال انجام نشد." }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requirePermission("orders.manage");
    const body = await readGatewayBody(request);
    if (!body) return NextResponse.json({ error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    const current = await prisma.paymentGateway.findUnique({
      where: { code: GATEWAY_CODE },
      select: { id: true, isTest: true, isActive: true },
    });
    if (!current) return NextResponse.json({ error: "ابتدا زیبال را به‌عنوان درگاه منتخب ثبت کنید." }, { status: 404 });
    if (body.isActive === true && !process.env.ZIBAL_MERCHANT?.trim()) {
      return NextResponse.json({ error: "متغیر امن ZIBAL_MERCHANT تنظیم نشده است." }, { status: 400 });
    }

    const gateway = await prisma.$transaction(async (tx) => {
      if (body.isActive === true) {
        await tx.paymentGateway.updateMany({ where: { NOT: { id: current.id } }, data: { isActive: false } });
      }
      const result = await tx.paymentGateway.update({
        where: { id: current.id },
        data: {
          ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {}),
          ...(typeof body.isTest === "boolean" ? { isTest: body.isTest } : {}),
        },
        select: { id: true, name: true, code: true, isActive: true, isTest: true },
      });
      await tx.adminLog.create({
        data: {
          actorId: admin.id,
          action: "ZIBAL_GATEWAY_SETTINGS_UPDATED",
          targetType: "PaymentGateway",
          targetId: result.id,
          details: { previousActive: current.isActive, newActive: result.isActive, previousTest: current.isTest, newTest: result.isTest },
        },
      });
      return result;
    });
    return NextResponse.json({ success: true, gateway });
  } catch (error) {
    console.error("ADMIN_ZIBAL_UPDATE:", error);
    return NextResponse.json({ error: "به‌روزرسانی تنظیمات زیبال انجام نشد." }, { status: 400 });
  }
}
