import { NextResponse } from "next/server";
import { Prisma, PayoutStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";

export async function GET() {
  try {
    await requirePermission("finance.view");

    const [sellers, payouts, payments, items] = await Promise.all([
      prisma.sellerProfile.findMany({
        include: {
          user: {
            select: { id: true, name: true, email: true, phone: true }
          },
          payouts: { orderBy: { createdAt: "desc" }, take: 20 }
        },
        orderBy: { createdAt: "desc" },
        take: 300
      }),

      prisma.sellerPayout.findMany({
        include: {
          seller: {
            select: {
              id: true,
              storeName: true,
              user: { select: { name: true, email: true } }
            }
          }
        },
        orderBy: { createdAt: "desc" },
        take: 300
      }),

      prisma.payment.findMany({
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              user: { select: { name: true, email: true } }
            }
          }
        },
        orderBy: { createdAt: "desc" },
        take: 300
      }),

      prisma.orderItem.findMany({
        where: { order: { status: "DELIVERED" } },
        select: {
          quantity: true,
          unitPrice: true,
          sellerAmount: true
        }
      })
    ]);

    const grossSales = items.reduce(
      (sum, item) => sum + Number(item.unitPrice) * item.quantity, 0
    );

    const sellerShare = items.reduce(
      (sum, item) => sum + Number(item.sellerAmount), 0
    );

    const sumStatus = (status: string) =>
      payouts
        .filter(p => p.status === status)
        .reduce((sum, p) => sum + Number(p.amount), 0);

    return NextResponse.json({
      success: true,
      sellers,
      payouts,
      payments,
      summary: {
        grossSales,
        sellerShare,
        platformShare: grossSales - sellerShare,
        deliveredItems: items.length,
        sellerCount: sellers.length,
        approvedSellerCount: sellers.filter(
          s => s.status === "APPROVED"
        ).length,
        payoutTotals: {
          pending: sumStatus("PENDING"),
          approved: sumStatus("APPROVED"),
          paid: sumStatus("PAID")
        }
      }
    });
  } catch (error) {
    console.error("ADMIN_FINANCE_GET:", error);
    return NextResponse.json(
      { success: false, message: "دسترسی غیرمجاز یا خطای دریافت اطلاعات مالی" },
      { status: 403 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requirePermission("finance.manage");
    const body = await request.json();

    if (body.action === "UPDATE_COMMISSION") {
      const sellerId = String(body.sellerId || "");
      const rate = Number(body.commissionRate);

      if (!sellerId || !Number.isFinite(rate) || rate < 0 || rate > 100) {
        return NextResponse.json(
          { success: false, message: "درصد کمیسیون باید بین صفر تا صد باشد" },
          { status: 400 }
        );
      }

      const result = await prisma.$transaction(async tx => {
        const seller = await tx.sellerProfile.findUnique({
          where: { id: sellerId },
          select: { id: true, storeName: true, commissionRate: true }
        });

        if (!seller) throw new Error("SELLER_NOT_FOUND");

        const updated = await tx.sellerProfile.update({
          where: { id: sellerId },
          data: { commissionRate: new Prisma.Decimal(rate) }
        });

        await tx.adminLog.create({
          data: {
            actorId: admin.id,
            action: "SELLER_COMMISSION_CHANGED",
            targetType: "SellerProfile",
            targetId: sellerId,
            details: {
              storeName: seller.storeName,
              previousRate: Number(seller.commissionRate),
              newRate: rate
            }
          }
        });

        return updated;
      });

      return NextResponse.json({
        success: true,
        message: "کمیسیون فروشنده به‌روزرسانی شد",
        commissionRate: Number(result.commissionRate)
      });
    }

    if (body.action === "UPDATE_PAYOUT") {
      const payoutId = String(body.payoutId || "");
      const status = String(body.status || "");
      const reason = String(body.reason || "").trim();

      if (
        !payoutId ||
        !["APPROVED", "PAID", "REJECTED"].includes(status)
      ) {
        return NextResponse.json(
          { success: false, message: "اطلاعات تسویه معتبر نیست" },
          { status: 400 }
        );
      }

      if (status === "REJECTED" && !reason) {
        return NextResponse.json(
          { success: false, message: "دلیل رد تسویه الزامی است" },
          { status: 400 }
        );
      }

      const payout = await prisma.$transaction(async tx => {
        const current = await tx.sellerPayout.findUnique({
          where: { id: payoutId },
          include: {
            seller: { select: { storeName: true } }
          }
        });

        if (!current) throw new Error("PAYOUT_NOT_FOUND");

        const allowed =
          (current.status === "PENDING" &&
            ["APPROVED", "REJECTED"].includes(status)) ||
          (current.status === "APPROVED" && status === "PAID");

        if (!allowed) throw new Error("INVALID_PAYOUT_TRANSITION");

        const updated = await tx.sellerPayout.update({
          where: { id: payoutId },
          data: {
            status: status as PayoutStatus,
            processedAt:
              status === "PAID" || status === "REJECTED"
                ? new Date()
                : null
          }
        });

        await tx.adminLog.create({
          data: {
            actorId: admin.id,
            action: "SELLER_PAYOUT_STATUS_CHANGED",
            targetType: "SellerPayout",
            targetId: payoutId,
            details: {
              storeName: current.seller.storeName,
              amount: Number(current.amount),
              previousStatus: current.status,
              newStatus: status,
              reason: reason || null
            }
          }
        });

        return updated;
      });

      return NextResponse.json({
        success: true,
        message: "وضعیت تسویه به‌روزرسانی شد",
        payout
      });
    }

    return NextResponse.json(
      { success: false, message: "عملیات ناشناخته است" },
      { status: 400 }
    );
  } catch (error) {
    console.error("ADMIN_FINANCE_PATCH:", error);

    if (error instanceof Error) {
      if (["SELLER_NOT_FOUND", "PAYOUT_NOT_FOUND"].includes(error.message)) {
        return NextResponse.json(
          { success: false, message: "رکورد پیدا نشد" },
          { status: 404 }
        );
      }

      if (error.message === "INVALID_PAYOUT_TRANSITION") {
        return NextResponse.json(
          { success: false, message: "تغییر وضعیت مجاز نیست" },
          { status: 409 }
        );
      }
    }

    return NextResponse.json(
      { success: false, message: "عملیات مالی انجام نشد" },
      { status: 400 }
    );
  }
}
