import { NextResponse } from "next/server";
import { Prisma, PayoutStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { normalizeTransferReference } from "@/lib/payout-validation.mjs";

export async function GET() {
  try {
    await requirePermission("finance.view");

    const [sellers, payouts, payments, items, payoutsPending, payoutsApproved, payoutsPaid] = await Promise.all([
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
              user: { select: { name: true, email: true, phone: true } }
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
        where: {
          order: {
            status: "DELIVERED",
            payments: { some: { status: "SUCCESS" } }
          }
        },
        select: {
          sellerId: true,
          quantity: true,
          unitPrice: true,
          sellerAmount: true
        }
      }),
      prisma.sellerPayout.groupBy({
        by: ["sellerId"],
        where: { status: "PENDING" },
        _sum: { amount: true }
      }),
      prisma.sellerPayout.groupBy({
        by: ["sellerId"],
        where: { status: "APPROVED" },
        _sum: { amount: true }
      }),
      prisma.sellerPayout.groupBy({
        by: ["sellerId"],
        where: { status: "PAID" },
        _sum: { amount: true }
      })
    ]);

    const grossSales = items.reduce(
      (sum, item) => sum + Number(item.unitPrice) * item.quantity, 0
    );

    const sellerShare = items.reduce(
      (sum, item) => sum + Number(item.sellerAmount), 0
    );

    const sumBySeller = (rows: Array<{ sellerId: string; _sum: { amount: Prisma.Decimal | null } }>) =>
      new Map(rows.map(row => [row.sellerId, Number(row._sum.amount || 0)]));
    const pendingBySeller = sumBySeller(payoutsPending);
    const approvedBySeller = sumBySeller(payoutsApproved);
    const paidBySeller = sumBySeller(payoutsPaid);
    const earnedBySeller = new Map<string, number>();
    for (const item of items) {
      earnedBySeller.set(
        item.sellerId,
        (earnedBySeller.get(item.sellerId) || 0) + Number(item.sellerAmount)
      );
    }
    const sellerBalances = sellers.map(seller => {
      const earned = earnedBySeller.get(seller.id) || 0;
      const pending = pendingBySeller.get(seller.id) || 0;
      const approved = approvedBySeller.get(seller.id) || 0;
      const paid = paidBySeller.get(seller.id) || 0;
      return {
        sellerId: seller.id,
        earned,
        pending,
        approved,
        paid,
        reserved: pending + approved,
        available: earned - pending - approved - paid
      };
    });

    const sumStatus = (
      rows: Array<{ _sum: { amount: Prisma.Decimal | null } }>
    ) => rows.reduce((sum, row) => sum + Number(row._sum.amount || 0), 0);

    return NextResponse.json({
      success: true,
      sellers,
      payouts,
      payments,
      sellerBalances,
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
          pending: sumStatus(payoutsPending),
          approved: sumStatus(payoutsApproved),
          paid: sumStatus(payoutsPaid)
        }
      }
    }, {
      headers: { "Cache-Control": "private, no-store, max-age=0" }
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
    const body: unknown = await request.json();

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, message: "درخواست نامعتبر است" },
        { status: 400 }
      );
    }

    const input = body as Record<string, unknown>;

    if (input.action === "UPDATE_COMMISSION") {
      const sellerId = typeof input.sellerId === "string" ? input.sellerId : "";
      const rate = Number(input.commissionRate);

      if (
        !sellerId ||
        !Number.isFinite(rate) ||
        rate < 0 ||
        rate > 100 ||
        Math.round(rate * 100) !== rate * 100
      ) {
        return NextResponse.json(
          { success: false, message: "درصد کمیسیون باید بین صفر تا صد و حداکثر با دو رقم اعشار باشد" },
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
          data: { commissionRate: new Prisma.Decimal(rate).toDecimalPlaces(2) }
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

    if (input.action === "UPDATE_PAYOUT") {
      const payoutId = typeof input.payoutId === "string" ? input.payoutId : "";
      const status = typeof input.status === "string" ? input.status : "";
      const reason = typeof input.reason === "string" ? input.reason.trim().slice(0, 1000) : "";
      const transferReference = normalizeTransferReference(input.transferReference);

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

      if (status === "PAID" && !transferReference) {
        return NextResponse.json(
          { success: false, message: "شماره پیگیری یا شناسه انتقال بانکی برای ثبت پرداخت الزامی است" },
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

        const nextStatus = status as PayoutStatus;
        const allowed =
          (current.status === "PENDING" &&
            (nextStatus === "APPROVED" || nextStatus === "REJECTED")) ||
          (current.status === "APPROVED" && nextStatus === "PAID");

        if (!allowed) throw new Error("INVALID_PAYOUT_TRANSITION");

        // Compare-and-set prevents two administrators from processing the same
        // payout concurrently based on a stale status read.
        const changed = await tx.sellerPayout.updateMany({
          where: { id: payoutId, status: current.status },
          data: {
            status: nextStatus,
            processedAt: new Date(),
            ...(nextStatus === "PAID" ? { transferReference } : {})
          }
        });

        if (changed.count !== 1) throw new Error("INVALID_PAYOUT_TRANSITION");

        const updated = await tx.sellerPayout.findUniqueOrThrow({
          where: { id: payoutId }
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
              newStatus: nextStatus,
              reason: reason || null,
              transferReference: nextStatus === "PAID" ? transferReference : null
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
          { success: false, message: "این تسویه قبلاً تغییر کرده یا تغییر وضعیت مجاز نیست؛ اطلاعات را تازه‌سازی کنید" },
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
