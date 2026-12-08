import { NextResponse, connection } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  await connection();
  try {
    const session = await getSession();

    if (!session?.userId) {
      return NextResponse.json(
        { error: "لطفاً وارد حساب کاربری شوید." },
        { status: 401 }
      );
    }

    const orders = await prisma.order.findMany({
      where: { userId: session.userId },
      include: {
        items: true,
        payments: {
          select: { status: true, paidAt: true, createdAt: true },
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const ordersWithPaymentStatus = orders.map((order) => ({
      ...order,
      paymentStatus: order.payments[0]?.status ?? "PENDING",
    }));

    return NextResponse.json({
      orders: ordersWithPaymentStatus,
      itemsField: "items",
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("CUSTOMER_ORDERS_ERROR:", error);

    return NextResponse.json(
      { error: "دریافت سفارش‌ها با مشکل مواجه شد." },
      { status: 500 }
    );
  }
}
