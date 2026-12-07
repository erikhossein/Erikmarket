"use client";

export default function AddToCart({ product }: {
  product: { id: string; name: string; slug: string; price: number; image: string };
}) {
  function add() {
    try {
      const cart = JSON.parse(localStorage.getItem("erikmarket_cart") || "[]");
      const existing = cart.find((item: { id: string }) => item.id === product.id);

      if (existing) existing.quantity += 1;
      else cart.push({ ...product, quantity: 1 });

      localStorage.setItem("erikmarket_cart", JSON.stringify(cart));
      alert("محصول به سبد خرید اضافه شد.");
    } catch {
      alert("افزودن محصول انجام نشد.");
    }
  }

  return (
    <button onClick={add} className="w-full rounded-xl bg-[#263c32] px-6 py-4 font-bold text-white">
      افزودن به سبد خرید
    </button>
  );
}
