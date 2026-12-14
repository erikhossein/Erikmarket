"use client";

import { useEffect, useState } from "react";

type CartItem = {
  id: string;
  name: string;
  price: number;
  quantity: number;
};

export default function CheckoutOrderSummary({ shippingPrice }: { shippingPrice: number }) {
  const [items, setItems] = useState<CartItem[]>([]);

  useEffect(() => {
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem("erikmarket_cart") || "[]");
      if (!Array.isArray(parsed)) return;
      const valid = parsed.filter((item): item is CartItem =>
        !!item && typeof item === "object" &&
        typeof item.id === "string" && typeof item.name === "string" &&
        typeof item.price === "number" && Number.isFinite(item.price) && item.price >= 0 &&
        Number.isSafeInteger(item.quantity) && item.quantity > 0
      );
      setItems(valid);
    } catch {
      setItems([]);
    }
  }, []);

  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const total = subtotal + shippingPrice;

  return (
    <section aria-labelledby="checkout-summary-heading" className="mb-6 rounded-2xl border bg-white p-4 sm:p-5">
      <h2 id="checkout-summary-heading" className="mb-4 text-lg font-bold">خلاصه سفارش</h2>
      {items.length === 0 ? (
        <p className="text-sm text-gray-500">سبد خرید خالی است یا اطلاعات آن قابل خواندن نیست.</p>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.id} className="flex items-start justify-between gap-3 text-sm">
              <span className="min-w-0 flex-1 leading-6">{item.name} <span className="text-gray-500">× {item.quantity.toLocaleString("fa-IR")}</span></span>
              <strong className="shrink-0">{(item.price * item.quantity).toLocaleString("fa-IR")} تومان</strong>
            </div>
          ))}
        </div>
      )}
      <div className="mt-4 space-y-3 border-t pt-4 text-sm">
        <div className="flex justify-between gap-3"><span>جمع محصولات (نمایشی)</span><span>{subtotal.toLocaleString("fa-IR")} تومان</span></div>
        <div className="flex justify-between gap-3"><span>هزینه ارسال انتخاب‌شده</span><span>{shippingPrice.toLocaleString("fa-IR")} تومان</span></div>
        <div className="flex justify-between gap-3 border-t pt-3 text-base font-black"><span>جمع تقریبی سفارش</span><span>{total.toLocaleString("fa-IR")} تومان</span></div>
      </div>
      <p className="mt-3 text-xs leading-6 text-gray-500">مبلغ نهایی در زمان ثبت سفارش، بر اساس قیمت و موجودی معتبر سمت سرور محاسبه می‌شود.</p>
    </section>
  );
}
