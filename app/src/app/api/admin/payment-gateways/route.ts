import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getSession } from "@/lib/auth";

export async function GET() {
  try {
    await requirePermission("orders.view");
    const gateways = await prisma.paymentGateway.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        code: true,
        merchantId: true,
        isActive: true,
        isTest: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    return NextResponse.json({ gateways });
  } catch {
    return NextResponse.json({ error: "دسترسی غیرمجاز" }, { status: 403 });
  }
}

export async function POST(req: Request) {
  try {
    await requirePermission("orders.manage");
    const body = await req.json();
    const name = String(body.name || "").trim();
    const code = String(body.code || "").trim().toUpperCase();
    const merchantId = String(body.merchantId || "").trim();
    const apiKey = String(body.apiKey || "").trim();
    const isActive = body.isActive === true;

    if (!name || !/^[A-Z0-9_-]+$/.test(code)) {
      return NextResponse.json({ error: "نام یا کد درگاه نامعتبر است" }, { status: 400 });
    }

    const gateway = await prisma.$transaction(async (tx) => {
      if (isActive) {
        await tx.paymentGateway.updateMany({ data: { isActive: false } });
      }
      return tx.paymentGateway.create({
        data: {
          name,
          code,
          merchantId: merchantId || null,
          apiKey: apiKey || null,
          isActive,
          isTest: body.isTest !== false,
        },
        select: {
          id: true,
          name: true,
          code: true,
          merchantId: true,
          isActive: true,
          isTest: true,
        },
      });
    });

    const session = await getSession();
    await prisma.adminLog.create({
      data: {
        actorId: session!.userId,
        action: "PAYMENT_GATEWAY_CREATED",
        targetType: "PaymentGateway",
        targetId: gateway.id,
      },
    });

    return NextResponse.json({ gateway });
  } catch {
    return NextResponse.json({ error: "خطا در ایجاد درگاه پرداخت" }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  try {
    await requirePermission("orders.manage");
    const body = await req.json();
    if (!body.id) {
      return NextResponse.json({ error: "شناسه درگاه الزامی است" }, { status: 400 });
    }

    const data: any = {};
    if (body.name !== undefined) data.name = String(body.name).trim();
    if (body.code !== undefined) data.code = String(body.code).trim().toUpperCase();
    if (body.merchantId !== undefined) data.merchantId = String(body.merchantId).trim() || null;
    if (body.apiKey !== undefined && String(body.apiKey).trim()) data.apiKey = String(body.apiKey).trim();
    if (body.isActive !== undefined) data.isActive = Boolean(body.isActive);
    if (body.isTest !== undefined) data.isTest = Boolean(body.isTest);

    if (data.code !== undefined && !/^[A-Z0-9_-]+$/.test(data.code)) {
      return NextResponse.json({ error: "کد درگاه نامعتبر است" }, { status: 400 });
    }

    const gateway = await prisma.$transaction(async (tx) => {
      if (data.isActive === true) {
        await tx.paymentGateway.updateMany({ where: { NOT: { id: String(body.id) } }, data: { isActive: false } });
      }
      return tx.paymentGateway.update({
        where: { id: String(body.id) },
        data,
        select: {
          id: true,
          name: true,
          code: true,
          merchantId: true,
          isActive: true,
          isTest: true,
        },
      });
    });

    const session = await getSession();
    await prisma.adminLog.create({
      data: {
        actorId: session!.userId,
        action: "PAYMENT_GATEWAY_UPDATED",
        targetType: "PaymentGateway",
        targetId: gateway.id,
      },
    });

    return NextResponse.json({ gateway });
  } catch {
    return NextResponse.json({ error: "خطا در ویرایش درگاه پرداخت" }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  try {
    await requirePermission("orders.manage");
    const body = await req.json();
    if (!body.id) {
      return NextResponse.json({ error: "شناسه درگاه الزامی است" }, { status: 400 });
    }

    const gateway = await prisma.paymentGateway.findUnique({
      where: { id: String(body.id) },
    });

    if (!gateway) {
      return NextResponse.json({ error: "درگاه پیدا نشد" }, { status: 404 });
    }

    if (gateway.isActive) {
      return NextResponse.json({ error: "ابتدا درگاه را غیرفعال کنید" }, { status: 400 });
    }

    await prisma.paymentGateway.delete({ where: { id: gateway.id } });

    const session = await getSession();
    await prisma.adminLog.create({
      data: {
        actorId: session!.userId,
        action: "PAYMENT_GATEWAY_DELETED",
        targetType: "PaymentGateway",
        targetId: gateway.id,
      },
    });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "خطا در حذف درگاه" }, { status: 400 });
  }
}
