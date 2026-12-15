import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { normalizePayoutAmount } from "@/lib/payout-validation.mjs";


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
async function getApprovedSeller() {
  const session = await getSession();
  if (!session?.userId) return null;

  return prisma.sellerProfile.findFirst({
    where: {
      userId: session.userId,
      status: "APPROVED",
      user: { status: "ACTIVE" },
    },
    select: { id: true },
  });
}

async function getBalance(sellerId: string, db: typeof prisma | Prisma.TransactionClient) {
  const [earned, refunds, payouts] = await Promise.all([
    db.orderItem.aggregate({
      where: {
        sellerId,
        order: {
          status: "DELIVERED",
          payments: { some: { status: "SUCCESS" } },
        },
      },
      _sum: { sellerAmount: true },
    }),
    db.sellerRefund.aggregate({
      where: { sellerId },
      _sum: { amount: true },
    }),
    db.sellerPayout.groupBy({
      by: ["status"],
      where: {
        sellerId,
        status: { in: ["PENDING", "APPROVED", "PAID"] },
      },
      _sum: { amount: true },
    }),
  ]);

  const amountFor = (status: string) =>
    payouts.find((item) => item.status === status)?._sum.amount ?? new Prisma.Decimal(0);

  const earnedGross = earned._sum.sellerAmount ?? new Prisma.Decimal(0);
  const refunded = refunds._sum.amount ?? new Prisma.Decimal(0);
  const earnedAmount = earnedGross.sub(refunded);
  const pending = amountFor("PENDING");
  const approved = amountFor("APPROVED");
  const paid = amountFor("PAID");
  const available = earnedAmount.sub(pending).sub(approved).sub(paid);

  return { earned: earnedAmount, pending, approved, paid, available };
}

export async function GET() {
  try {
    const seller = await getApprovedSeller();
    if (!seller) {
      return NextResponse.json({ success: false, message: "دسترسی فروشنده تأییدشده لازم است." }, { status: 403 });
    }

    const [balance, payouts] = await Promise.all([
      getBalance(seller.id, prisma),
      prisma.sellerPayout.findMany({
        where: { sellerId: seller.id },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
    ]);

    return NextResponse.json({
      success: true,
      balance: Object.fromEntries(
        Object.entries(balance).map(([key, value]) => [key, value.toString()])
      ),
      payouts,
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("SELLER_PAYOUTS_GET:", error);
    return NextResponse.json({ success: false, message: "دریافت اطلاعات تسویه ناموفق بود." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const seller = await getApprovedSeller();
    if (!seller) {
      return NextResponse.json({ success: false, message: "دسترسی فروشنده تأییدشده لازم است." }, { status: 403 });
    }

    const body: unknown = await readRequestBody(request);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ success: false, message: "درخواست نامعتبر است." }, { status: 400 });
    }

    const normalizedAmount = normalizePayoutAmount((body as Record<string, unknown>).amount);
    if (!normalizedAmount) {
      return NextResponse.json(
        { success: false, message: "مبلغ باید مثبت، حداکثر دو رقم اعشار و در محدوده مجاز باشد." },
        { status: 400 }
      );
    }
    const amount = new Prisma.Decimal(normalizedAmount);

    const payout = await prisma.$transaction(async (tx) => {
      const balance = await getBalance(seller.id, tx);
      if (amount.gt(balance.available)) {
        throw new Error("INSUFFICIENT_AVAILABLE_BALANCE");
      }

      return tx.sellerPayout.create({
        data: {
          sellerId: seller.id,
          amount,
          status: "PENDING",
          description: "درخواست تسویه توسط فروشنده",
        },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({
      success: true,
      message: "درخواست تسویه با موفقیت ثبت شد.",
      payout,
    }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "INSUFFICIENT_AVAILABLE_BALANCE") {
      return NextResponse.json({ success: false, message: "موجودی قابل تسویه کافی نیست." }, { status: 400 });
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json({ success: false, message: "درخواست هم‌زمان دیگری ثبت شده است؛ موجودی را تازه‌سازی و دوباره تلاش کنید." }, { status: 409 });
    }

    console.error("SELLER_PAYOUTS_POST:", error);
    return NextResponse.json({ success: false, message: "ثبت درخواست تسویه ناموفق بود." }, { status: 500 });
  }
}
