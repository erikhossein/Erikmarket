import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const shippingMethods = await prisma.shippingMethod.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        name: true,
        price: true,
        estimatedDays: true,
      },
    });

    return NextResponse.json({
      shippingMethods: shippingMethods.map((method) => ({
        ...method,
        price: Number(method.price),
      })),
    });
  } catch (error) {
    console.error("PUBLIC_SHIPPING_ERROR:", error);
    return NextResponse.json(
      { error: "دریافت روش‌های ارسال ناموفق بود." },
      { status: 500 }
    );
  }
}
