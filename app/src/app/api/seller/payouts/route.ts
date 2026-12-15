import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isPayoutAmountWithinAvailable, normalizePayoutAmount } from "@/lib/payout-validation.mjs";
import { normalizeIranianSheba } from "@/lib/iranian-sheba.mjs";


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
    select: { id: true, bankAccountHolder: true, bankName: true, shebaNumber: true },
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
      bankDetails: { accountHolder: seller.bankAccountHolder, bankName: seller.bankName, shebaNumber: seller.shebaNumber },
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("SELLER_PAYOUTS_GET:", error);
    return NextResponse.json({ success: false, message: "دریافت اطلاعات تسویه ناموفق بود." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const seller = await getApprovedSeller();
    if (!seller) return NextResponse.json({ success: false, message: "دسترسی فروشنده تأییدشده لازم است." }, { status: 403 });
    const body = await readRequestBody(request);
    if (!body) return NextResponse.json({ success: false, message: "اطلاعات درخواست معتبر نیست." }, { status: 400 });

    const accountHolder = typeof body.accountHolder === "string" ? body.accountHolder.trim() : "";
    const bankName = typeof body.bankName === "string" ? body.bankName.trim() : "";
    const shebaNumber = normalizeIranianSheba(typeof body.shebaNumber === "string" ? body.shebaNumber : "");
    if (accountHolder.length < 3 || accountHolder.length > 100 || bankName.length < 2 || bankName.length > 80 || !shebaNumber) {
      return NextResponse.json({ success: false, message: "نام صاحب حساب، نام بانک و شماره شبای معتبر الزامی است." }, { status: 400 });
    }

    const updated = await prisma.sellerProfile.update({
      where: { id: seller.id },
      data: { bankAccountHolder: accountHolder, bankName, shebaNumber },
      select: { bankAccountHolder: true, bankName: true, shebaNumber: true },
    });
    return NextResponse.json({ success: true, message: "اطلاعات حساب بانکی ذخیره شد.", bankDetails: { accountHolder: updated.bankAccountHolder, bankName: updated.bankName, shebaNumber: updated.shebaNumber } });
  } catch (error) {
    console.error("SELLER_PAYOUT_BANK_DETAILS_PATCH:", error);
    return NextResponse.json({ success: false, message: "ذخیره اطلاعات حساب بانکی ناموفق بود." }, { status: 500 });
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
    if (!seller.shebaNumber || !seller.bankAccountHolder || !seller.bankName) {
      return NextResponse.json({ success: false, message: "ابتدا اطلاعات حساب بانکی خود را ثبت کنید." }, { status: 409 });
    }

    const payout = await prisma.$transaction(async (tx) => {
      const balance = await getBalance(seller.id, tx);
      if (!isPayoutAmountWithinAvailable(normalizedAmount, balance.available.toString())) {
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
