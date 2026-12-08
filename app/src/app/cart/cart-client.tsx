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
  available?: boolean;
  stock?: number;
};

export default function CartClient() {
  const [items, setItems] = useState<CartItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [priceVerified, setPriceVerified] = useState(false);
  const [verifyError, setVerifyError] = useState("");

  useEffect(() => {
    async function loadCart() {
      let validItems: CartItem[] = [];
      try {
        const saved = localStorage.getItem("erikmarket_cart");
        if (saved) {
          const parsed: unknown = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            validItems = parsed.filter((item): item is CartItem =>
              !!item &&
              typeof item === "object" &&
              typeof item.id === "string" &&
              typeof item.name === "string" &&
              typeof item.slug === "string" &&
              typeof item.image === "string" &&
              typeof item.price === "number" &&
              Number.isFinite(item.price) &&
              item.price >= 0 &&
              typeof item.quantity === "number" &&
              Number.isSafeInteger(item.quantity) &&
              item.quantity >= 1 &&
              item.quantity <= 99
            );
            const uniqueItems = new Map<string, CartItem>();
            for (const item of validItems) {
              const existing = uniqueItems.get(item.id);
              if (existing) {
                existing.quantity = Math.min(99, existing.quantity + item.quantity);
              } else {
                uniqueItems.set(item.id, { ...item });
              }
            }
            validItems = Array.from(uniqueItems.values());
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

      if (validItems.length === 0) {
        setItems([]);
        setPriceVerified(true);
        setLoaded(true);
        return;
      }

      setItems(validItems);
      try {
        const ids = validItems.map((item) => item.id).join(",");
        const response = await fetch(`/api/products?ids=${encodeURIComponent(ids)}`, {
          cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok || !Array.isArray(data.products)) {
          throw new Error("دریافت قیمت به‌روز محصولات ناموفق بود.");
        }

        const products = new Map<string, {
          id: string;
          name: string;
          slug: string;
          price: number | string;
          stock: number;
          images?: { url: string }[];
        }>(data.products.map((product: {
          id: string;
          name: string;
          slug: string;
          price: number | string;
          stock: number;
          images?: { url: string }[];
        }): [string, {
          id: string;
          name: string;
          slug: string;
          price: number | string;
          stock: number;
          images?: { url: string }[];
        }] => [product.id, product]));

        const refreshed = validItems.map((item) => {
          const product = products.get(item.id);
          if (!product || !Number.isFinite(Number(product.price)) || Number(product.price) < 0) {
            return { ...item, available: false, stock: 0 };
          }
          return {
            ...item,
            name: product.name,
            slug: product.slug,
            price: Number(product.price),
            image: product.images?.[0]?.url || item.image,
            available: true,
            stock: product.stock,
          };
        });
        setItems(refreshed);
        localStorage.setItem("erikmarket_cart", JSON.stringify(refreshed));
        setPriceVerified(true);
      } catch {
        setVerifyError("قیمت و موجودی محصولات بررسی نشد. اتصال را بررسی و صفحه را تازه‌سازی کنید.");
      } finally {
        setLoaded(true);
      }
    }

    loadCart();
  }, []);

  function save(next: CartItem[]) {
    setItems(next);
    localStorage.setItem("erikmarket_cart", JSON.stringify(next));
  }

  function changeQuantity(id: string, quantity: number) {
    const item = items.find((entry) => entry.id === id);
    const maximum = Math.min(99, item?.stock ?? 99);
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > maximum) return;
    save(items.map((item) => item.id === id ? { ...item, quantity } : item));
  }

  function removeItem(id: string) {
    save(items.filter((item) => item.id !== id));
  }

  const unavailableItems = items.filter(
    (item) => item.available === false || (item.stock !== undefined && item.quantity > item.stock)
  );
  const orderableItems = items.filter(
    (item) => item.available === true && item.stock !== undefined && item.stock >= item.quantity
  );
  const total = orderableItems.reduce((sum, item) => sum + item.price * item.quantity, 0);

  if (!loaded) return <section className="min-h-[50vh] p-10 text-center">در حال بارگذاری سبد خرید...</section>;

  return (
    <section dir="rtl" className="min-h-[60vh] bg-[#faf9f6] px-5 py-10">
      <div className="mx-auto max-w-4xl">
        <Link href="/products" className="text-sm text-gray-500">بازگشت به فروشگاه</Link>
        <h1 className="my-7 text-2xl font-black sm:text-3xl">سبد خرید</h1>

        {items.length === 0 ? (
          <div className="rounded-2xl bg-white p-10 text-center">
            <p className="mb-5 text-gray-500">سبد خرید شما خالی است.</p>
            <Link href="/products" className="rounded-xl bg-[#263c32] px-6 py-3 text-white">مشاهده محصولات</Link>
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((item) => (
              <div key={item.id} className="flex min-w-0 flex-wrap items-center gap-3 rounded-2xl border bg-white p-3 sm:gap-4 sm:p-4">
                {item.image && <img src={item.image} alt={item.name} className="h-20 w-20 rounded-xl object-cover" />}
                <div className="min-w-0 flex-1">
                  <Link href={`/products/${item.slug}`} className="font-bold">{item.name}</Link>
                  <p className="mt-2 text-sm text-gray-500">{item.price.toLocaleString("fa-IR")} تومان</p>
                  {item.available === false ? (
                    <p className="mt-1 text-xs font-bold text-red-600">این محصول دیگر قابل سفارش نیست.</p>
                  ) : item.stock !== undefined && item.quantity > item.stock ? (
                    <p className="mt-1 text-xs font-bold text-red-600">موجودی کافی نیست؛ موجودی فعلی: {item.stock}</p>
                  ) : null}
                </div>
                <div className="flex min-h-11 items-center gap-3">
                  <button type="button" aria-label={`کاهش تعداد ${item.name}`} onClick={() => changeQuantity(item.id, item.quantity - 1)} disabled={item.quantity <= 1} className="rounded-lg border px-3 py-1 disabled:cursor-not-allowed disabled:opacity-40">−</button>
                  <span aria-live="polite">{item.quantity}</span>
                  <button type="button" aria-label={`افزایش تعداد ${item.name}`} onClick={() => changeQuantity(item.id, item.quantity + 1)} disabled={item.quantity >= Math.min(99, item.stock ?? 99)} className="rounded-lg border px-3 py-1 disabled:cursor-not-allowed disabled:opacity-40">+</button>
                </div>
                <button type="button" onClick={() => removeItem(item.id)} className="min-h-11 rounded-lg px-2 text-sm text-red-600">حذف</button>
              </div>
            ))}
            {verifyError && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{verifyError}</p>}
            <div className="rounded-2xl border bg-white p-6">
              {unavailableItems.length > 0 && (
                <p role="alert" className="mb-4 rounded-xl bg-amber-50 p-3 text-sm leading-6 text-amber-800">
                  {unavailableItems.length} محصول به دلیل ناموجود بودن یا کافی نبودن موجودی، در مبلغ قابل سفارش محاسبه نشده است. برای ادامه، آن‌ها را حذف یا تعدادشان را اصلاح کنید.
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                <span>مبلغ اقلام قابل سفارش</span>
                <span>{total.toLocaleString("fa-IR")} تومان</span>
              </div>
              {priceVerified && unavailableItems.length === 0 && orderableItems.length === items.length ? (
                <Link href="/checkout" className="mt-6 block min-h-12 rounded-xl bg-[#263c32] px-6 py-4 text-center font-bold text-white">
                  ادامه و ثبت سفارش
                </Link>
              ) : (
                <p className="mt-6 rounded-xl bg-gray-100 px-6 py-4 text-center text-sm text-gray-600">
                  برای ادامه، ابتدا قیمت و موجودی همه محصولات را بررسی کنید.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
