import { NextResponse, connection } from "next/server";
import { Prisma } from "@/generated/prisma/client";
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

    const orderModel = Prisma.dmmf.datamodel.models.find(
      (model) => model.name === "Order"
    );

    if (!orderModel) {
      throw new Error("Order model not found");
    }

    const userRelation = orderModel.fields.find(
      (field) =>
        field.kind === "object" &&
        field.type === "User" &&
        field.relationFromFields?.length
    );

    const itemsRelation = orderModel.fields.find(
      (field) =>
        field.kind === "object" &&
        field.type === "OrderItem" &&
        field.isList
    );
    const paymentsRelation = orderModel.fields.find(
      (field) =>
        field.kind === "object" &&
        field.type === "Payment" &&
        field.isList
    );

    if (!userRelation || !itemsRelation || !paymentsRelation) {
      throw new Error("Order relations are not configured correctly");
    }

    const userIdField = userRelation.relationFromFields![0];

    const orderBy = orderModel.fields.some(
      (field) => field.name === "createdAt"
    )
      ? { createdAt: "desc" }
      : undefined;

    const orders = await (prisma.order as any).findMany({
      where: {
        [userIdField]: session.userId,
      },
      include: {
        [itemsRelation.name]: true,
        [paymentsRelation.name]: {
          select: { status: true, paidAt: true, createdAt: true },
          orderBy: { createdAt: "desc" },
        },
      },
      ...(orderBy ? { orderBy } : {}),
    });

    const ordersWithPaymentStatus = orders.map((order: any) => ({
      ...order,
      paymentStatus: order[paymentsRelation.name]?.[0]?.status ?? "PENDING",
    }));

    return NextResponse.json({
      orders: ordersWithPaymentStatus,
      itemsField: itemsRelation.name,
    });
  } catch (error) {
    console.error("CUSTOMER_ORDERS_ERROR:", error);

    return NextResponse.json(
      { error: "دریافت سفارش‌ها با مشکل مواجه شد." },
      { status: 500 }
    );
  }
}
