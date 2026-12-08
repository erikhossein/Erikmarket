"use client";

import { useEffect, useState } from "react";

type Product = {
  id: string;
  name: string;
  sku: string | null;
  stock: number;
  status: string;
  category?: { name: string };
};

type Movement = {
  id: string;
  type: string;
  quantity: number;
  previousStock: number;
  newStock: number;
  reason: string;
  createdAt: string;
  product: { name: string; sku: string | null };
  actor: { name: string; email: string | null };
};

export default function InventoryManager() {
  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [summary, setSummary] = useState({
    totalProducts: 0,
    outOfStock: 0,
    lowStock: 0,
    totalStock: 0
  });
  const [search, setSearch] = useState("");
  const [productId, setProductId] = useState("");
  const [type, setType] = useState("IN");
  const [quantity, setQuantity] = useState("1");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function loadInventory() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/inventory", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) throw new Error(data.message || "دریافت اطلاعات انبار ناموفق بود");
      setProducts(Array.isArray(data.products) ? data.products : []);
      setMovements(Array.isArray(data.movements) ? data.movements : []);
      if (data.summary) setSummary(data.summary);
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "ارتباط با سرور برقرار نشد");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadInventory();
  }, []);

  const filteredProducts = products.filter(product =>
    product.name.toLowerCase().includes(search.toLowerCase()) ||
    (product.sku || "").toLowerCase().includes(search.toLowerCase())
  );

  const selectedProduct = products.find(p => p.id === productId);

  async function submitMovement(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || loading) return;
    setSaving(true);
    setMessage("");

    try {
      const response = await fetch("/api/admin/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          type,
          quantity: Number(quantity),
          reason,
          note
        })
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.success) {
        setMessage(data.message || "ثبت عملیات ناموفق بود");
      } else {
        setMessage("عملیات انبار با موفقیت ثبت شد");
        setQuantity("1");
        setReason("");
        setNote("");
        await loadInventory();
      }
    } catch {
      setMessage("ارتباط با سرور برقرار نشد");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 p-4" dir="rtl" aria-busy={loading || saving}>
      <div>
        <h1 className="text-2xl font-bold">مدیریت انبار</h1>
        <p className="mt-2 text-sm text-gray-500">
          کنترل موجودی، ثبت ورود و خروج و مشاهده گردش کالا
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { title: "تعداد محصولات", value: summary.totalProducts },
          { title: "مجموع موجودی", value: summary.totalStock },
          { title: "موجودی کم", value: summary.lowStock },
          { title: "ناموجود", value: summary.outOfStock }
        ].map(item => (
          <div key={item.title} className="rounded-xl border bg-white p-4">
            <p className="text-sm text-gray-500">{item.title}</p>
            <p className="mt-2 text-2xl font-bold">{item.value.toLocaleString("fa-IR")}</p>
          </div>
        ))}
      </div>

      <form onSubmit={submitMovement} className="space-y-4 rounded-xl border bg-white p-5">
        <h2 className="text-lg font-bold">ثبت عملیات انبار</h2>

        <label className="block space-y-2">
          <span className="text-sm">جست‌وجوی محصول</span>
          <input value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="نام یا کد محصول..."
            className="w-full rounded-lg border p-3" />
        </label>

        <label className="block space-y-2">
          <span className="text-sm">انتخاب محصول</span>
          <select required value={productId}
            onChange={e => setProductId(e.target.value)}
            className="w-full rounded-lg border p-3">
            <option value="">انتخاب محصول</option>
            {filteredProducts.map(product => (
              <option key={product.id} value={product.id}>
                {product.name} - موجودی: {product.stock}
              </option>
            ))}
          </select>
        </label>

        {selectedProduct && (
          <div className="rounded-lg bg-gray-50 p-3 text-sm">
            موجودی فعلی: <strong>{selectedProduct.stock}</strong>
          </div>
        )}

        <label className="block space-y-2">
          <span className="text-sm">نوع عملیات</span>
          <select value={type} onChange={e => setType(e.target.value)}
            className="w-full rounded-lg border p-3">
            <option value="IN">ورود کالا</option>
            <option value="OUT">خروج کالا</option>
            <option value="ADJUSTMENT">اصلاح موجودی (عدد نهایی)</option>
          </select>
        </label>

        <label className="block space-y-2">
          <span className="text-sm">
            {type === "ADJUSTMENT" ? "موجودی نهایی" : "تعداد کالا"}
          </span>
          <input required type="number" min={type === "ADJUSTMENT" ? 0 : 1}
            step="1" value={quantity}
            onChange={e => setQuantity(e.target.value)}
            className="w-full rounded-lg border p-3" />
        </label>

        <label className="block space-y-2">
          <span className="text-sm">دلیل عملیات</span>
          <input required value={reason}
            onChange={e => setReason(e.target.value)}
            placeholder="مثلاً خرید جدید، فروش، اصلاح شمارش..."
            className="w-full rounded-lg border p-3" />
        </label>

        <label className="block space-y-2">
          <span className="text-sm">توضیحات تکمیلی</span>
          <textarea value={note}
            onChange={e => setNote(e.target.value)}
            rows={2} className="w-full rounded-lg border p-3"
            placeholder="توضیحات اختیاری..." />
        </label>

        <button type="submit" disabled={saving || loading || !productId}
          className="rounded-lg bg-blue-600 px-6 py-3 text-white disabled:opacity-50">
          {saving ? "در حال ثبت..." : "ثبت عملیات انبار"}
        </button>
      </form>

      {message && (
        <div role="status" aria-live="polite" className="rounded-lg border bg-gray-50 p-3 text-sm">{message}</div>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-bold">موجودی محصولات</h2>

        <input value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="جست‌وجوی محصول..."
          className="w-full rounded-lg border p-3" />

        {loading ? <p>در حال بارگذاری...</p> :
          filteredProducts.map(product => (
            <div key={product.id}
              className="flex items-center justify-between gap-3 rounded-xl border bg-white p-4">
              <div>
                <p className="font-bold">{product.name}</p>
                <p className="mt-1 text-xs text-gray-500">
                  {product.sku || "بدون کد"} · {product.category?.name || "بدون دسته"}
                </p>
              </div>
              <span className={`rounded-full px-3 py-1 text-sm ${
                product.stock === 0 ? "bg-red-100 text-red-700" :
                product.stock <= 5 ? "bg-yellow-100 text-yellow-700" :
                "bg-green-100 text-green-700"
              }`}>
                {product.stock} عدد
              </span>
            </div>
          ))
        }
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">تاریخچه گردش انبار</h2>

        {movements.length === 0 ? (
          <p className="text-sm text-gray-500">هنوز عملیاتی ثبت نشده است.</p>
        ) : movements.map(movement => (
          <div key={movement.id} className="space-y-2 rounded-xl border bg-white p-4">
            <div className="flex flex-wrap justify-between gap-2">
              <strong>{movement.product.name}</strong>
              <span className="text-xs text-gray-500">
                {new Date(movement.createdAt).toLocaleString("fa-IR")}
              </span>
            </div>
            <p className="text-sm">
              {movement.type === "IN" ? "ورود کالا" :
                movement.type === "OUT" ? "خروج کالا" : "اصلاح موجودی"}
              {" · "} {movement.previousStock} ← {movement.newStock}
            </p>
            <p className="text-sm text-gray-600">دلیل: {movement.reason}</p>
            <p className="text-xs text-gray-500">
              ثبت‌کننده: {movement.actor.name}
            </p>
          </div>
        ))}
      </section>
    </div>
  );
}
