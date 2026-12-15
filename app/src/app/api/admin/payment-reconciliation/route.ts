import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hasPermission, requirePermission } from "@/lib/permissions";

export async function GET() {
  try {
    await requirePermission("finance.view");

    const cutoff = new Date(Date.now() - 10 * 60 * 1000);
    const payments = await prisma.payment.findMany({
      where: {
        status: "PENDING",
        OR: [
          { gateway: { in: ["ZIBAL_REQUESTING", "TOROBPAY_REQUESTING"] }, createdAt: { lt: cutoff } },
          { gateway: { in: ["ZIBAL", "TOROBPAY"] }, referenceId: { not: null }, createdAt: { lt: cutoff } },
        ],
      },
      select: {
        id: true,
        orderId: true,
        amount: true,
        gateway: true,
        referenceId: true,
        createdAt: true,
        order: {
          select: {
            orderNumber: true,
            status: true,
            user: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: "asc" },
      take: 200,
    });

    return NextResponse.json({
      success: true,
      canVerifyPayments: await hasPermission("finance.manage"),
      payments: payments.map((payment) => ({
        ...payment,
        amount: payment.amount.toString(),
        ageMinutes: Math.max(0, Math.floor((Date.now() - payment.createdAt.getTime()) / 60000)),
        reconciliationType: ["ZIBAL_REQUESTING", "TOROBPAY_REQUESTING"].includes(payment.gateway || "") ? "REQUEST_RESULT_UNKNOWN" : "CALLBACK_OR_VERIFY_PENDING",
      })),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "UNAUTHORIZED" ? 401 : 403;
    return NextResponse.json({ success: false, error: "دسترسی غیرمجاز" }, { status });
  }
}
