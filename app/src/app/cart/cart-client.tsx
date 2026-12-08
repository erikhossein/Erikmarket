"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type CartItem = {
  id: string;
  name: string;
  slug: string;
  price: number;
  image: string;
  quantity: number;
};

export default function CartClient() {
  const [items, setItems] = useState<CartItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("erikmarket_cart");
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const validItems = parsed.filter((item): item is CartItem =>
            !!item &&
            typeof item === "object" &&
            typeof item.id === "string" &&
            typeof item.name === "string" &&
            typeof item.slug === "string" &&
            typeof item.price === "number" &&
            Number.isFinite(item.price) &&
            item.price >= 0 &&
            typeof item.quantity === "number" &&
            Number.isSafeInteger(item.quantity) &&
            item.quantity >= 1 &&
            item.quantity <= 99
          );
          setItems(validItems);
          if (validItems.length !== parsed.length) {
            localStorage.setItem("erikmarket_cart", JSON.stringify(validItems));
          }
        } else {
          localStorage.removeItem("erikmarket_cart");
        }
      }
    } catch {
      localStorage.removeItem("erikmarket_cart");
    }
    setLoaded(true);
  }, []);

  function save(next: CartItem[]) {
    setItems(next);
    localStorage.setItem("erikmarket_cart", JSON.stringify(next));
  }

  function changeQuantity(id: string, quantity: number) {
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 99) return;
    save(items.map((item) => item.id === id ? { ...item, quantity } : item));
  }

  function removeItem(id: string) {
    save(items.filter((item) => item.id !== id));
  }

  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);

  if (!loaded) return <section className="min-h-[50vh] p-10 text-center">در حال بارگذاری سبد خرید...</section>;

  return (
    <section dir="rtl" className="min-h-[60vh] bg-[#faf9f6] px-5 py-10">
      <div className="mx-auto max-w-4xl">
        <Link href="/products" className="text-sm text-gray-500">بازگشت به فروشگاه</Link>
        <h1 className="my-7 text-3xl font-black">سبد خرید</h1>

        {items.length === 0 ? (
          <div className="rounded-2xl bg-white p-10 text-center">
            <p className="mb-5 text-gray-500">سبد خرید شما خالی است.</p>
            <Link href="/products" className="rounded-xl bg-[#263c32] px-6 py-3 text-white">مشاهده محصولات</Link>
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center gap-4 rounded-2xl border bg-white p-4">
                {item.image && <img src={item.image} alt={item.name} className="h-20 w-20 rounded-xl object-cover" />}
                <div className="min-w-0 flex-1">
                  <Link href={`/products/${item.slug}`} className="font-bold">{item.name}</Link>
                  <p className="mt-2 text-sm text-gray-500">{item.price.toLocaleString("fa-IR")} تومان</p>
                </div>
                <div className="flex items-center gap-3">
                  <button type="button" aria-label={`کاهش تعداد ${item.name}`} onClick={() => changeQuantity(item.id, item.quantity - 1)} disabled={item.quantity <= 1} className="rounded-lg border px-3 py-1 disabled:cursor-not-allowed disabled:opacity-40">−</button>
                  <span aria-live="polite">{item.quantity}</span>
                  <button type="button" aria-label={`افزایش تعداد ${item.name}`} onClick={() => changeQuantity(item.id, item.quantity + 1)} disabled={item.quantity >= 99} className="rounded-lg border px-3 py-1 disabled:cursor-not-allowed disabled:opacity-40">+</button>
                </div>
                <button type="button" onClick={() => removeItem(item.id)} className="text-sm text-red-600">حذف</button>
              </div>
            ))}
            <div className="rounded-2xl border bg-white p-6">
              <div className="flex justify-between font-bold">
                <span>مبلغ کل</span>
                <span>{total.toLocaleString("fa-IR")} تومان</span>
              </div>
              <Link href="/checkout" className="mt-6 block rounded-xl bg-[#263c32] px-6 py-4 text-center font-bold text-white">
                ادامه و ثبت سفارش
              </Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
