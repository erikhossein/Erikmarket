import { NextResponse } from "next/server";
import { readLimitedJsonObject } from "@/lib/read-limited-json.mjs";
import { OrderStatus, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getAdminApiErrorStatus } from "@/lib/admin-api-errors.mjs";
import { blocksOrderCancellation, blocksOrderConfirmation } from "@/lib/order-payment-guards.mjs";


async function readRequestBody(request: Request): Promise<Record<string, unknown> | null> {
  return readLimitedJsonObject(request, 16 * 1024);
}
const orderStatuses = Object.values(OrderStatus);

const allowedTransitions: Record<string, string[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
  REFUNDED: [],
};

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
        sellerShipments: {
          include: { seller: { select: { id: true, storeName: true } } },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 300,
    });

    return NextResponse.json({
      success: true,
      orders,
      availableStatuses: orderStatuses.filter((status) => status !== "REFUNDED"),
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("ADMIN_ORDERS_GET:", error);
    return NextResponse.json(
      { success: false, message: getAdminApiErrorStatus(error) === 401 ? "ابتدا وارد حساب شوید" : getAdminApiErrorStatus(error) === 403 ? "دسترسی غیرمجاز" : "دریافت سفارش‌ها ناموفق بود" },
      { status: getAdminApiErrorStatus(error) }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requirePermission("orders.manage");
    const body = await readRequestBody(request);
    if (!body) return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, message: "اطلاعات درخواست نامعتبر است" },
        { status: 400 }
      );
    }

    const orderId = typeof body.orderId === "string" ? body.orderId.trim() : "";
    const newStatus = typeof body.status === "string" ? body.status : "";
    const shippingFields = ["shippingMethod", "shippingProvider", "trackingCode"] as const;

    if (!orderId || !orderStatuses.includes(newStatus as OrderStatus)) {
      return NextResponse.json(
        { success: false, message: "شناسه یا وضعیت سفارش معتبر نیست" },
        { status: 400 }
      );
    }

    for (const field of shippingFields) {
      if (body[field] !== undefined &&
          (typeof body[field] !== "string" || body[field].trim().length > 100)) {
        return NextResponse.json(
          { success: false, message: "اطلاعات ارسال نامعتبر یا بیش از حد طولانی است" },
          { status: 400 }
        );
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const current = await tx.order.findUnique({
        where: { id: orderId },
        select: {
          id: true,
          orderNumber: true,
          userId: true,
          status: true,
          couponId: true,
          items: {
            select: { productId: true, quantity: true, sellerId: true },
          },
          payments: {
            select: { id: true, status: true, gateway: true, referenceId: true },
          },
        },
      });

      if (!current) throw new Error("ORDER_NOT_FOUND");
      if (!(allowedTransitions[current.status] || []).includes(newStatus)) {
        throw new Error("INVALID_ORDER_TRANSITION");
      }

      if (newStatus === "CANCELLED" && blocksOrderCancellation(current.payments)) {
        throw new Error("PAYMENT_REQUIRES_RECONCILIATION");
      }

      if (newStatus === "CONFIRMED" && blocksOrderConfirmation(current.payments)) {
        throw new Error("PAYMENT_REQUIRES_RECONCILIATION");
      }

      const changed = await tx.order.updateMany({
        where: { id: orderId, status: current.status },
        data: {
          status: newStatus as OrderStatus,
          ...(typeof body.shippingMethod === "string" ? { shippingMethod: body.shippingMethod.trim() || null } : {}),
          ...(typeof body.shippingProvider === "string" ? { shippingProvider: body.shippingProvider.trim() || null } : {}),
          ...(typeof body.trackingCode === "string" ? { trackingCode: body.trackingCode.trim() || null } : {}),
          ...(newStatus === "SHIPPED" ? { shippedAt: new Date() } : {}),
          ...(newStatus === "DELIVERED" ? { deliveredAt: new Date() } : {}),
        },
      });

      if (changed.count !== 1) throw new Error("INVALID_ORDER_TRANSITION");

      if (newStatus === "DELIVERED") {
        await tx.sellerShipment.updateMany({
          where: { orderId },
          data: { status: "DELIVERED", deliveredAt: new Date() },
        });
      }

      if (newStatus === "CANCELLED") {
        await tx.sellerShipment.deleteMany({ where: { orderId } });
        // Only untouched local pending attempts can be failed during cancellation.
        // Provider-backed or successful payments are blocked above for reconciliation.
        await tx.payment.updateMany({
          where: { orderId, status: "PENDING", gateway: null },
          data: { status: "FAILED" },
        });

        for (const item of current.items) {
          const product = await tx.product.findUnique({
            where: { id: item.productId },
            select: { id: true, stock: true },
          });

          if (!product) throw new Error("ORDER_PRODUCT_NOT_FOUND");

          const updatedStock = product.stock + item.quantity;
          if (!Number.isSafeInteger(updatedStock)) {
            throw new Error("INVALID_RESTOCK_QUANTITY");
          }

          const stockUpdate = await tx.product.updateMany({
            where: { id: item.productId, stock: product.stock },
            data: { stock: { increment: item.quantity } },
          });

          if (stockUpdate.count !== 1) throw new Error("STOCK_UPDATE_CONFLICT");

          await tx.stockMovement.create({
            data: {
              productId: item.productId,
              actorId: admin.id,
              type: "IN",
              quantity: item.quantity,
              previousStock: product.stock,
              newStock: updatedStock,
              reason: "لغو سفارش",
              note: current.orderNumber,
            },
          });
        }

        if (current.couponId) {
          const releasedCoupon = await tx.coupon.updateMany({
            where: { id: current.couponId, usedCount: { gt: 0 } },
            data: { usedCount: { decrement: 1 } },
          });
          if (releasedCoupon.count !== 1) throw new Error("COUPON_USAGE_COUNTER_INCONSISTENT");
        }
      }

      const order = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
      });

      const statusLabels: Record<string, string> = {
        CONFIRMED: "سفارش شما تأیید شد",
        PROCESSING: "سفارش شما در حال آماده‌سازی است",
        SHIPPED: "سفارش شما ارسال شد",
        DELIVERED: "سفارش شما تحویل داده شد",
        CANCELLED: "سفارش شما لغو شد",
      };
      await tx.notification.create({
        data: {
          userId: current.userId,
          title: statusLabels[newStatus] || "وضعیت سفارش به‌روزرسانی شد",
          body: "وضعیت سفارش " + current.orderNumber + " تغییر کرد.",
          href: "/account/orders",
        },
      });

      const sellerIds = [...new Set(current.items.map((item) => item.sellerId).filter((id): id is string => Boolean(id)))];
      if (sellerIds.length > 0) {
        const sellers = await tx.sellerProfile.findMany({
          where: { id: { in: sellerIds } },
          select: { userId: true },
        });
        for (const seller of sellers) {
          await tx.notification.create({
            data: {
              userId: seller.userId,
              title: "وضعیت یکی از سفارش‌های فروشگاه تغییر کرد",
              body: "وضعیت سفارش " + current.orderNumber + " به‌روزرسانی شد.",
              href: "/account/seller-orders",
            },
          });
        }
      }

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
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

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

    if (
      error instanceof Error &&
      ["INVALID_ORDER_TRANSITION", "STOCK_UPDATE_CONFLICT", "COUPON_USAGE_COUNTER_INCONSISTENT"].includes(error.message)
    ) {
      return NextResponse.json(
        { success: false, message: "تغییر وضعیت مجاز نیست یا موجودی هم‌زمان تغییر کرده است؛ دوباره تلاش کنید" },
        { status: 409 }
      );
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json(
        { success: false, message: "اطلاعات سفارش یا موجودی هم‌زمان تغییر کرده است؛ دوباره تلاش کنید" },
        { status: 409 }
      );
    }

    if (error instanceof Error && error.message === "PAYMENT_REQUIRES_RECONCILIATION") {
      return NextResponse.json(
        { success: false, message: "وضعیت پرداخت سفارش هنوز قطعی نیست؛ ابتدا پرداخت را تطبیق دهید و سپس سفارش را تأیید یا لغو کنید." },
        { status: 409 }
      );
    }

    if (error instanceof Error && ["ORDER_PRODUCT_NOT_FOUND", "INVALID_RESTOCK_QUANTITY"].includes(error.message)) {
      return NextResponse.json(
        { success: false, message: "بازگردانی موجودی سفارش انجام نشد" },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { success: false, message: "تغییر وضعیت سفارش انجام نشد" },
      { status: 400 }
    );
  }
}
