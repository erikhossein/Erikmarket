import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";

const orderStatuses =
  Prisma.dmmf.datamodel.enums
    .find((e) => e.name === "OrderStatus")
    ?.values.map((v) => v.name) || [];

export async function GET() {
  try {
    await requirePermission("orders.view");

    const orders = await prisma.order.findMany({
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
        shippingAddress: true,
        items: {
          include: {
            seller: {
              select: {
                id: true,
                storeName: true,
              },
            },
          },
        },
        payments: true,
      },
      orderBy: { createdAt: "desc" },
      take: 300,
    });

    return NextResponse.json({
      success: true,
      orders,
      availableStatuses: orderStatuses,
    });
  } catch (error) {
    console.error("ADMIN_ORDERS_GET:", error);
    return NextResponse.json(
      { success: false, message: "دسترسی غیرمجاز یا خطای دریافت سفارش‌ها" },
      { status: 403 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requirePermission("orders.manage");
    const body = await request.json();

    const orderId = String(body.orderId || "");
    const newStatus = String(body.status || "");

    if (!orderId || !orderStatuses.includes(newStatus)) {
      return NextResponse.json(
        { success: false, message: "شناسه یا وضعیت سفارش معتبر نیست" },
        { status: 400 }
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const current = await tx.order.findUnique({
        where: { id: orderId },
        select: {
          id: true,
          orderNumber: true,
          status: true,
        },
      });

      if (!current) throw new Error("ORDER_NOT_FOUND");

      const order = await tx.order.update({
        where: { id: orderId },
        data: { status: newStatus as any, ...(typeof body.shippingMethod === "string" ? { shippingMethod: body.shippingMethod.trim() || null } : {}), ...(typeof body.shippingProvider === "string" ? { shippingProvider: body.shippingProvider.trim() || null } : {}), ...(typeof body.trackingCode === "string" ? { trackingCode: body.trackingCode.trim() || null } : {}), ...(newStatus === "SHIPPED" ? { shippedAt: new Date() } : {}), ...(newStatus === "DELIVERED" ? { deliveredAt: new Date() } : {}) },
      });

      await tx.adminLog.create({
        data: {
          actorId: admin.id,
          action: "ORDER_STATUS_CHANGED",
          targetType: "Order",
          targetId: orderId,
          details: {
            orderNumber: current.orderNumber,
            previousStatus: current.status,
            newStatus,
            performedAt: new Date().toISOString(),
          },
        },
      });

      return order;
    });

    return NextResponse.json({
      success: true,
      message: "وضعیت سفارش به‌روزرسانی شد",
      order: updated,
    });
  } catch (error) {
    console.error("ADMIN_ORDERS_PATCH:", error);

    if (error instanceof Error && error.message === "ORDER_NOT_FOUND") {
      return NextResponse.json(
        { success: false, message: "سفارش پیدا نشد" },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { success: false, message: "تغییر وضعیت سفارش انجام نشد" },
      { status: 400 }
    );
  }
}
