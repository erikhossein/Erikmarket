"use client";

import { useEffect, useState } from "react";

type CartItem = {
  id: string;
  name: string;
  price: number;
  quantity: number;
  available?: boolean;
  stock?: number;
};

type ProductSnapshot = {
  id: string;
  name: string;
  price: number | string;
  stock: number;
};

export default function CheckoutOrderSummary({ shippingPrice }: { shippingPrice: number }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [verificationError, setVerificationError] = useState("");

  useEffect(() => {
    async function loadSummary() {
      try {
        const parsed: unknown = JSON.parse(localStorage.getItem("erikmarket_cart") || "[]");
        if (!Array.isArray(parsed)) {
          setItems([]);
          return;
        }
        const cart = parsed.filter((item): item is CartItem =>
          !!item && typeof item === "object" &&
          typeof item.id === "string" && typeof item.name === "string" &&
          typeof item.price === "number" && Number.isFinite(item.price) && item.price >= 0 &&
          Number.isSafeInteger(item.quantity) && item.quantity > 0 && item.quantity <= 99
        );
        setItems(cart);
        if (!cart.length) return;

        const ids = cart.map((item) => item.id).join(",");
        const response = await fetch(`/api/products?ids=${encodeURIComponent(ids)}`, { cache: "no-store" });
        const data = await response.json();
        if (!response.ok || !Array.isArray(data.products)) {
          throw new Error("دریافت قیمت و موجودی به‌روز محصولات ناموفق بود.");
        }

        const products = new Map<string, ProductSnapshot>(
          data.products.map((product: ProductSnapshot): [string, ProductSnapshot] => [product.id, product])
        );
        const refreshed = cart.map((item) => {
          const product = products.get(item.id);
          const price = Number(product?.price);
          const stock = Number(product?.stock);
          if (!product || !Number.isFinite(price) || price < 0 || !Number.isSafeInteger(stock) || stock < 0) {
            return { ...item, available: false, stock: 0 };
          }
          return { ...item, name: product.name, price, stock, available: stock >= item.quantity };
        });
        setItems(refreshed);
        localStorage.setItem("erikmarket_cart", JSON.stringify(refreshed));
      } catch {
        setVerificationError("قیمت و موجودی به‌روز محصولات دریافت نشد؛ مبلغ زیر ممکن است قدیمی باشد.");
      } finally {
        setLoading(false);
      }
    }

    void loadSummary();
  }, []);

  const unavailableItems = items.filter((item) => item.available === false);
  const subtotal = items.filter((item) => item.available !== false).reduce((sum, item) => sum + item.price * item.quantity, 0);
  const total = subtotal + shippingPrice;

  return (
    <section aria-labelledby="checkout-summary-heading" className="mb-6 rounded-2xl border bg-white p-4 sm:p-5">
      <h2 id="checkout-summary-heading" className="mb-4 text-lg font-bold">خلاصه سفارش</h2>
      {loading ? (
        <p role="status" className="text-sm text-gray-500">در حال بررسی قیمت و موجودی محصولات...</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-gray-500">سبد خرید خالی است یا اطلاعات آن قابل خواندن نیست.</p>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.id} className="flex items-start justify-between gap-3 text-sm">
              <span className="min-w-0 flex-1 leading-6">
                {item.name} <span className="text-gray-500">× {item.quantity.toLocaleString("fa-IR")}</span>
                {item.available === false && <span className="mt-1 block text-xs font-semibold text-red-600">ناموجود یا دارای موجودی ناکافی</span>}
              </span>
              <strong className="shrink-0">{(item.price * item.quantity).toLocaleString("fa-IR")} تومان</strong>
            </div>
          ))}
        </div>
      )}
      {verificationError && <p role="alert" className="mt-3 rounded-lg bg-amber-50 p-3 text-xs leading-6 text-amber-800">{verificationError}</p>}
      {unavailableItems.length > 0 && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-xs leading-6 text-red-700">برخی محصولات قابل سفارش نیستند. پیش از ثبت سفارش، سبد خرید را اصلاح کنید.</p>}
      <div className="mt-4 space-y-3 border-t pt-4 text-sm">
        <div className="flex justify-between gap-3"><span>جمع اقلام قابل سفارش</span><span>{subtotal.toLocaleString("fa-IR")} تومان</span></div>
        <div className="flex justify-between gap-3"><span>هزینه ارسال انتخاب‌شده</span><span>{shippingPrice.toLocaleString("fa-IR")} تومان</span></div>
        <div className="flex justify-between gap-3 border-t pt-3 text-base font-black"><span>جمع تقریبی سفارش</span><span>{total.toLocaleString("fa-IR")} تومان</span></div>
      </div>
      <p className="mt-3 text-xs leading-6 text-gray-500">مبلغ نهایی در زمان ثبت سفارش، بر اساس قیمت و موجودی معتبر سمت سرور محاسبه می‌شود. کد تخفیف واردشده نیز همان‌جا اعتبارسنجی و اعمال خواهد شد.</p>
    </section>
  );
}
