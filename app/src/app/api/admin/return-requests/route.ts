import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { normalizePayoutAmount, normalizeTransferReference } from "@/lib/payout-validation.mjs";
import { allocateSellerRefund, calculateIncrementalSellerShare } from "@/lib/seller-refund-allocation.mjs";
import { calculateRefundBreakdown } from "@/lib/refund-breakdown.mjs";
import { calculateRemainingRefundBudget } from "@/lib/refund-budget.mjs";
import { isReturnRefundProcessable } from "@/lib/return-refund-policy.mjs";
import { getAdminApiErrorStatus } from "@/lib/admin-api-errors.mjs";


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
const transitions: Record<string, string[]> = {
  PENDING: ["APPROVED", "REJECTED"],
  APPROVED: ["RECEIVED"],
  REJECTED: [],
  RECEIVED: [],
  REFUNDED: [],
};

export async function GET() {
  try {
    await requirePermission("orders.view");
    const canViewFinance = (await hasPermission("finance.view")) || (await hasPermission("finance.manage"));
    const requests = await prisma.returnRequest.findMany({
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        order: { select: { id: true, orderNumber: true, status: true, totalAmount: true, shippingAmount: true } },
        sellerNotes: {
          include: { seller: { select: { id: true, storeName: true } } },
          orderBy: { updatedAt: "desc" },
        },
        items: { include: { orderItem: { select: { productName: true, quantity: true, unitPrice: true } } } },
      },
      orderBy: { createdAt: "desc" },
      take: 300,
    });
    return NextResponse.json({
      success: true,
      returnRequests: requests.map((item) => ({
        ...item,
        items: item.items.map((entry) => ({ id: entry.id, orderItemId: entry.orderItemId, quantity: entry.quantity, productName: entry.orderItem.productName, purchasedQuantity: entry.orderItem.quantity, unitPrice: canViewFinance ? entry.orderItem.unitPrice.toString() : null })),
        refundDraftAmount: canViewFinance ? item.refundDraftAmount?.toString() ?? null : null,
        refundShippingAmount: canViewFinance ? item.refundShippingAmount.toString() : null,
        refundFinancialNote: canViewFinance ? item.refundFinancialNote : null,
        refundTransferReference: canViewFinance ? item.refundTransferReference : null,
        refundPaidAt: canViewFinance ? item.refundPaidAt : null,
      })),
      canManageRefundDraft: await hasPermission("finance.manage"),
      canProcessRefund: await hasPermission("finance.manage"),
    });
  } catch (error) {
    console.error("ADMIN_RETURN_REQUESTS_GET:", error);
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : "دریافت درخواست‌های مرجوعی ناموفق بود" }, { status });
  }
}

