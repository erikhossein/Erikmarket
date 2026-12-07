import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import CancelUnpaidOrderButton from "./cancel-unpaid-order-button";

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session?.userId) notFound();

  const { id } = await params;
  const order = await prisma.order.findFirst({
    where: { id, userId: session.userId },
    include: {
      items: true,
      payments: { orderBy: { createdAt: "desc" } },
      shippingAddress: true,
    },
  });

  if (!order) notFound();

  const statusLabels: Record<string, string> = {
    PENDING: "در انتظار تأیید",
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
        <h1 className="my-7 text-3xl font-black">جزئیات سفارش</h1>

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
              <div key={item.id} className="flex justify-between gap-4 border-b pb-4">
                <div>
                  <p className="font-bold">{item.productName}</p>
                  <p className="mt-2 text-sm text-gray-500">تعداد: {item.quantity}</p>
                </div>
                <p className="font-bold">
                  {(Number(item.unitPrice) * item.quantity).toLocaleString("fa-IR")} تومان
                </p>
              </div>
            ))}
          </div>

        </section>

        <section className="rounded-2xl border bg-white p-6">
          <h2 className="mb-5 text-lg font-bold">صورتحساب</h2>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span>مبلغ محصولات</span>
              <span>{Number(order.subtotal).toLocaleString("fa-IR")} تومان</span>
            </div>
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
            {order.payments[0] ? (
              <p className="mt-2 text-sm">
                {order.payments[0].status === "SUCCESS"
                  ? "پرداخت موفق"
                  : order.payments[0].status === "FAILED"
                    ? "پرداخت ناموفق"
                    : "در انتظار پرداخت"}
              </p>
            ) : (
              <p className="mt-2 text-sm">اطلاعات پرداخت ثبت نشده است</p>
            )}
          </div>
          {order.status === "PENDING" && !order.payments.some((payment) => payment.status === "SUCCESS") && (
            <CancelUnpaidOrderButton orderId={order.id} />
          )}
        </section>
      </div>
    </main>
  );
}
