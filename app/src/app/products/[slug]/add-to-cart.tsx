"use client";

import { useState } from "react";

type CartEntry = {
  id: string;
  name: string;
  slug: string;
  price: number;
  image: string;
  quantity: number;
};

export default function AddToCart({ product }: {
  product: { id: string; name: string; slug: string; price: number; image: string; stock: number };
}) {
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error">("success");

  function add() {
    try {
      const saved = localStorage.getItem("erikmarket_cart");
      const parsed: unknown = saved ? JSON.parse(saved) : [];
      const cart: CartEntry[] = Array.isArray(parsed)
        ? parsed.filter((item): item is CartEntry =>
            !!item &&
            typeof item === "object" &&
            typeof item.id === "string" &&
            typeof item.name === "string" &&
            typeof item.slug === "string" &&
            typeof item.image === "string" &&
            typeof item.price === "number" &&
            Number.isFinite(item.price) &&
            item.price >= 0 &&
            Number.isSafeInteger(item.quantity) &&
            item.quantity >= 1 &&
            item.quantity <= 99
          )
        : [];

      const existing = cart.find((item) => item.id === product.id);
      if (existing) {
        if (existing.quantity >= Math.min(99, product.stock)) {
          setMessageType("error");
          setMessage(product.stock < 99 ? `حداکثر موجودی قابل سفارش ${product.stock} عدد است.` : "حداکثر تعداد قابل افزودن برای هر محصول ۹۹ عدد است.");
          return;
        }
        existing.quantity += 1;
      } else {
        if (product.stock < 1) {
          setMessageType("error");
          setMessage("این محصول در حال حاضر ناموجود است.");
          return;
        }
        cart.push({ id: product.id, name: product.name, slug: product.slug, price: product.price, image: product.image, quantity: 1 });
      }

      localStorage.setItem("erikmarket_cart", JSON.stringify(cart));
      setMessageType("success");
      setMessage("محصول با موفقیت به سبد خرید اضافه شد.");
    } catch {
      setMessageType("error");
      setMessage("افزودن محصول انجام نشد؛ فضای ذخیره‌سازی مرورگر را بررسی کنید.");
    }
  }

  return (
    <div className="w-full">
      <button
        type="button"
        onClick={add}
        className="min-h-12 w-full rounded-xl bg-[#263c32] px-6 py-4 font-bold text-white transition hover:bg-[#1d3027] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#263c32]"
      >
        افزودن به سبد خرید
      </button>
      {message && (
        <p
          role={messageType === "error" ? "alert" : "status"}
          aria-live="polite"
          className={`mt-3 rounded-lg px-3 py-2 text-sm leading-6 ${
            messageType === "error" ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700"
          }`}
        >
          {message}
        </p>
      )}
    </div>
  );
}
