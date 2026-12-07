"use client";

import { useEffect, useRef, useState } from "react";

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

  if (loading) return <p className="p-10 text-center">در حال دریافت اطلاعات...</p>;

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
      const validCart = cart.every(
        (item: unknown) =>
          item !== null &&
          typeof item === "object" &&
          "id" in item &&
          typeof item.id === "string" &&
          item.id.trim().length > 0 &&
          "quantity" in item &&
          Number.isSafeInteger(item.quantity) &&
          item.quantity >= 1 &&
          item.quantity <= 99
      );
      if (!validCart) {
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

      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          addressId,
          shippingId,
          items: cart.map((item: { id: string; quantity: number }) => ({
            productId: item.id,
            quantity: item.quantity,
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "ثبت سفارش ناموفق بود.");
      localStorage.removeItem("erikmarket_cart");
      window.location.href = `/account/orders`;
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در ثبت سفارش");
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <main dir="rtl" className="min-h-screen bg-[#faf9f6] px-5 py-10">
      <div className="mx-auto max-w-3xl">
        <h1 className="mb-8 text-3xl font-black">تسویه‌حساب و ثبت سفارش</h1>
        <section className="mb-6 rounded-2xl border bg-white p-5">
          <h2 className="mb-4 text-lg font-bold">انتخاب آدرس تحویل</h2>
          {addresses.length === 0 ? (
            <p className="text-sm text-gray-500">هنوز آدرسی ثبت نکرده‌اید.</p>
          ) : addresses.map((address) => (
            <label key={address.id} className="mb-3 flex cursor-pointer gap-3 rounded-xl border p-4">
              <input type="radio" name="address" checked={addressId === address.id} onChange={() => setAddressId(address.id)} />
              <span className="text-sm leading-7">
                <strong>{address.title || address.recipient}</strong>
                <br />{address.province}، {address.city}، {address.addressLine}
                <br />{address.phone}
              </span>
            </label>
          ))}
        </section>

        <section className="mb-6 rounded-2xl border bg-white p-5">
          <h2 className="mb-4 text-lg font-bold">روش ارسال</h2>
          {shipping.length === 0 ? (
            <p className="text-sm text-gray-500">روش ارسالی در حال حاضر فعال نیست.</p>
          ) : shipping.map((method) => (
            <label key={method.id} className="mb-3 flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-4">
              <span className="flex items-center gap-3">
                <input type="radio" name="shipping" checked={shippingId === method.id} onChange={() => setShippingId(method.id)} />
                <span>
                  <strong>{method.name}</strong>
                  <span className="block text-xs text-gray-500">حدود {method.estimatedDays} روز کاری</span>
                </span>
              </span>
              <strong>{method.price.toLocaleString("fa-IR")} تومان</strong>
            </label>
          ))}
        </section>

        {error && <p className="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}

        <button
          onClick={submitOrder}
          disabled={!addresses.length || !shipping.length || submitting}
          className="w-full rounded-xl bg-[#263c32] px-6 py-4 font-bold text-white disabled:opacity-50"
        >
          {submitting ? "در حال ثبت سفارش..." : "ثبت سفارش"}
        </button>
      </div>
    </main>
  );
}
