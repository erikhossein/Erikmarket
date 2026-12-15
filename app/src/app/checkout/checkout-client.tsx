"use client";

import { useEffect, useRef, useState } from "react";
import { isValidCheckoutCart } from "@/lib/checkout-validation.mjs";
import Link from "next/link";
import CheckoutOrderSummary from "./checkout-order-summary";

type Address = {
  id: string;
  title: string | null;
  recipient: string;
  phone: string;
  province: string;
  city: string;
  addressLine: string;
  postalCode: string | null;
};

type Shipping = {
  id: string;
  name: string;
  price: number;
  estimatedDays: number;
};

export default function CheckoutClient() {
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [shipping, setShipping] = useState<Shipping[]>([]);
  const [addressId, setAddressId] = useState("");
  const [shippingId, setShippingId] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadCheckoutOptions() {
      try {
        const [addressResponse, shippingResponse] = await Promise.all([
          fetch("/api/account/addresses"),
          fetch("/api/shipping"),
        ]);
        const [addressData, shippingData] = await Promise.all([
          addressResponse.json(),
          shippingResponse.json(),
        ]);

        if (!addressResponse.ok) {
          throw new Error(addressData.error || "دریافت آدرس‌ها ناموفق بود.");
        }
        if (!shippingResponse.ok) {
          throw new Error(shippingData.error || "دریافت روش‌های ارسال ناموفق بود.");
        }
        if (!Array.isArray(addressData.addresses) || !Array.isArray(shippingData.shippingMethods)) {
          throw new Error("اطلاعات آدرس یا روش ارسال معتبر نیست.");
        }

        const addressList = addressData.addresses as Address[];
        const shippingList = shippingData.shippingMethods as Shipping[];
        setAddresses(addressList);
        setShipping(shippingList);
        setAddressId(addressList[0]?.id || "");
        setShippingId(shippingList[0]?.id || "");
      } catch (e) {
        setError(e instanceof Error ? e.message : "دریافت اطلاعات با مشکل مواجه شد.");
      } finally {
        setLoading(false);
      }
    }

    loadCheckoutOptions();
  }, []);

  if (loading) return <p role="status" aria-live="polite" className="p-10 text-center">در حال دریافت اطلاعات...</p>;

  async function submitOrder() {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setError("");

    try {
      const cart = JSON.parse(localStorage.getItem("erikmarket_cart") || "[]");

      if (!Array.isArray(cart) || !cart.length) {
        setError("سبد خرید شما خالی است.");
        submittingRef.current = false;
        setSubmitting(false);
        return;
      }
      if (!isValidCheckoutCart(cart)) {
        setError("اطلاعات سبد خرید معتبر نیست. لطفاً سبد خرید را دوباره بررسی کنید.");
        submittingRef.current = false;
        setSubmitting(false);
        return;
      }
      if (!addressId || !shippingId) {
        setError("آدرس و روش ارسال را انتخاب کنید.");
        submittingRef.current = false;
        setSubmitting(false);
        return;
      }

      // Recheck saleability, live price and stock at the final checkout step.
      // The order API remains authoritative and repeats all checks transactionally.
      const productIds = [...new Set(cart.map((item: { id: string }) => item.id))];
      const productsResponse = await fetch(
        `/api/products?ids=${encodeURIComponent(productIds.join(","))}`,
        { cache: "no-store" }
      );
      const productsData = await productsResponse.json();
      if (!productsResponse.ok || !Array.isArray(productsData.products)) {
        throw new Error("بررسی نهایی قیمت و موجودی محصولات انجام نشد؛ دوباره تلاش کنید.");
      }
      const liveProducts = new Map<string, {
        id: string;
        name: string;
        slug: string;
        price: number | string;
        stock: number;
        images?: { url: string }[];
      }>(productsData.products.map((product: {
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
      const quantities = new Map<string, number>();
      for (const item of cart as { id: string; quantity: number }[]) {
        quantities.set(item.id, (quantities.get(item.id) ?? 0) + item.quantity);
      }
      for (const [id, quantity] of quantities) {
        const product = liveProducts.get(id);
        const price = Number(product?.price);
        if (!product || !Number.isFinite(price) || price <= 0 ||
            !Number.isSafeInteger(product.stock) || product.stock < quantity) {
          throw new Error("یکی از محصولات ناموجود شده یا موجودی کافی ندارد. سبد خرید را اصلاح کنید.");
        }
      }
      const refreshedCart = (cart as Record<string, unknown>[]).map((item) => {
        const product = liveProducts.get(String(item.id))!;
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
      localStorage.setItem("erikmarket_cart", JSON.stringify(refreshedCart));

      const checkoutItems = cart.map((item: { id: string; quantity: number }) => ({
        productId: item.id,
        quantity: item.quantity,
      })).sort((a, b) => a.productId.localeCompare(b.productId));
      const normalizedCouponCode = couponCode.trim().toUpperCase();
      const fingerprint = JSON.stringify({ addressId, shippingId, couponCode: normalizedCouponCode, items: checkoutItems });
      const tokenStorageKey = "eriksport_checkout_attempt";
      let checkoutToken = "";
      try {
        const savedAttempt = JSON.parse(localStorage.getItem(tokenStorageKey) || "null") as
          | { fingerprint?: string; token?: string }
          | null;
        if (savedAttempt?.fingerprint === fingerprint &&
            typeof savedAttempt.token === "string" &&
            /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(savedAttempt.token)) {
          checkoutToken = savedAttempt.token;
        }
      } catch {
        // Replace malformed local attempt data with a fresh idempotency token.
      }
      if (!checkoutToken) {
        checkoutToken = crypto.randomUUID();
        localStorage.setItem(tokenStorageKey, JSON.stringify({ fingerprint, token: checkoutToken }));
      }

      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          addressId,
          shippingId,
          checkoutToken,
          couponCode: normalizedCouponCode,
          items: checkoutItems,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "ثبت سفارش ناموفق بود.");
      localStorage.removeItem("erikmarket_cart");
      localStorage.removeItem(tokenStorageKey);
      window.location.href = `/account/orders/${data.order.id}`;
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در ثبت سفارش");
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <main dir="rtl" aria-labelledby="checkout-heading" className="min-h-screen bg-[#faf9f6] px-3 py-6 sm:px-5 sm:py-10">
      <div className="mx-auto max-w-3xl">
        <Link href="/cart" className="inline-flex min-h-10 items-center text-sm font-semibold text-gray-500 hover:text-gray-900">← بازگشت به سبد خرید</Link>
        <h1 id="checkout-heading" className="mb-8 mt-5 text-2xl font-black sm:text-3xl">تسویه‌حساب و ثبت سفارش</h1>
        <section aria-labelledby="checkout-address-heading" className="mb-6 rounded-2xl border bg-white p-4 sm:p-5">
          <h2 id="checkout-address-heading" className="mb-4 text-lg font-bold">انتخاب آدرس تحویل</h2>
          {addresses.length === 0 ? (
            <div className="rounded-xl bg-amber-50 p-4">
              <p className="text-sm leading-7 text-amber-900">برای ثبت سفارش ابتدا باید نشانی تحویل را در حساب کاربری خود ثبت کنید.</p>
              <Link href="/account/addresses" className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-[#263c32] px-4 py-2 text-sm font-bold text-white">ثبت نشانی جدید</Link>
            </div>
          ) : addresses.map((address) => (
            <label key={address.id} className="mb-3 flex cursor-pointer gap-3 rounded-xl border p-3 sm:p-4">
              <input type="radio" name="address" checked={addressId === address.id} onChange={() => setAddressId(address.id)} />
              <span className="min-w-0 text-sm leading-7">
                <strong>{address.title || address.recipient}</strong>
                <br />{address.province}، {address.city}، {address.addressLine}
                <br />{address.phone}
              </span>
            </label>
          ))}
        </section>

        <section aria-labelledby="checkout-shipping-heading" className="mb-6 rounded-2xl border bg-white p-4 sm:p-5">
          <h2 id="checkout-shipping-heading" className="mb-4 text-lg font-bold">روش ارسال</h2>
          {shipping.length === 0 ? (
            <p role="status" className="rounded-xl bg-amber-50 p-4 text-sm leading-7 text-amber-900">در حال حاضر روش ارسالی برای ثبت سفارش فعال نیست. لطفاً بعداً دوباره مراجعه کنید.</p>
          ) : shipping.map((method) => (
            <label key={method.id} className="mb-3 flex flex-wrap cursor-pointer items-center justify-between gap-3 rounded-xl border p-4">
              <span className="flex min-w-0 flex-1 items-center gap-3">
                <input type="radio" name="shipping" checked={shippingId === method.id} onChange={() => setShippingId(method.id)} />
                <span>
                  <strong>{method.name}</strong>
                  <span className="block text-xs text-gray-500">حدود {method.estimatedDays} روز کاری</span>
                </span>
              </span>
              <strong className="shrink-0 text-sm">{method.price.toLocaleString("fa-IR")} تومان</strong>
            </label>
          ))}
        </section>

        <section aria-labelledby="checkout-coupon-heading" className="mb-6 rounded-2xl border bg-white p-4 sm:p-5">
          <label id="checkout-coupon-heading" htmlFor="checkout-coupon" className="mb-3 block text-lg font-bold">کد تخفیف</label>
          <input
            id="checkout-coupon"
            type="text"
            value={couponCode}
            onChange={(event) => setCouponCode(event.target.value)}
            maxLength={40}
            autoComplete="off"
            dir="ltr"
            placeholder="مثلاً WELCOME10"
            className="min-h-12 w-full rounded-xl border border-neutral-300 px-4 text-left outline-none focus:border-neutral-700 focus:ring-2 focus:ring-neutral-200"
          />
          <p className="mt-2 text-xs leading-6 text-gray-500">اعتبار کد، سقف استفاده و مبلغ تخفیف هنگام ثبت سفارش در سرور بررسی می‌شود.</p>
        </section>

        <CheckoutOrderSummary shippingPrice={shipping.find((method) => method.id === shippingId)?.price ?? 0} />

        {error && <p role="alert" aria-live="assertive" className="mb-4 rounded-xl bg-red-50 p-4 text-sm leading-7 text-red-700">{error}</p>}

        <button
          type="button"
          onClick={submitOrder}
          aria-busy={submitting}
          disabled={!addresses.length || !shipping.length || submitting}
          className="min-h-12 w-full rounded-xl bg-[#263c32] px-6 py-4 font-bold text-white transition hover:bg-[#1d3027] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#263c32] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? "در حال ثبت سفارش..." : "ثبت سفارش"}
        </button>
      </div>
    </main>
  );
}
