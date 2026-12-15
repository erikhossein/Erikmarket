import { NextResponse } from "next/server";
import { Prisma, PayoutStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getAdminApiErrorStatus } from "@/lib/admin-api-errors.mjs";
import { normalizeTransferReference } from "@/lib/payout-validation.mjs";
import { isAllowedPayoutTransition } from "@/lib/payout-transition.mjs";


async function readRequestBody(request: Request): Promise<Record<string, unknown> | null> {
  const reader = request.body?.getReader();
  if (!reader) return null;

  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 16 * 1024) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }

  try {
    const raw = Buffer.concat(chunks).toString("utf8");
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === "object" && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}
export async function GET() {
  try {
    await requirePermission("finance.view");

    const [sellers, payouts, payments, items, payoutsPending, payoutsApproved, payoutsPaid, sellerRefunds, refundedReturns] = await Promise.all([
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
              bankAccountHolder: true,
              bankName: true,
              shebaNumber: true,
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
      }),
      prisma.sellerRefund.groupBy({
        by: ["sellerId"],
        _sum: { amount: true }
      }),
      prisma.returnRequest.aggregate({
        where: { status: "REFUNDED" },
        _sum: { refundDraftAmount: true, refundShippingAmount: true }
      })
    ]);

    const zero = new Prisma.Decimal(0);
    const grossSales = items.reduce(
      (sum, item) => sum.add(new Prisma.Decimal(item.unitPrice.toString()).mul(item.quantity)),
      zero
    );
    const sellerShare = items.reduce(
      (sum, item) => sum.add(new Prisma.Decimal(item.sellerAmount.toString())),
      zero
    );

    const sumBySeller = (rows: Array<{ sellerId: string; _sum: { amount: Prisma.Decimal | null } }>) =>
      new Map(rows.map(row => [row.sellerId, row._sum.amount ?? zero]));
    const pendingBySeller = sumBySeller(payoutsPending);
    const approvedBySeller = sumBySeller(payoutsApproved);
    const paidBySeller = sumBySeller(payoutsPaid);
    const refundedBySeller = sumBySeller(sellerRefunds);
    const totalRefunded = (refundedReturns._sum.refundDraftAmount ?? zero)
      .sub(refundedReturns._sum.refundShippingAmount ?? zero);
    const totalShippingRefunded = refundedReturns._sum.refundShippingAmount ?? zero;
    const totalSellerRefunded = sellerRefunds.reduce(
      (sum, row) => sum.add(row._sum.amount ?? zero),
      zero
    );
    const earnedBySeller = new Map<string, Prisma.Decimal>();
    for (const item of items) {
      earnedBySeller.set(
        item.sellerId,
        (earnedBySeller.get(item.sellerId) ?? zero).add(new Prisma.Decimal(item.sellerAmount.toString()))
      );
    }
    const sellerBalances = sellers.map(seller => {
      const earnedGross = earnedBySeller.get(seller.id) ?? zero;
      const earned = earnedGross.sub(refundedBySeller.get(seller.id) ?? zero);
      const pending = pendingBySeller.get(seller.id) ?? zero;
      const approved = approvedBySeller.get(seller.id) ?? zero;
      const paid = paidBySeller.get(seller.id) ?? zero;
      return {
        sellerId: seller.id,
        earned: earned.toString(),
        pending: pending.toString(),
        approved: approved.toString(),
        paid: paid.toString(),
        reserved: pending.add(approved).toString(),
        available: earned.sub(pending).sub(approved).sub(paid).toString()
      };
    });

    const sumStatus = (
      rows: Array<{ _sum: { amount: Prisma.Decimal | null } }>
    ) => rows.reduce((sum, row) => sum.add(row._sum.amount ?? zero), zero);

    return NextResponse.json({
      success: true,
      sellers,
      payouts,
      payments,
      sellerBalances,
      summary: {
        grossSales: grossSales.sub(totalRefunded).toString(),
        shippingRefunded: totalShippingRefunded.toString(),
        sellerShare: sellerShare.sub(totalSellerRefunded).toString(),
        platformShare: grossSales.sub(totalRefunded).sub(sellerShare.sub(totalSellerRefunded)).toString(),
        deliveredItems: items.length,
        sellerCount: sellers.length,
        approvedSellerCount: sellers.filter(
          s => s.status === "APPROVED"
        ).length,
        payoutTotals: {
          pending: sumStatus(payoutsPending).toString(),
          approved: sumStatus(payoutsApproved).toString(),
          paid: sumStatus(payoutsPaid).toString()
        }
      }
    }, {
      headers: { "Cache-Control": "private, no-store, max-age=0" }
    });
  } catch (error) {
    console.error("ADMIN_FINANCE_GET:", error);
    return NextResponse.json(
      { success: false, message: getAdminApiErrorStatus(error) === 401 ? "ابتدا وارد حساب شوید" : getAdminApiErrorStatus(error) === 403 ? "دسترسی غیرمجاز" : "دریافت اطلاعات مالی ناموفق بود" },
      { status: getAdminApiErrorStatus(error) }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requirePermission("finance.manage");
    const body: unknown = await readRequestBody(request);
    if (!body) return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });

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
        if (!isAllowedPayoutTransition(current.status, nextStatus)) {
          throw new Error("INVALID_PAYOUT_TRANSITION");
        }

        if (nextStatus === "APPROVED" || nextStatus === "PAID") {
          // Recheck the seller's currently eligible earnings before approval
          // and again before marking a bank transfer as paid. Exclude this payout
          // because it is being evaluated now, and count every other open/paid
          // payout against the seller's balance.
          const [earned, refunds, otherPayouts] = await Promise.all([
            tx.orderItem.aggregate({
              where: {
                sellerId: current.sellerId,
                order: {
                  status: "DELIVERED",
                  payments: { some: { status: "SUCCESS" } },
                },
              },
              _sum: { sellerAmount: true },
            }),
            tx.sellerRefund.aggregate({
              where: { sellerId: current.sellerId },
              _sum: { amount: true },
            }),
            tx.sellerPayout.aggregate({
              where: {
                sellerId: current.sellerId,
                id: { not: payoutId },
                status: { in: ["PENDING", "APPROVED", "PAID"] },
              },
              _sum: { amount: true },
            }),
          ]);

          const earnedAmount = (earned._sum.sellerAmount ?? new Prisma.Decimal(0))
            .sub(refunds._sum.amount ?? new Prisma.Decimal(0));
          const alreadyCommitted = otherPayouts._sum.amount ?? new Prisma.Decimal(0);
          const remainingBeforeThisPayout = earnedAmount.sub(alreadyCommitted);
          if (remainingBeforeThisPayout.lessThan(current.amount)) {
            throw new Error("PAYOUT_EXCEEDS_EARNED_BALANCE");
          }
        }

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
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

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

      if (error.message === "PAYOUT_EXCEEDS_EARNED_BALANCE") {
        return NextResponse.json(
          { success: false, message: "مبلغ این تسویه از مانده قابل پرداخت فروشنده بیشتر است؛ وضعیت درآمد و تسویه‌های دیگر را بررسی کنید" },
          { status: 409 }
        );
      }

    }

    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json(
        { success: false, message: "اطلاعات مالی هم‌زمان تغییر کرده است؛ صفحه را تازه‌سازی و دوباره تلاش کنید" },
        { status: 409 }
      );
    }

    const status = getAdminApiErrorStatus(error);
    return NextResponse.json(
      {
        success: false,
        message: status === 401 ? "ابتدا وارد حساب شوید" :
          status === 403 ? "اجازه مدیریت امور مالی را ندارید" :
          status === 404 ? "رکورد موردنظر پیدا نشد" :
          status === 409 ? "اطلاعات مالی هم‌زمان تغییر کرده است؛ صفحه را تازه‌سازی کنید" :
          "عملیات مالی انجام نشد"
      },
      { status }
    );
  }
}
