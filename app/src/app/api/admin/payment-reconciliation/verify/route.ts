import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { inquireZibalPayment, tomanToRial, verifyZibalPayment } from "@/lib/zibal";
import { getZibalInquiryDecision, getZibalVerificationDecision } from "@/lib/zibal-verification.mjs";
import { settleTorobPayPayment, verifyTorobPayPayment } from "@/lib/torobpay";
import { getTorobPaySettlementDecision, getTorobPayVerificationDecision } from "@/lib/torobpay-verification.mjs";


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
export async function POST(request: Request) {
  try {
    const admin = await requirePermission("finance.manage");
    let body: unknown;
    try {
      body = await readRequestBody(request);
      if (!body) return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    } catch {
      return NextResponse.json({ success: false, error: "بدنه درخواست معتبر نیست." }, { status: 400 });
    }

    if (!body || typeof body !== "object" || Array.isArray(body) ||
      typeof (body as Record<string, unknown>).paymentId !== "string") {
      return NextResponse.json({ success: false, error: "شناسه پرداخت معتبر نیست." }, { status: 400 });
    }

    const paymentId = (body as { paymentId: string }).paymentId.trim();
    if (!paymentId || paymentId.length > 128) {
      return NextResponse.json({ success: false, error: "شناسه پرداخت معتبر نیست." }, { status: 400 });
    }

    const action = (body as Record<string, unknown>).action;
    if (action === "MARK_FAILED_MANUAL") {
      const evidenceValue = (body as Record<string, unknown>).evidence;
      const evidence = typeof evidenceValue === "string" ? evidenceValue.trim() : "";
      if (evidence.length < 10 || evidence.length > 500) {
        return NextResponse.json({ success: false, error: "شرح بررسی پنل پذیرنده باید بین ۱۰ تا ۵۰۰ نویسه باشد." }, { status: 400 });
      }

      const result = await prisma.$transaction(async (tx) => {
        const current = await tx.payment.findUnique({ where: { id: paymentId } });
        if (!current) throw new Error("PAYMENT_NOT_FOUND_DURING_RECONCILIATION");
        const requestResultUnknown = ["ZIBAL_REQUESTING", "TOROBPAY_REQUESTING"].includes(current.gateway || "") && current.referenceId === null;
        const torobPaySettlementUnknown = current.gateway === "TOROBPAY_SETTLING" && Boolean(current.referenceId);
        // For an ambiguous settlement, updatedAt is refreshed by the atomic
        // TOROBPAY -> TOROBPAY_SETTLING claim. Waiting from createdAt could
        // allow a manual failure to race a newly-started provider settle call.
        const recoveryStartedAt = torobPaySettlementUnknown ? current.updatedAt : current.createdAt;
        if (current.status !== "PENDING" || (!requestResultUnknown && !torobPaySettlementUnknown) ||
          Date.now() - recoveryStartedAt.getTime() < 10 * 60 * 1000) {
          throw new Error("MANUAL_FAILURE_NOT_ALLOWED");
        }

        const previousGateway = current.gateway!;
        const finalGateway = previousGateway === "ZIBAL_REQUESTING" ? "ZIBAL" : "TOROBPAY";
        const changed = await tx.payment.updateMany({
          where: {
            id: paymentId,
            status: "PENDING",
            gateway: previousGateway,
            referenceId: current.referenceId,
          },
          data: { status: "FAILED", gateway: finalGateway },
        });
        if (changed.count !== 1) throw new Error("MANUAL_FAILURE_NOT_ALLOWED");

        await tx.adminLog.create({
          data: {
            actorId: admin.id,
            action: `${finalGateway}_PAYMENT_MANUALLY_MARKED_FAILED`,
            targetType: "Payment",
            targetId: paymentId,
            details: {
              evidence,
              confirmation: "Admin checked the provider merchant panel and confirmed no payment was received",
              previousGateway,
              newStatus: "FAILED",
              performedAt: new Date().toISOString(),
            },
          },
        });
        return true;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

      return NextResponse.json({
        success: result,
        finalStatus: "FAILED",
        message: "عدم دریافت وجه طبق بررسی مدیر در پنل پذیرنده ثبت شد؛ سفارش امکان تلاش مجدد پرداخت دارد.",
      });
    }

    if (action === "MARK_SUCCESS_MANUAL") {
      const evidenceValue = (body as Record<string, unknown>).evidence;
      const evidence = typeof evidenceValue === "string" ? evidenceValue.trim() : "";
      if (evidence.length < 10 || evidence.length > 500) {
        return NextResponse.json({ success: false, error: "شرح بررسی پنل پذیرنده باید بین ۱۰ تا ۵۰۰ نویسه باشد." }, { status: 400 });
      }

      const result = await prisma.$transaction(async (tx) => {
        const current = await tx.payment.findUnique({
          where: { id: paymentId },
          include: { order: { include: { payments: true } } },
        });
        if (!current) throw new Error("PAYMENT_NOT_FOUND_DURING_RECONCILIATION");
        if (current.status !== "PENDING" || current.gateway !== "TOROBPAY_SETTLING" ||
          !current.referenceId || !current.transactionId ||
          Date.now() - current.updatedAt.getTime() < 10 * 60 * 1000 ||
          current.order.status !== "PENDING" ||
          !current.amount.equals(current.order.totalAmount) ||
          current.order.payments.some((item) => item.id !== current.id && item.status === "SUCCESS")) {
          throw new Error("MANUAL_SUCCESS_NOT_ALLOWED");
        }

        const changed = await tx.payment.updateMany({
          where: {
            id: paymentId,
            status: "PENDING",
            gateway: "TOROBPAY_SETTLING",
            referenceId: current.referenceId,
            transactionId: current.transactionId,
          },
          data: { status: "SUCCESS", gateway: "TOROBPAY", paidAt: new Date() },
        });
        if (changed.count !== 1) throw new Error("MANUAL_SUCCESS_NOT_ALLOWED");

        const orderChanged = await tx.order.updateMany({
          where: { id: current.orderId, status: "PENDING" },
          data: { status: "CONFIRMED" },
        });
        if (orderChanged.count !== 1) throw new Error("MANUAL_SUCCESS_NOT_ALLOWED");

        await tx.adminLog.create({
          data: {
            actorId: admin.id,
            action: "TOROBPAY_PAYMENT_MANUALLY_MARKED_SUCCESS",
            targetType: "Payment",
            targetId: paymentId,
            details: {
              evidence,
              confirmation: "Admin checked the TorobPay merchant panel and confirmed the payment was successfully settled",
              transactionId: current.transactionId,
              orderNumber: current.order.orderNumber,
              previousGateway: "TOROBPAY_SETTLING",
              newStatus: "SUCCESS",
              performedAt: new Date().toISOString(),
            },
          },
        });
        return true;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

      return NextResponse.json({
        success: result,
        finalStatus: "SUCCESS",
        message: "پرداخت پس از بررسی پنل پذیرنده به‌صورت دستی تأیید و سفارش نهایی شد.",
      });
    }

    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
      include: { order: { include: { payments: true } } },
    });

    if (!payment) {
      return NextResponse.json({ success: false, error: "پرداخت پیدا نشد." }, { status: 404 });
    }
    if (payment.status === "PENDING" && payment.gateway === "TOROBPAY" && payment.referenceId) {
      if (!payment.amount.equals(payment.order.totalAmount)) {
        return NextResponse.json({ success: false, error: "مبلغ پرداخت ترب‌پی با مبلغ سفارش یکسان نیست؛ بررسی دستی لازم است." }, { status: 409 });
      }
      const verified = await verifyTorobPayPayment(payment.referenceId);
      if (getTorobPayVerificationDecision(verified, Number(payment.amount) * 10, payment.transactionId || "") !== "SETTLE") {
        return NextResponse.json({ success: true, finalStatus: "PENDING", message: "پاسخ تأیید ترب‌پی با سفارش تطبیق ندارد؛ پرداخت برای بررسی دستی باقی ماند." });
      }
      const claim = await prisma.payment.updateMany({
        where: {
          id: payment.id,
          status: "PENDING",
          gateway: "TOROBPAY",
          referenceId: payment.referenceId,
          transactionId: payment.transactionId,
        },
        data: { gateway: "TOROBPAY_SETTLING" },
      });
      if (claim.count !== 1) {
        return NextResponse.json({ success: true, finalStatus: "PENDING", message: "این پرداخت هم‌زمان در مسیر دیگری در حال تسویه یا بررسی است؛ دوباره تلاش نکنید." }, { status: 409 });
      }

      const settled = await settleTorobPayPayment(payment.referenceId);
      if (getTorobPaySettlementDecision(settled, payment.transactionId || "") !== "SETTLE") {
        return NextResponse.json({ success: true, finalStatus: "PENDING", message: "تأیید اولیه انجام شد اما تسویه ترب‌پی قطعی نیست؛ وضعیت پرداخت تغییر نکرد." });
      }
      const providerTransactionId = settled.response?.transactionId;
      const finalStatus = await prisma.$transaction(async (tx) => {
        const current = await tx.payment.findUnique({ where: { id: payment.id }, include: { order: { include: { payments: true } } } });
        if (!current) throw new Error("PAYMENT_NOT_FOUND_DURING_RECONCILIATION");
        if (current.status === "SUCCESS") return "SUCCESS" as const;
        if (current.status !== "PENDING" || current.gateway !== "TOROBPAY_SETTLING" || current.referenceId !== payment.referenceId || current.transactionId !== payment.transactionId ||
          current.order.status !== "PENDING" || current.order.payments.some((item) => item.id !== current.id && item.status === "SUCCESS")) return "PENDING" as const;
        const changed = await tx.payment.updateMany({
          where: { id: current.id, status: "PENDING", gateway: "TOROBPAY_SETTLING", referenceId: payment.referenceId, transactionId: payment.transactionId },
          data: {
            status: "SUCCESS",
            gateway: "TOROBPAY",
            paidAt: new Date(),
          },
        });
        if (changed.count !== 1) return "PENDING" as const;
        const orderChanged = await tx.order.updateMany({ where: { id: current.orderId, status: "PENDING" }, data: { status: "CONFIRMED" } });
        if (orderChanged.count !== 1) throw new Error("ORDER_STATUS_CHANGED_DURING_TOROBPAY_RECONCILIATION");
        await tx.adminLog.create({
          data: { actorId: admin.id, action: "TOROBPAY_PAYMENT_RECONCILED", targetType: "Payment", targetId: payment.id,
            details: { orderNumber: payment.order.orderNumber, providerTransactionId: providerTransactionId == null ? null : String(providerTransactionId), finalStatus: "SUCCESS", performedAt: new Date().toISOString() } },
        });
        return "SUCCESS" as const;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return NextResponse.json({ success: true, finalStatus, message: finalStatus === "SUCCESS"
        ? "پرداخت ترب‌پی پس از تأیید و تسویه سمت سرور ثبت شد."
        : "وضعیت سفارش هم‌زمان تغییر کرده؛ پرداخت برای بررسی باقی ماند." });
    }

    if (payment.status !== "PENDING" || payment.gateway !== "ZIBAL" || !payment.referenceId ||
      !/^\d+$/.test(payment.referenceId)) {
      return NextResponse.json({ success: false, error: "این پرداخت شناسه پیگیری قابل استعلام ندارد." }, { status: 409 });
    }

    if (!payment.amount.equals(payment.order.totalAmount)) {
      return NextResponse.json({ success: false, error: "مبلغ پرداخت با مبلغ سفارش یکسان نیست؛ این مورد نیازمند بررسی دستی است." }, { status: 409 });
    }

    const trackId = Number(payment.referenceId);
    if (!Number.isSafeInteger(trackId) || trackId <= 0) {
      return NextResponse.json({ success: false, error: "شناسه پیگیری ذخیره‌شده معتبر نیست." }, { status: 409 });
    }

    const verified = await verifyZibalPayment(trackId);
    const expectedAmountRial = tomanToRial(Number(payment.amount));
    let settlementEvidence = verified;
    let decision = getZibalVerificationDecision(verified, expectedAmountRial, payment.order.orderNumber);
    if (verified.result === 201) {
      settlementEvidence = await inquireZibalPayment(trackId);
      decision = getZibalInquiryDecision(settlementEvidence, expectedAmountRial, payment.order.orderNumber);
    }
    const finalStatus = await prisma.$transaction(async (tx) => {
      let status: "SUCCESS" | "FAILED" | "PENDING" = "PENDING";
      const current = await tx.payment.findUnique({
        where: { id: payment.id },
        include: { order: { include: { payments: true } } },
      });

      if (!current) throw new Error("PAYMENT_NOT_FOUND_DURING_RECONCILIATION");
      if (current.status === "SUCCESS") {
        status = "SUCCESS";
      } else if (current.status === "PENDING" && current.gateway === "ZIBAL" &&
        current.referenceId === String(trackId)) {
        if (decision === "SETTLE" && current.order.status === "PENDING" &&
          !current.order.payments.some((item) => item.id !== current.id && item.status === "SUCCESS")) {
          const changed = await tx.payment.updateMany({
            where: { id: current.id, status: "PENDING", gateway: "ZIBAL", referenceId: String(trackId) },
            data: {
              status: "SUCCESS",
              transactionId: settlementEvidence.refNumber == null ? null : String(settlementEvidence.refNumber),
              paidAt: settlementEvidence.paidAt ? new Date(settlementEvidence.paidAt) : new Date(),
            },
          });
          if (changed.count === 1) {
            const orderChanged = await tx.order.updateMany({
              where: { id: current.orderId, status: "PENDING" },
              data: { status: "CONFIRMED" },
            });
            if (orderChanged.count !== 1) {
              throw new Error("ORDER_STATUS_CHANGED_DURING_RECONCILIATION");
            }
            status = "SUCCESS";
          }
        } else if (decision === "FAILED") {
          const changed = await tx.payment.updateMany({
            where: { id: current.id, status: "PENDING", gateway: "ZIBAL", referenceId: String(trackId) },
            data: { status: "FAILED" },
          });
          if (changed.count === 1) status = "FAILED";
        }
      }

      await tx.adminLog.create({
        data: {
          actorId: admin.id,
          action: "ZIBAL_PAYMENT_RECONCILED",
          targetType: "Payment",
          targetId: payment.id,
          details: {
            orderNumber: payment.order.orderNumber,
            trackId,
            decision,
            finalStatus: status,
            providerResult: verified.result ?? null,
            providerMessage: verified.message ?? null,
            providerAmountRial: verified.amount ?? null,
            inquiryResult: settlementEvidence === verified ? null : settlementEvidence.result ?? null,
            inquiryStatus: settlementEvidence === verified ? null : settlementEvidence.status ?? null,
            inquiryAmountRial: settlementEvidence === verified ? null : settlementEvidence.amount ?? null,
            inquiryOrderId: settlementEvidence === verified ? null : settlementEvidence.orderId ?? null,
            expectedAmountRial,
            refNumber: verified.refNumber == null ? null : String(verified.refNumber),
            performedAt: new Date().toISOString(),
          },
        },
      });
      return status;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({
      success: true,
      decision,
      finalStatus,
      message: decision === "SETTLE" && finalStatus === "SUCCESS"
        ? "پرداخت با استعلام مستقیم زیبال و تطبیق مبلغ تأیید شد."
        : decision === "FAILED" && finalStatus === "FAILED"
          ? "زیبال عدم پرداخت را صریحاً اعلام کرد؛ تلاش پرداخت ناموفق شد."
          : "نتیجه همچنان مبهم است و پرداخت برای بررسی دستی باز می‌ماند.",
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json({ success: false, error: "هم‌زمان وضعیت پرداخت تغییر کرده است؛ فهرست را تازه‌سازی کنید." }, { status: 409 });
    }
    const message = error instanceof Error ? error.message : "";
    if (message === "MANUAL_FAILURE_NOT_ALLOWED") {
      return NextResponse.json({ success: false, error: "این پرداخت شرایط ثبت عدم پرداخت دستی را ندارد یا قبلاً تغییر کرده است." }, { status: 409 });
    }
    if (message === "MANUAL_SUCCESS_NOT_ALLOWED") {
      return NextResponse.json({ success: false, error: "این پرداخت شرایط تأیید دستی را ندارد، سفارش تغییر کرده یا قبلاً پرداخت شده است." }, { status: 409 });
    }
    const status = message === "UNAUTHORIZED" ? 401 : message === "FORBIDDEN" ? 403 : 502;
    console.error("ADMIN_ZIBAL_RECONCILIATION_VERIFY:", error);
    return NextResponse.json({
      success: false,
      error: status === 502 ? "استعلام زیبال انجام نشد؛ وضعیت پرداخت تغییر نکرده است." : "دسترسی غیرمجاز",
    }, { status });
  }
}
