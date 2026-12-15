import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import CancelUnpaidOrderButton from "./cancel-unpaid-order-button";
import ZibalPaymentButton from "./zibal-payment-button";
import TorobPayPaymentButton from "./torobpay-payment-button";
import { canRequestReturn } from "@/lib/return-request.mjs";
import ReturnRequestForm from "./return-request-form";
import PrintOrderInvoiceButton from "./print-order-invoice-button";

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session?.userId) notFound();

  const { id } = await params;
  const order = await prisma.order.findFirst({
    where: { id, userId: session.userId },
    include: {
      items: true,
      payments: { orderBy: { createdAt: "desc" } },
      returnRequests: {
        orderBy: { createdAt: "desc" },
        include: {
          items: {
            select: {
              orderItemId: true,
              quantity: true,
              orderItem: { select: { productName: true } },
            },
          },
        },
      },
      shippingAddress: true,
      sellerShipments: {
        include: { seller: { select: { storeName: true } } },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!order) notFound();

  const returnEligible = canRequestReturn(order, order.returnRequests);
  const returnItemOptions = order.items.map((item) => {
    const alreadyRequested = order.returnRequests
      .filter((request) => request.status !== "REJECTED")
      .flatMap((request) => request.items)
      .filter((entry) => entry.orderItemId === item.id)
      .reduce((sum, entry) => sum + entry.quantity, 0);
    return { id: item.id, productName: item.productName, purchasedQuantity: item.quantity, remainingQuantity: Math.max(0, item.quantity - alreadyRequested) };
  }).filter((item) => item.remainingQuantity > 0);
  const torobPayGateway = await prisma.paymentGateway.findUnique({
    where: { code: "TOROBPAY" },
    select: { isActive: true },
  });
  const torobPayConfigured = Boolean(
    torobPayGateway?.isActive &&
    process.env.TOROBPAY_CLIENT_ID?.trim() &&
    process.env.TOROBPAY_CLIENT_SECRET?.trim() &&
    process.env.TOROBPAY_USERNAME?.trim() &&
    process.env.TOROBPAY_PASSWORD?.trim()
  );
  const hasSuccessfulPayment = order.payments.some((payment) => payment.status === "SUCCESS");
  const hasUncertainGatewayRequest = order.payments.some((payment) =>
    payment.status === "PENDING" && ["ZIBAL_REQUESTING", "TOROBPAY_REQUESTING"].includes(payment.gateway || "")
  );
  const hasActiveGatewayAttempt = order.payments.some((payment) =>
    payment.status === "PENDING" && ["ZIBAL_REQUESTING", "TOROBPAY_REQUESTING"].includes(payment.gateway || "") ||
    payment.status === "PENDING" && ["ZIBAL", "TOROBPAY"].includes(payment.gateway || "") && Boolean(payment.referenceId)
  );

  const statusLabels: Record<string, string> = {
    PENDING: "در انتظار پرداخت",
    CONFIRMED: "تأیید شده",
    PROCESSING: "در حال آماده‌سازی",
    SHIPPED: "ارسال شده",
    DELIVERED: "تحویل شده",
    CANCELLED: "لغو شده",
    REFUNDED: "بازپرداخت شده",
  };

  return (
    <main dir="rtl" className="min-h-screen bg-[#faf9f6] px-5 py-10">
      <div className="mx-auto max-w-4xl">
        <Link href="/account/orders" className="text-sm text-gray-500">بازگشت به سفارش‌ها</Link>
        <div className="my-7 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-black">جزئیات سفارش</h1>
          <PrintOrderInvoiceButton />
        </div>
        <style jsx global>{`
          @page { size: A4; margin: 14mm; }
          @media print {
            body { background: #fff !important; }
            main { min-height: 0 !important; padding: 0 !important; background: #fff !important; }
            section { break-inside: avoid; box-shadow: none !important; }
            button, form, a { display: none !important; }
          }
        `}</style>

        <section className="mb-6 rounded-2xl border bg-white p-6">
          <p className="text-sm text-gray-500">شماره سفارش</p>
          <p className="my-2 text-xl font-black">{order.orderNumber}</p>
          <div className="mt-4 flex flex-wrap justify-between gap-3">
            <span>وضعیت سفارش: <strong>{statusLabels[order.status] || order.status}</strong></span>
            <span className="text-sm text-gray-500">
              {new Date(order.createdAt).toLocaleDateString("fa-IR")}
            </span>
          </div>
        </section>

        <section className="mb-6 rounded-2xl border bg-white p-6">
          <h2 className="mb-5 text-lg font-bold">محصولات سفارش</h2>
          <div className="space-y-4">
            {order.items.map((item) => (
              <div key={item.id} className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
                <div>
                  <p className="break-words font-bold">{item.productName}</p>
                  <p className="mt-2 text-sm text-gray-500">تعداد: {item.quantity}</p>
                </div>
                <p className="font-bold">
                  {(Number(item.unitPrice) * item.quantity).toLocaleString("fa-IR")} تومان
                </p>
              </div>
            ))}
          </div>
        </section>


        {order.shippingAddress && (
          <section aria-labelledby="delivery-address-heading" className="mb-6 rounded-2xl border bg-white p-6">
            <h2 id="delivery-address-heading" className="mb-4 text-lg font-bold">نشانی تحویل سفارش</h2>
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <span className="text-gray-500">تحویل‌گیرنده: </span>
                <strong>{order.shippingAddress.recipient}</strong>
              </div>
              <div>
                <span className="text-gray-500">شماره تماس: </span>
                <strong dir="ltr" className="inline-block">{order.shippingAddress.phone}</strong>
              </div>
              <div>
                <span className="text-gray-500">استان و شهر: </span>
                <strong>{order.shippingAddress.province}، {order.shippingAddress.city}</strong>
              </div>
              {order.shippingAddress.postalCode && (
                <div>
                  <span className="text-gray-500">کد پستی: </span>
                  <strong dir="ltr" className="inline-block">{order.shippingAddress.postalCode}</strong>
                </div>
              )}
            </div>
            <p className="mt-4 rounded-xl bg-neutral-50 p-4 text-sm leading-7 text-gray-700">
              <span className="font-bold">نشانی کامل: </span>{order.shippingAddress.addressLine}
            </p>
          </section>
        )}

        {order.sellerShipments.length > 0 && (
          <section className="mb-6 rounded-2xl border bg-white p-6">
            <h2 className="mb-4 text-lg font-bold">مرسوله‌های فروشگاه‌ها</h2>
            <div className="space-y-3">
              {order.sellerShipments.map((shipment) => (
                <div key={shipment.id} className="rounded-xl border border-gray-100 bg-gray-50 p-4">
                  <div className="font-bold">{shipment.seller.storeName}</div>
                  <div className="mt-1 text-sm text-gray-600">{shipment.status === "PROCESSING" ? "در حال آماده‌سازی" : shipment.status === "SHIPPED" ? "ارسال شده" : shipment.status === "DELIVERED" ? "تحویل شده" : shipment.status}</div>
                  {shipment.shippingProvider && <div className="mt-1 text-sm text-gray-600">روش ارسال: {shipment.shippingProvider}</div>}
                  {shipment.trackingCode && <div className="mt-1 text-sm text-gray-600">کد رهگیری: <b dir="ltr">{shipment.trackingCode}</b></div>}
                  {shipment.shippedAt && <div className="mt-1 text-xs text-gray-400">تاریخ ارسال: {new Date(shipment.shippedAt).toLocaleString("fa-IR")}</div>}
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="mb-6 rounded-2xl border bg-white p-6">
          <h2 className="mb-4 text-lg font-bold">پیگیری ارسال سفارش</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { key: "CONFIRMED", label: "تأیید سفارش", done: ["CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"].includes(order.status) },
              { key: "SHIPPED", label: "تحویل به شرکت حمل", done: ["SHIPPED", "DELIVERED"].includes(order.status) },
              { key: "DELIVERED", label: "تحویل به شما", done: order.status === "DELIVERED" },
            ].map((step) => (
              <div key={step.key} className={"rounded-xl border p-3 " + (step.done ? "border-emerald-200 bg-emerald-50" : "border-neutral-200 bg-neutral-50")}>
                <p className={"text-sm font-bold " + (step.done ? "text-emerald-800" : "text-neutral-500")}>{step.done ? "✓ " : "○ "}{step.label}</p>
                {step.key === "SHIPPED" && order.shippedAt && <p className="mt-1 text-xs text-neutral-500">{new Date(order.shippedAt).toLocaleString("fa-IR")}</p>}
                {step.key === "DELIVERED" && order.deliveredAt && <p className="mt-1 text-xs text-neutral-500">{new Date(order.deliveredAt).toLocaleString("fa-IR")}</p>}
              </div>
            ))}
          </div>
          {order.shippingProvider || order.trackingCode ? (
            <div className="mt-4 rounded-xl bg-neutral-50 p-4 text-sm">
              {order.shippingProvider && <p><span className="text-neutral-500">شرکت حمل‌ونقل: </span><strong>{order.shippingProvider}</strong></p>}
              {order.trackingCode && <p className="mt-2"><span className="text-neutral-500">کد رهگیری مرسوله: </span><strong dir="ltr" className="inline-block select-all">{order.trackingCode}</strong></p>}
              {order.trackingCode && <p className="mt-2 text-xs text-neutral-500">برای پیگیری مرسوله، کد رهگیری را در سامانه شرکت حمل‌ونقل وارد کنید.</p>}
            </div>
          ) : (
            <p className="mt-3 text-sm text-neutral-500">اطلاعات شرکت حمل و کد رهگیری پس از ارسال سفارش نمایش داده می‌شود.</p>
          )}
        </section>

        <section className="rounded-2xl border bg-white p-6">
          <h2 className="mb-5 text-lg font-bold">صورتحساب</h2>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span>مبلغ محصولات</span>
              <span>{Number(order.subtotal).toLocaleString("fa-IR")} تومان</span>
            </div>
            {order.discountAmount.gt(0) && (
              <div className="flex justify-between text-emerald-700">
                <span>تخفیف کد خرید</span>
                <span>−{Number(order.discountAmount).toLocaleString("fa-IR")} تومان</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>هزینه ارسال</span>
              <span>{Number(order.shippingAmount).toLocaleString("fa-IR")} تومان</span>
            </div>
            <div className="flex justify-between border-t pt-4 text-base font-black">
              <span>مبلغ نهایی</span>
              <span>{Number(order.totalAmount).toLocaleString("fa-IR")} تومان</span>
            </div>
          </div>
          <div className="mt-6 rounded-xl bg-amber-50 p-4">
            <p className="font-bold">وضعیت پرداخت</p>
            {order.payments.length > 0 ? (
              <div className="mt-3 space-y-3">
                {order.payments.map((payment, index) => {
                  const paymentStatusLabels: Record<string, string> = {
                    PENDING: "در انتظار پرداخت",
                    SUCCESS: "پرداخت موفق",
                    FAILED: "پرداخت ناموفق",
                    REFUNDED: "بازپرداخت‌شده",
                  };
                  return (
                    <div key={payment.id} className="rounded-lg border border-amber-200 bg-white/70 p-3 text-sm">
                      <div className="flex flex-wrap justify-between gap-2">
                        <strong>تلاش پرداخت {order.payments.length - index}</strong>
                        <span>{paymentStatusLabels[payment.status] || payment.status}</span>
                      </div>
                      <p className="mt-2">مبلغ: {Number(payment.amount).toLocaleString("fa-IR")} تومان</p>
                      {payment.gateway && <p className="mt-1">درگاه: {payment.gateway}</p>}
                      {payment.referenceId && payment.gateway !== "TOROBPAY" && <p className="mt-1">شماره پیگیری درگاه: {payment.referenceId}</p>}
                      {payment.transactionId && <p className="mt-1">شناسه تراکنش: {payment.transactionId}</p>}
                      {payment.paidAt && <p className="mt-1">زمان پرداخت: {new Date(payment.paidAt).toLocaleString("fa-IR")}</p>}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-2 text-sm">اطلاعات پرداخت ثبت نشده است</p>
            )}
          </div>
          {hasUncertainGatewayRequest && order.status === "PENDING" && (
            <p role="status" className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
              نتیجه درخواست قبلی پرداخت هنوز مشخص نیست. برای جلوگیری از پرداخت تکراری، فعلاً درخواست جدید ثبت نکنید و با پشتیبانی تماس بگیرید.
            </p>
          )}
          {!hasSuccessfulPayment && !hasUncertainGatewayRequest && order.status === "PENDING" && (
            <div className="mt-4 space-y-3">
              <ZibalPaymentButton orderId={order.id} />
              {torobPayConfigured ? (
                <TorobPayPaymentButton orderId={order.id} />
              ) : null}
            </div>
          )}
          {order.returnRequests.length > 0 && (
            <div className="mt-4 rounded-xl border bg-white p-4 text-sm">
              <strong>درخواست‌های مرجوعی</strong>
              {order.returnRequests.map((item) => {
                const labels: Record<string, string> = {
                  PENDING: "در انتظار بررسی",
                  APPROVED: "تأیید شده",
                  REJECTED: "رد شده",
                  RECEIVED: "کالا دریافت شده",
                  REFUNDED: "بازپرداخت شده",
                };
                const reasonLabels: Record<string, string> = {
                  DAMAGED: "کالای آسیب‌دیده",
                  WRONG_ITEM: "کالای اشتباه",
                  NOT_AS_DESCRIBED: "مغایرت با توضیحات",
                  SIZE_ISSUE: "مشکل سایز",
                  OTHER: "سایر موارد",
                };
                return (
                  <article key={item.id} className="mt-3 rounded-xl border border-neutral-200 bg-white p-3">
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="font-semibold">{labels[item.status] || item.status}</span>
                      <time className="text-xs text-neutral-500">{new Date(item.createdAt).toLocaleDateString("fa-IR")}</time>
                    </div>
                    <p className="mt-2 text-sm"><span className="text-neutral-500">دلیل: </span>{reasonLabels[item.reason] || item.reason}</p>
                    {item.description && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-neutral-700">{item.description}</p>}
                    <div className="mt-3 border-t pt-2">
                      <p className="text-xs font-bold text-neutral-500">اقلام درخواست‌شده</p>
                      {item.items.map((entry) => (
                        <p key={entry.orderItemId} className="mt-2 text-sm">
                          {entry.orderItem.productName} · تعداد: {entry.quantity.toLocaleString("fa-IR")}
                        </p>
                      ))}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          {returnEligible && returnItemOptions.length > 0 && <ReturnRequestForm orderId={order.id} items={returnItemOptions} />}
          {order.status === "PENDING" && !hasSuccessfulPayment && !hasActiveGatewayAttempt && (
            <CancelUnpaidOrderButton orderId={order.id} />
          )}
        </section>
      </div>
    </main>
  );
}
