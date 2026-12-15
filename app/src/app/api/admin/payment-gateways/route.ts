import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getAdminApiErrorStatus } from "@/lib/admin-api-errors.mjs";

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
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 16 * 1024) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  try {
    const raw = Buffer.concat(chunks).toString("utf8");
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === "object" && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

function parseCode(value: unknown): GatewayCode | null {
  return value === "ZIBAL" || value === "TOROBPAY" ? value : null;
}

export async function GET() {
  try {
    await requirePermission("orders.view");
    const gateways = await prisma.paymentGateway.findMany({
      where: { code: { in: Object.keys(PROVIDERS) } },
      select: { id: true, name: true, code: true, isActive: true, createdAt: true, updatedAt: true },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json({
      gateways,
      providers: Object.fromEntries(Object.entries(PROVIDERS).map(([code, provider]) => [
        code, { name: provider.name, configured: provider.configured() },
      ])),
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ error: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : "دریافت تنظیمات درگاه ناموفق بود" }, { status });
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
    const gateway = await prisma.$transaction(async (tx) => {
      const enabled = await tx.paymentGateway.upsert({
        where: { code },
        create: { name: PROVIDERS[code].name, code, isActive: true },
        update: { name: PROVIDERS[code].name, isActive: true },
        select: { id: true, name: true, code: true, isActive: true },
      });
      await tx.adminLog.create({
        data: { actorId: admin.id, action: `${code}_GATEWAY_ENABLED`, targetType: "PaymentGateway", targetId: enabled.id,
          details: { credentialsStoredInDatabase: false } },
      });
      return enabled;
    });
    return NextResponse.json({ success: true, gateway, message: `${PROVIDERS[code].name} به‌عنوان درگاه فعال ثبت شد.` });
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    const message = status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "اجازه مدیریت درگاه را ندارید" : status === 409 ? "عملیات هم‌زمان تداخل دارد؛ دوباره تلاش کنید" : "ثبت تنظیمات درگاه انجام نشد.";
    return NextResponse.json({ error: message }, { status });
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requirePermission("orders.manage");
    const body = await readBody(request);
    const code = parseCode(body?.code);
    if (!body || !code) return NextResponse.json({ error: "درگاه انتخاب‌شده معتبر نیست." }, { status: 400 });
    if (typeof body.isActive !== "boolean") {
      return NextResponse.json({ error: "وضعیت فعال‌سازی درگاه معتبر نیست." }, { status: 400 });
    }
    if (body.isActive && !PROVIDERS[code].configured()) {
      return NextResponse.json({ error: "اطلاعات محرمانه این درگاه در محیط سرور تنظیم نشده است." }, { status: 400 });
    }
    const gateway = await prisma.$transaction(async (tx) => {
      const current = await tx.paymentGateway.findUnique({ where: { code }, select: { id: true, isActive: true } });
      if (!current) throw new Error("GATEWAY_NOT_FOUND");
      const updated = await tx.paymentGateway.update({
        where: { code },
        data: { isActive: body.isActive as boolean },
        select: { id: true, name: true, code: true, isActive: true },
      });
      await tx.adminLog.create({
        data: {
          actorId: admin.id,
          action: `${code}_GATEWAY_SETTINGS_UPDATED`,
          targetType: "PaymentGateway",
          targetId: updated.id,
          details: { previousActive: current.isActive, newActive: updated.isActive },
        },
      });
      return updated;
    });
    return NextResponse.json({ success: true, gateway });
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    const message = status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "اجازه مدیریت درگاه را ندارید" : status === 404 ? "درگاه پیدا نشد" : status === 409 ? "عملیات هم‌زمان تداخل دارد؛ دوباره تلاش کنید" : "به‌روزرسانی تنظیمات درگاه انجام نشد.";
    return NextResponse.json({ error: message }, { status });
  }
}
