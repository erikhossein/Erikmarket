import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";

const PROVIDERS = {
  ZIBAL: {
    name: "زیبال",
    configured: () => Boolean(process.env.ZIBAL_MERCHANT?.trim()),
  },
  TOROBPAY: {
    name: "ترب‌پی",
    configured: () => Boolean(
      process.env.TOROBPAY_CLIENT_ID?.trim() &&
      process.env.TOROBPAY_CLIENT_SECRET?.trim() &&
      process.env.TOROBPAY_USERNAME?.trim() &&
      process.env.TOROBPAY_PASSWORD?.trim()
    ),
  },
} as const;

type GatewayCode = keyof typeof PROVIDERS;

async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > 16 * 1024) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
  } catch { return null; }
}

function parseCode(value: unknown): GatewayCode | null {
  return value === "ZIBAL" || value === "TOROBPAY" ? value : null;
}

export async function GET() {
  try {
    await requirePermission("orders.view");
    const gateways = await prisma.paymentGateway.findMany({
      where: { code: { in: Object.keys(PROVIDERS) } },
      select: { id: true, name: true, code: true, isActive: true, isTest: true, createdAt: true, updatedAt: true },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json({
      gateways,
      providers: Object.fromEntries(Object.entries(PROVIDERS).map(([code, provider]) => [
        code, { name: provider.name, configured: provider.configured() },
      ])),
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return NextResponse.json({ error: "دسترسی غیرمجاز" }, { status: message === "UNAUTHORIZED" ? 401 : 403 });
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requirePermission("orders.manage");
    const body = await readBody(request);
    const code = parseCode(body?.code);
    if (!body || !code) return NextResponse.json({ error: "درگاه انتخاب‌شده معتبر نیست." }, { status: 400 });
    if (!PROVIDERS[code].configured()) {
      return NextResponse.json({ error: code === "ZIBAL"
        ? "متغیر امن ZIBAL_MERCHANT تنظیم نشده است."
        : "چهار متغیر امن ترب‌پی باید در محیط سرور تنظیم شوند." }, { status: 400 });
    }
    const gateway = await prisma.paymentGateway.upsert({
      where: { code },
      create: { name: PROVIDERS[code].name, code, isActive: true, isTest: code === "ZIBAL" },
      update: { name: PROVIDERS[code].name, isActive: true },
      select: { id: true, name: true, code: true, isActive: true, isTest: true },
    });
    await prisma.adminLog.create({
      data: { actorId: admin.id, action: `${code}_GATEWAY_ENABLED`, targetType: "PaymentGateway", targetId: gateway.id,
        details: { credentialsStoredInDatabase: false } },
    });
    return NextResponse.json({ success: true, gateway, message: `${PROVIDERS[code].name} به‌عنوان درگاه فعال ثبت شد.` });
  } catch (error) {
    console.error("ADMIN_PAYMENT_GATEWAY_ENABLE:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "ثبت تنظیمات درگاه انجام نشد." }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requirePermission("orders.manage");
    const body = await readBody(request);
    const code = parseCode(body?.code);
    if (!body || !code) return NextResponse.json({ error: "درگاه انتخاب‌شده معتبر نیست." }, { status: 400 });
    if (typeof body.isActive !== "boolean" && typeof body.isTest !== "boolean") {
      return NextResponse.json({ error: "تنظیم قابل تغییر ارسال نشده است." }, { status: 400 });
    }
    if (body.isActive === true && !PROVIDERS[code].configured()) {
      return NextResponse.json({ error: "اطلاعات محرمانه این درگاه در محیط سرور تنظیم نشده است." }, { status: 400 });
    }
    const current = await prisma.paymentGateway.findUnique({ where: { code }, select: { id: true, isActive: true, isTest: true } });
    if (!current) return NextResponse.json({ error: "ابتدا درگاه را ثبت کنید." }, { status: 404 });
    const gateway = await prisma.paymentGateway.update({
      where: { code },
      data: {
        ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {}),
        ...(typeof body.isTest === "boolean" ? { isTest: body.isTest } : {}),
      },
      select: { id: true, name: true, code: true, isActive: true, isTest: true },
    });
    await prisma.adminLog.create({
      data: {
        actorId: admin.id,
        action: `${code}_GATEWAY_SETTINGS_UPDATED`,
        targetType: "PaymentGateway",
        targetId: gateway.id,
        details: { previousActive: current.isActive, newActive: gateway.isActive, previousTest: current.isTest, newTest: gateway.isTest },
      },
    });
    return NextResponse.json({ success: true, gateway });
  } catch (error) {
    console.error("ADMIN_PAYMENT_GATEWAY_UPDATE:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "به‌روزرسانی تنظیمات درگاه انجام نشد." }, { status: 400 });
  }
}
