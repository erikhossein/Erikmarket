import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { blocksOrderCancellation } from "@/lib/order-payment-guards.mjs";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "ابتدا وارد حساب کاربری شوید." }, { status: 401 });
    }

    const { id } = await params;
    const result = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id, userId: session.userId },
        include: { items: true, payments: true },
      });

      if (!order) return { error: "سفارش پیدا نشد.", status: 404 };
      if (order.status !== "PENDING" || blocksOrderCancellation(order.payments)) {
        return { error: "این سفارش دیگر قابل لغو نیست.", status: 409 };
      }

      const cancelled = await tx.order.updateMany({
        where: { id: order.id, userId: session.userId, status: "PENDING" },
        data: { status: "CANCELLED" },
      });
      if (cancelled.count !== 1) {
        return { error: "وضعیت سفارش تغییر کرده است؛ صفحه را تازه‌سازی کنید.", status: 409 };
      }

      for (const item of order.items) {
        const updatedProduct = await tx.product.update({
          where: { id: item.productId },
          data: { stock: { increment: item.quantity } },
          select: { stock: true },
        });
        await tx.stockMovement.create({
          data: {
            productId: item.productId,
            actorId: session.userId,
            type: "IN",
            quantity: item.quantity,
            previousStock: updatedProduct.stock - item.quantity,
            newStock: updatedProduct.stock,
            reason: "لغو سفارش پرداخت‌نشده",
            note: order.orderNumber,
          },
        });
      }

      await tx.payment.updateMany({
        where: { orderId: order.id, status: "PENDING", gateway: null },
        data: { status: "FAILED" },
      });

      if (order.couponId) {
        const releasedCoupon = await tx.coupon.updateMany({
          where: { id: order.couponId, usedCount: { gt: 0 } },
          data: { usedCount: { decrement: 1 } },
        });
        if (releasedCoupon.count !== 1) throw new Error("COUPON_USAGE_COUNTER_INCONSISTENT");
      }

      return { success: true };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ success: true, message: "سفارش لغو شد و موجودی محصولات آزاد شد." });
  } catch (error) {
    console.error("CANCEL_UNPAID_ORDER_ERROR:", error);
    const conflict = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034";
    const couponConflict = error instanceof Error && error.message === "COUPON_USAGE_COUNTER_INCONSISTENT";
    return NextResponse.json(
      { error: conflict ? "هم‌زمان سفارش تغییر کرده است؛ دوباره تلاش کنید." : couponConflict ? "سقف استفاده از کد تخفیف نیازمند بررسی است." : "لغو سفارش انجام نشد." },
      { status: conflict || couponConflict ? 409 : 500 }
    );
  }
}