export async function PATCH(request: Request) {
  try {
    let body: unknown;
    try {
      body = await readRequestBody(request);
      if (!body) return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    } catch {
      return NextResponse.json({ success: false, message: "بدنه درخواست معتبر نیست" }, { status: 400 });
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ success: false, message: "اطلاعات درخواست نامعتبر است" }, { status: 400 });
    }

    const data = body as Record<string, unknown>;
    const id = typeof data.id === "string" ? data.id.trim() : "";

    if (data.action === "PROCESS_REFUND") {
      const admin = await requirePermission("finance.manage");
      const transferReference = normalizeTransferReference(data.transferReference);
      if (!id || !transferReference) {
        return NextResponse.json({ success: false, message: "شناسه درخواست و شماره پیگیری انتقال معتبر الزامی است" }, { status: 400 });
      }

      const result = await prisma.$transaction(async (tx) => {
        const current = await tx.returnRequest.findUnique({
          where: { id },
          include: {
            items: { include: { orderItem: { select: { id: true, orderId: true, sellerId: true, quantity: true, unitPrice: true, sellerAmount: true } } } },
            order: {
              select: {
                orderNumber: true,
                totalAmount: true,
                subtotal: true,
                shippingAmount: true,
                payments: { where: { status: "SUCCESS" }, select: { amount: true } },
                returnRequests: {
                  where: { status: "REFUNDED" },
                  select: {
                    refundDraftAmount: true,
                    refundShippingAmount: true,
                    items: { select: { orderItemId: true, quantity: true } },
                  },
                },
                items: { select: { id: true, quantity: true, sellerAmount: true } },
              },
            },
          },
        });
        if (!current) throw new Error("RETURN_REQUEST_NOT_FOUND");
        if (!isReturnRefundProcessable({ status: current.status, refundPaidAt: current.refundPaidAt, refundDraftAmount: current.refundDraftAmount?.toString() ?? null })) {
          if (!current.refundDraftAmount || current.refundDraftAmount.lte(0)) throw new Error("REFUND_DRAFT_REQUIRED");
          throw new Error("RETURN_NOT_READY_FOR_REFUND");
        }

        const paidAmount = current.order.payments.reduce(
          (sum, payment) => sum.add(payment.amount),
          new Prisma.Decimal(0)
        );
        const ceiling = current.order.totalAmount.lessThan(paidAmount)
          ? current.order.totalAmount
          : paidAmount;
        const alreadyRefunded = current.order.returnRequests.reduce(
          (sum, item) => sum.add(item.refundDraftAmount ?? new Prisma.Decimal(0)),
          new Prisma.Decimal(0)
        );
        const alreadyRefundedShipping = current.order.returnRequests.reduce(
          (sum, item) => sum.add(item.refundShippingAmount ?? new Prisma.Decimal(0)),
          new Prisma.Decimal(0)
        );
        const refundBudget = calculateRemainingRefundBudget({
          paidCeiling: ceiling.toString(),
          alreadyRefunded: alreadyRefunded.toString(),
          orderShipping: current.order.shippingAmount.toString(),
          shippingAlreadyRefunded: alreadyRefundedShipping.toString(),
        });
        if (!refundBudget) throw new Error("INVALID_REFUND_BUDGET");
        const remaining = new Prisma.Decimal(refundBudget.remainingRefundable);
        const remainingShipping = new Prisma.Decimal(refundBudget.remainingShipping);
        if (current.refundShippingAmount.gt(remainingShipping)) throw new Error("REFUND_SHIPPING_EXCEEDS_REMAINING");
        if (remaining.lte(0) || current.refundDraftAmount.greaterThan(remaining)) {
          throw new Error("REFUND_AMOUNT_EXCEEDS_PAID");
        }

        if (current.items.length === 0) throw new Error("RETURN_ITEMS_REQUIRED");
        const previouslyRefundedQuantities = new Map<string, number>();
        for (const priorRequest of current.order.returnRequests) {
          for (const priorItem of priorRequest.items) {
            previouslyRefundedQuantities.set(
              priorItem.orderItemId,
              (previouslyRefundedQuantities.get(priorItem.orderItemId) ?? 0) + priorItem.quantity
            );
          }
        }
        const orderItemsById = new Map(current.order.items.map((item) => [item.id, item]));
        let selectedItemSubtotal = new Prisma.Decimal(0);
        let selectedSellerShare = new Prisma.Decimal(0);
        const sellerAmounts: Array<{ sellerId: string; amount: string }> = [];
        for (const returned of current.items) {
          const orderItem = returned.orderItem;
          if (orderItem.orderId !== current.orderId) throw new Error("RETURN_ITEM_ORDER_MISMATCH");
          if (returned.quantity < 1 || returned.quantity > orderItem.quantity) throw new Error("INVALID_RETURN_ITEM_QUANTITY");
          selectedItemSubtotal = selectedItemSubtotal.add(orderItem.unitPrice.mul(returned.quantity));
          const orderLine = orderItemsById.get(orderItem.id);
          if (!orderLine || orderLine.quantity !== orderItem.quantity || orderLine.sellerAmount.toString() !== orderItem.sellerAmount.toString()) {
            throw new Error("RETURN_ITEM_ORDER_MISMATCH");
          }
          const sellerAmount = calculateIncrementalSellerShare({
            sellerAmount: orderLine.sellerAmount.toString(),
            purchasedQuantity: orderLine.quantity,
            previouslyRefundedQuantity: previouslyRefundedQuantities.get(orderItem.id) ?? 0,
            currentQuantity: returned.quantity,
          });
          if (sellerAmount === null) throw new Error("INVALID_RETURN_ITEM_QUANTITY");
          selectedSellerShare = selectedSellerShare.add(new Prisma.Decimal(sellerAmount));
          sellerAmounts.push({ sellerId: orderItem.sellerId, amount: sellerAmount });
        }
        const refundBreakdown = calculateRefundBreakdown({
          totalRefund: current.refundDraftAmount.toString(),
          shippingRefund: current.refundShippingAmount.toString(),
          orderSubtotal: selectedItemSubtotal.toString(),
          orderShipping: current.order.shippingAmount.toString(),
          totalSellerShare: selectedSellerShare.toString(),
        });
        if (!refundBreakdown) throw new Error("INVALID_REFUND_BREAKDOWN");
        const sellerRefundAmount = new Prisma.Decimal(refundBreakdown.sellerRefund);
        const allocations = allocateSellerRefund(
          sellerRefundAmount.toString(),
sellerAmounts
        );
        if (!allocations) throw new Error("INVALID_SELLER_REFUND_ALLOCATION");
        const sellerRefundTotal = allocations.reduce(
          (sum, item) => sum.add(new Prisma.Decimal(item.amount)),
          new Prisma.Decimal(0)
        );
        for (const allocation of allocations) {
          await tx.sellerRefund.create({
            data: {
              returnRequestId: id,
              sellerId: allocation.sellerId,
              amount: new Prisma.Decimal(allocation.amount),
            },
          });
        }

        const changed = await tx.returnRequest.updateMany({
          where: { id, status: "RECEIVED", refundPaidAt: null },
          data: {
            status: "REFUNDED",
            refundTransferReference: transferReference,
            refundPaidAt: new Date(),
            refundProcessedById: admin.id,
          },
        });
        if (changed.count !== 1) throw new Error("RETURN_NOT_READY_FOR_REFUND");

        await tx.adminLog.create({
          data: {
            actorId: admin.id,
            action: "RETURN_REFUND_RECORDED",
            targetType: "ReturnRequest",
            targetId: id,
            details: {
              orderNumber: current.order.orderNumber,
              refundAmount: current.refundDraftAmount.toString(),
              shippingRefundAmount: refundBreakdown.shippingRefund,
              itemRefundAmount: refundBreakdown.itemRefund,
              sellerRefundAmount: sellerRefundTotal.toString(),
              transferReference,
              recordedAt: new Date().toISOString(),
              manualTransferConfirmedByAdmin: true,
            },
          },
        });
        return { refundAmount: current.refundDraftAmount.toString(), shippingRefundAmount: refundBreakdown.shippingRefund, itemRefundAmount: refundBreakdown.itemRefund, sellerRefundAmount: sellerRefundTotal.toString() };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

      return NextResponse.json({
        success: true,
        message: "بازپرداخت ثبت شد و سهم مربوط به فروشندگان از درآمد قابل‌تسویه کسر شد",
        ...result,
      });
    }

    if (data.action === "SAVE_REFUND_DRAFT") {
      const admin = await requirePermission("finance.manage");
      const amountText = normalizePayoutAmount(data.refundDraftAmount);
      const shippingRefundRaw = String(data.refundShippingAmount ?? "0").trim();
      const shippingRefundText = /^0(?:\.0{1,2})?$/.test(shippingRefundRaw)
        ? "0.00"
        : normalizePayoutAmount(shippingRefundRaw);
      const refundFinancialNote = typeof data.refundFinancialNote === "string" ? data.refundFinancialNote.trim() : "";
      if (!amountText || !shippingRefundText || refundFinancialNote.length > 1000) {
        return NextResponse.json({ success: false, message: "مبلغ یا یادداشت مالی معتبر نیست" }, { status: 400 });
      }
      const result = await prisma.$transaction(async (tx) => {
        const current = await tx.returnRequest.findUnique({
          where: { id },
          include: {
            items: { include: { orderItem: { select: { orderId: true, quantity: true, unitPrice: true } } } },
            order: {
              select: {
                orderNumber: true,
                totalAmount: true,
                shippingAmount: true,
                payments: {
                  where: { status: "SUCCESS" },
                  select: { amount: true },
                },
                returnRequests: {
                  where: { status: "REFUNDED" },
                  select: { refundDraftAmount: true, refundShippingAmount: true },
                },
              },
            },
          },
        });
        if (!current) throw new Error("RETURN_REQUEST_NOT_FOUND");
        if (current.status !== "RECEIVED") throw new Error("RETURN_NOT_RECEIVED");
        const amount = new Prisma.Decimal(amountText);
        const successfullyPaidAmount = current.order.payments.reduce(
          (total, payment) => total.add(payment.amount),
          new Prisma.Decimal(0)
        );
        const refundableCeiling = current.order.totalAmount.lessThan(successfullyPaidAmount)
          ? current.order.totalAmount
          : successfullyPaidAmount;
        const alreadyRefunded = current.order.returnRequests.reduce(
          (sum, item) => sum.add(item.refundDraftAmount ?? new Prisma.Decimal(0)),
          new Prisma.Decimal(0)
        );
        const alreadyRefundedShipping = current.order.returnRequests.reduce(
          (sum, item) => sum.add(item.refundShippingAmount ?? new Prisma.Decimal(0)),
          new Prisma.Decimal(0)
        );
        const refundBudget = calculateRemainingRefundBudget({
          paidCeiling: refundableCeiling.toString(),
          alreadyRefunded: alreadyRefunded.toString(),
          orderShipping: current.order.shippingAmount.toString(),
          shippingAlreadyRefunded: alreadyRefundedShipping.toString(),
        });
        if (!refundBudget) throw new Error("INVALID_REFUND_BUDGET");
        const remainingRefundable = new Prisma.Decimal(refundBudget.remainingRefundable);
        const remainingShipping = new Prisma.Decimal(refundBudget.remainingShipping);
        const shippingRefund = new Prisma.Decimal(shippingRefundText);
        const selectedItemSubtotal = current.items.reduce((sum, entry) => {
          if (entry.orderItem.orderId !== current.orderId) throw new Error("RETURN_ITEM_ORDER_MISMATCH");
          if (entry.quantity < 1 || entry.quantity > entry.orderItem.quantity) throw new Error("INVALID_RETURN_ITEM_QUANTITY");
          return sum.add(entry.orderItem.unitPrice.mul(entry.quantity));
        }, new Prisma.Decimal(0));
        if (current.items.length === 0 || amount.gt(selectedItemSubtotal.add(current.order.shippingAmount))) throw new Error("INVALID_REFUND_BREAKDOWN");
        if (shippingRefund.lt(0) || shippingRefund.gt(amount) || shippingRefund.gt(current.order.shippingAmount) ||
            amount.sub(shippingRefund).gt(selectedItemSubtotal)) {
          throw new Error("INVALID_REFUND_BREAKDOWN");
        }
 
        if (successfullyPaidAmount.lessThanOrEqualTo(0) || remainingRefundable.lte(0) || amount.greaterThan(remainingRefundable)) {
          throw new Error("REFUND_AMOUNT_EXCEEDS_PAID");
        }
        if (remainingShipping.lt(0) || shippingRefund.gt(remainingShipping)) {
          throw new Error("REFUND_SHIPPING_EXCEEDS_REMAINING");
        }
        const updated = await tx.returnRequest.update({
          where: { id },
          data: { refundDraftAmount: amount, refundShippingAmount: shippingRefund, refundFinancialNote: refundFinancialNote || null },
        });
        await tx.adminLog.create({
          data: {
            actorId: admin.id,
            action: "RETURN_REFUND_DRAFT_SAVED",
            targetType: "ReturnRequest",
            targetId: id,
            details: {
              orderNumber: current.order.orderNumber,
              previousAmount: current.refundDraftAmount?.toString() ?? null,
              newAmount: amount.toString(),
              shippingRefundAmount: shippingRefund.toString(),
              financialNote: refundFinancialNote || null,
              performedAt: new Date().toISOString(),
              isDraftOnly: true,
            },
          },
        });
        return updated;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return NextResponse.json({
        success: true,
        message: "پیش‌نویس مبلغ بازپرداخت ذخیره شد؛ هیچ وجهی منتقل نشده است",
        refundDraftAmount: result.refundDraftAmount?.toString() ?? null,
        refundShippingAmount: result.refundShippingAmount.toString(),
        refundFinancialNote: result.refundFinancialNote,
      });
    }

    const admin = await requirePermission("orders.manage");
    const status = typeof data.status === "string" ? data.status : "";
    const adminNote = typeof data.adminNote === "string" ? data.adminNote.trim() : undefined;
    if (!id || !["APPROVED", "REJECTED", "RECEIVED"].includes(status) ||
        (adminNote !== undefined && adminNote.length > 1000)) {
      return NextResponse.json({ success: false, message: "شناسه، وضعیت یا یادداشت مدیر معتبر نیست" }, { status: 400 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const current = await tx.returnRequest.findUnique({ where: { id } });
      if (!current) throw new Error("RETURN_REQUEST_NOT_FOUND");
      if (!(transitions[current.status] || []).includes(status)) {
        throw new Error("INVALID_RETURN_TRANSITION");
      }

      const changed = await tx.returnRequest.updateMany({
        where: { id, status: current.status },
        data: {
          status: status as "APPROVED" | "REJECTED" | "RECEIVED",
          ...(adminNote !== undefined ? { adminNote: adminNote || null } : {}),
        },
      });
      if (changed.count !== 1) throw new Error("INVALID_RETURN_TRANSITION");

      const result = await tx.returnRequest.findUniqueOrThrow({
        where: { id },
        include: { order: { select: { id: true, orderNumber: true } }, user: { select: { id: true, name: true } } },
      });
      await tx.adminLog.create({
        data: {
          actorId: admin.id,
          action: "RETURN_REQUEST_STATUS_CHANGED",
          targetType: "ReturnRequest",
          targetId: id,
          details: {
            orderNumber: result.order.orderNumber,
            previousStatus: current.status,
            newStatus: status,
            adminNote: adminNote ?? null,
            performedAt: new Date().toISOString(),
          },
        },
      });
      return result;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({ success: true, message: "وضعیت درخواست مرجوعی به‌روزرسانی شد", returnRequest: updated });
  } catch (error) {
    if (error instanceof Error && error.message === "INVALID_REFUND_BUDGET") {
      return NextResponse.json({ success: false, message: "محاسبه مانده قابل بازپرداخت سفارش معتبر نیست" }, { status: 409 });
    }
    if (error instanceof Error && error.message === "REFUND_SHIPPING_EXCEEDS_REMAINING") {
      return NextResponse.json({ success: false, message: "مبلغ بازپرداخت هزینه ارسال از مانده هزینه ارسال سفارش بیشتر است" }, { status: 409 });
    }
    if (error instanceof Error && error.message === "RETURN_ITEMS_REQUIRED") {
      return NextResponse.json({ success: false, message: "برای این درخواست کالای مرجوعی ثبت نشده است" }, { status: 409 });
    }
    if (error instanceof Error && error.message === "RETURN_ITEM_ORDER_MISMATCH") {
      return NextResponse.json({ success: false, message: "یکی از اقلام مرجوعی متعلق به این سفارش نیست" }, { status: 409 });
    }
    if (error instanceof Error && error.message === "INVALID_RETURN_ITEM_QUANTITY") {
      return NextResponse.json({ success: false, message: "تعداد کالای مرجوعی معتبر نیست" }, { status: 409 });
    }
    if (error instanceof Error && error.message === "RETURN_NOT_RECEIVED") {
      return NextResponse.json({ success: false, message: "ثبت پیش‌نویس مالی فقط پس از دریافت کالا مجاز است" }, { status: 409 });
    }
    if (error instanceof Error && error.message === "RETURN_NOT_READY_FOR_REFUND") {
      return NextResponse.json({ success: false, message: "این درخواست آماده ثبت بازپرداخت نیست یا قبلاً پردازش شده است" }, { status: 409 });
    }
    if (error instanceof Error && error.message === "REFUND_DRAFT_REQUIRED") {
      return NextResponse.json({ success: false, message: "ابتدا مبلغ پیش‌نویس بازپرداخت را ثبت کنید" }, { status: 409 });
    }
    if (error instanceof Error && error.message === "INVALID_SELLER_REFUND_ALLOCATION") {
      return NextResponse.json({ success: false, message: "محاسبه سهم فروشندگان برای این بازپرداخت معتبر نیست" }, { status: 409 });
    }
    if (error instanceof Error && error.message === "REFUND_AMOUNT_EXCEEDS_PAID") {
      return NextResponse.json({ success: false, message: "مبلغ بازپرداخت نمی‌تواند از مبلغ واقعاً پرداخت‌شده سفارش بیشتر باشد" }, { status: 400 });
    }
    if (error instanceof Error && error.message === "RETURN_REQUEST_NOT_FOUND") {
      return NextResponse.json({ success: false, message: "درخواست مرجوعی پیدا نشد" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "INVALID_RETURN_TRANSITION") {
      return NextResponse.json({ success: false, message: "این تغییر وضعیت مجاز نیست" }, { status: 409 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json({ success: false, message: "درخواست هم‌زمان تغییر کرده است؛ دوباره تلاش کنید" }, { status: 409 });
    }
    console.error("ADMIN_RETURN_REQUESTS_PATCH:", error);
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({
      success: false,
      message: status === 401 ? "ابتدا وارد حساب شوید" :
        status === 403 ? "دسترسی غیرمجاز" :
        status === 404 ? "درخواست مرجوعی پیدا نشد" :
        status === 409 ? "درخواست هم‌زمان تغییر کرده است؛ دوباره تلاش کنید" :
        "تغییر وضعیت درخواست مرجوعی انجام نشد"
    }, { status });
  }
}
