"use client";

import { useEffect, useMemo, useState } from "react";

type Product = {
  id: string;
  name: string;
  slug?: string;
  status: string;
  price?: number | string;
  compareAtPrice?: number | string | null;
  description?: string | null;
  stock?: number;
  revisions?: Array<{
    id: string;
    name: string;
    description: string | null;
    price: number | string;
    compareAtPrice: number | string | null;
    stock: number;
  }>;
  seller?: {
    id: string;
    storeName: string;
    status: string;
    user?: { name: string; email: string };
  };
  categoryId?: string;
  brandId?: string | null;
  attributeValues?: Array<{ attributeId: string; value: string; attribute?: { name: string; type: string } }>;
  category?: { name?: string };
  createdAt: string;
};

const labels: Record<string, string> = {
  DRAFT: "پیش‌نویس",
  PENDING_REVIEW: "در انتظار تأیید",
  APPROVED: "تأیید شده",
  REJECTED: "رد شده",
  ARCHIVED: "بایگانی شده"
};

export default function ProductManager() {
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [categories, setCategories] = useState<any[]>([]);
  const [brands, setBrands] = useState<any[]>([]);
  const [sellers, setSellers] = useState<any[]>([]);
  const [form, setForm] = useState({ name: "", slug: "", sellerId: "", categoryId: "", brandId: "", price: "", compareAtPrice: "", stock: "0", sku: "", description: "" });
  const [attributeValues, setAttributeValues] = useState<Record<string, string>>({});
  const [galleryProductId, setGalleryProductId] = useState("");
  const [galleryImages, setGalleryImages] = useState<Record<string, any[]>>({});
  const [galleryBusy, setGalleryBusy] = useState("");
  const [editingProduct, setEditingProduct] = useState("");
  const [editForm, setEditForm] = useState({ name: "", description: "", price: "", compareAtPrice: "", stock: "", categoryId: "", brandId: "" });
  const [editAttributeValues, setEditAttributeValues] = useState<Record<string, string>>({});
  const [optionsLoading, setOptionsLoading] = useState(false);

  async function startEdit(product: Product) {
    if (busy || optionsLoading) return;
    setBusy(product.id);
    setMessage("");
    try {
      const [categoryResponse, brandResponse] = await Promise.all([
        fetch("/api/admin/categories", { credentials: "include" }),
        fetch("/api/admin/brands", { credentials: "include" })
      ]);
      const [categoryResult, brandResult] = await Promise.all([categoryResponse.json(), brandResponse.json()]);
      if (!categoryResponse.ok || !brandResponse.ok) throw new Error("دریافت دسته‌بندی‌ها یا برندها ناموفق بود");
      setCategories(categoryResult.categories || []);
      setBrands(brandResult.brands || []);
      setEditAttributeValues(Object.fromEntries((product.attributeValues || []).map(item => [item.attributeId, item.value])));
      setEditForm({
        name: product.name,
        description: product.description || "",
        price: String(product.price ?? ""),
        compareAtPrice: product.compareAtPrice == null ? "" : String(product.compareAtPrice),
        stock: String(product.stock ?? 0),
        categoryId: product.categoryId || "",
        brandId: product.brandId || ""
      });
      setEditingProduct(product.id);
    } catch (error: any) {
      setMessage(error.message || "آماده‌سازی فرم ویرایش محصول ناموفق بود");
    } finally {
      setBusy("");
    }
  }

  async function saveProductEdit(productId: string) {
    setBusy(productId);
    setMessage("");
    try {
      const response = await fetch("/api/admin/products", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          action: "EDIT",
          ...editForm,
          price: Number(editForm.price),
          compareAtPrice: editForm.compareAtPrice ? Number(editForm.compareAtPrice) : null,
          stock: Number(editForm.stock),
          attributes: Object.entries(editAttributeValues).map(([attributeId, value]) => ({
            attributeId,
            value
          }))
        })
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "ویرایش محصول ناموفق بود");
      setMessage(result.message || "تغییرات ثبت شد");
      setEditingProduct("");
      await load();
    } catch (error: any) {
      setMessage(error.message || "خطا در ویرایش محصول");
    } finally {
      setBusy("");
    }
  }

  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const selectedCategory = categories.find(c => c.id === form.categoryId);

  async function openCreateForm() {
    if (optionsLoading || busy) return;
    setOptionsLoading(true);
    setMessage("");
    try {
      const [categoryResponse, sellerResponse, brandResponse] = await Promise.all([
        fetch("/api/admin/categories", { credentials: "include" }),
        fetch("/api/admin/sellers", { credentials: "include" }),
        fetch("/api/admin/brands", { credentials: "include" })
      ]);
      const [c, s, b] = await Promise.all([
        categoryResponse.json(), sellerResponse.json(), brandResponse.json()
      ]);
      if (!categoryResponse.ok || !sellerResponse.ok || !brandResponse.ok) {
        throw new Error("دریافت فهرست دسته‌ها، فروشندگان یا برندها ناموفق بود");
      }
      setCategories(c.categories || []);
      setSellers((s.sellers || []).filter((x: any) => x.status === "APPROVED"));
      setBrands((b.brands || []).filter((x: any) => x.isActive));
      setShowCreateForm(true);
    } catch (error: any) {
      setMessage(error.message || "آماده‌سازی فرم محصول ناموفق بود");
      setShowCreateForm(false);
    } finally {
      setOptionsLoading(false);
    }
  }

  async function createProduct(e: any) {
    e.preventDefault();
    setBusy("create");
    setMessage("");
    try {
      const response = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          ...form,
          price: Number(form.price),
          compareAtPrice: form.compareAtPrice ? Number(form.compareAtPrice) : null,
          stock: Number(form.stock),
          attributes: Object.entries(attributeValues).map(([attributeId, value]) => ({ attributeId, value }))
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "ثبت محصول ناموفق بود");
      if (imageFiles.length) {
        const imageData = new FormData();
        imageFiles.forEach(file => imageData.append("files", file));
        const imageResponse = await fetch(`/api/admin/products/${result.product.id}/images`, {
          method: "POST",
          credentials: "include",
          body: imageData
        });
        const imageResult = await imageResponse.json();
        if (!imageResponse.ok) throw new Error(imageResult.message || "آپلود تصاویر ناموفق بود");
      }
      setMessage("محصول با موفقیت ثبت شد.");
      setForm({ name: "", slug: "", sellerId: "", categoryId: "", brandId: "", price: "", compareAtPrice: "", stock: "0", sku: "", description: "" });
      setAttributeValues({});
      setImageFiles([]);
      setShowCreateForm(false);
      await load();
    } catch (error: any) {
      setMessage(error.message || "خطا در ثبت محصول");
    } finally {
      setBusy("");
    }
  }


  
async function loadGallery(productId: string) {
  setGalleryBusy(productId);
  try {
    const response = await fetch(`/api/admin/products/${productId}/images`, {
      credentials: "include",
      cache: "no-store"
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "دریافت تصاویر ناموفق بود");
    setGalleryImages(prev => ({ ...prev, [productId]: result.images || [] }));
  } catch (error: any) {
    setMessage(error.message || "خطا در دریافت تصاویر");
  } finally {
    setGalleryBusy("");
  }
}

async function toggleGallery(productId: string) {
  if (galleryProductId === productId) {
    setGalleryProductId("");
    return;
  }
  setGalleryProductId(productId);
  await loadGallery(productId);
}

async function setPrimaryImage(productId: string, imageId: string) {
  setGalleryBusy(productId);
  try {
    const response = await fetch(`/api/admin/products/${productId}/images`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageId })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "انتخاب تصویر اصلی ناموفق بود");
    await loadGallery(productId);
  } catch (error: any) {
    setMessage(error.message || "خطا در انتخاب تصویر");
  } finally {
    setGalleryBusy("");
  }
}

async function deleteGalleryImage(productId: string, imageId: string) {
  if (!confirm("این تصویر حذف شود؟")) return;
  setGalleryBusy(productId);
  try {
    const response = await fetch(
      `/api/admin/products/${productId}/images?imageId=${encodeURIComponent(imageId)}`,
      { method: "DELETE", credentials: "include" }
    );
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "حذف تصویر ناموفق بود");
    await loadGallery(productId);
  } catch (error: any) {
    setMessage(error.message || "خطا در حذف تصویر");
  } finally {
    setGalleryBusy("");
  }
}

async function uploadMoreImages(productId: string, fileList: FileList | null) {
  if (!fileList?.length) return;
  const files = Array.from(fileList).slice(0, 10);
  const data = new FormData();
  files.forEach(file => data.append("files", file));
  setGalleryBusy(productId);
  try {
    const response = await fetch(`/api/admin/products/${productId}/images`, {
      method: "POST",
      credentials: "include",
      body: data
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "آپلود تصاویر ناموفق بود");
    await loadGallery(productId);
    setMessage("تصاویر جدید اضافه شدند");
  } catch (error: any) {
    setMessage(error.message || "خطا در آپلود تصاویر");
  } finally {
    setGalleryBusy("");
  }
}

async function load() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/products", {
        credentials: "include",
        cache: "no-store"
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "دریافت محصولات ناموفق بود");
      }

      setProducts(result.products || []);
      setMessage("");
    } catch (error: any) {
      setMessage(error.message || "خطا در دریافت محصولات");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function changeStatus(product: Product, action: string) {
    if (busy) return;

    const messages: Record<string, string> = {
      APPROVE: "این محصول تأیید و منتشر شود؟",
      REJECT: "این محصول رد شود؟",
      REQUEST_CHANGES: "برای این محصول درخواست اصلاح ثبت شود؟",
      ARCHIVE: "این محصول بایگانی شود؟",
      RESTORE: "این محصول به پیش‌نویس بازگردد؟"
    };

    let reason = "";

    if (["REJECT", "REQUEST_CHANGES"].includes(action)) {
      reason = prompt("توضیحات را وارد کن:")?.trim() || "";
      if (!reason) return;
    }

    if (!confirm(messages[action])) return;

    setBusy(product.id);
    setMessage("");

    try {
      const response = await fetch("/api/admin/products", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          action,
          reason
        })
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "عملیات ناموفق بود");
      }

      setMessage(result.message);
      await load();
    } catch (error: any) {
      setMessage(error.message || "خطا در تغییر محصول");
    } finally {
      setBusy("");
    }
  }

  const filtered = useMemo(() => {
    return products.filter(product => {
      const text = [
        product.name,
        product.slug,
        product.seller?.storeName,
        product.category?.name
      ].join(" ").toLowerCase();

      return (
        text.includes(search.toLowerCase()) &&
        (filter === "ALL" || product.status === filter)
      );
    });
  }, [products, search, filter]);

  const card = "min-w-0 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm sm:p-4";
  const button = "rounded-xl px-3 py-2 text-sm font-bold disabled:opacity-50";

  if (loading && products.length === 0) {
    return <div dir="rtl" role="status" aria-live="polite" className="p-8 text-center">در حال دریافت محصولات...</div>;
  }

  return (
    <main dir="rtl" aria-labelledby="admin-products-heading" className="min-h-screen min-w-0 bg-gray-50 p-3 sm:p-4 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">

  
      <div className="flex justify-start">
        <button type="button" disabled={optionsLoading || !!busy} onClick={openCreateForm}
          className="rounded-xl bg-blue-700 px-5 py-3 font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">
          {optionsLoading ? "در حال آماده‌سازی..." : "+ افزودن محصول جدید"}
        </button>
      </div>

      {showCreateForm && (
        <form onSubmit={createProduct} className="min-w-0 space-y-4 rounded-2xl border bg-white p-3 shadow-sm sm:p-5">
          <h2 className="text-xl font-black">افزودن محصول جدید</h2>
          <div className="grid gap-3 md:grid-cols-2">
            <input required placeholder="نام محصول" className="rounded-xl border p-3"
              value={form.name} onChange={e => setForm({...form, name:e.target.value})} />
            <input required placeholder="نامک انگلیسی محصول" className="rounded-xl border p-3"
              value={form.slug} onChange={e => setForm({...form, slug:e.target.value})} />
            <select required className="rounded-xl border p-3" value={form.sellerId}
              onChange={e => setForm({...form, sellerId:e.target.value})}>
              <option value="">انتخاب فروشنده تأییدشده</option>
              {sellers.map(x => <option key={x.id} value={x.id}>{x.storeName}</option>)}
            </select>
            <select className="rounded-xl border p-3" value={form.brandId} onChange={e => setForm({...form, brandId:e.target.value})}>
              <option value="">بدون برند</option>
              {brands.map((brand: any) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
            </select>
            <select required className="rounded-xl border p-3" value={form.categoryId}
              onChange={e => {setForm({...form, categoryId:e.target.value}); setAttributeValues({});}}>
              <option value="">انتخاب دسته‌بندی</option>
              {categories.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
            <input required type="number" min="1" placeholder="قیمت" className="rounded-xl border p-3"
              value={form.price} onChange={e => setForm({...form, price:e.target.value})} />
            <input type="number" min="0" placeholder="قیمت قبل از تخفیف" className="rounded-xl border p-3"
              value={form.compareAtPrice} onChange={e => setForm({...form, compareAtPrice:e.target.value})} />
            <input required type="number" min="0" placeholder="موجودی" className="rounded-xl border p-3"
              value={form.stock} onChange={e => setForm({...form, stock:e.target.value})} />
            <input placeholder="کد محصول (SKU)" className="rounded-xl border p-3"
              value={form.sku} onChange={e => setForm({...form, sku:e.target.value})} />
          </div>
          <textarea placeholder="توضیحات محصول" className="w-full rounded-xl border p-3"
            value={form.description} onChange={e => setForm({...form, description:e.target.value})} />

          <div className="space-y-2">
          <label className="block font-bold">تصاویر محصول (حداکثر ۵ تصویر)</label>
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple
            onChange={e => setImageFiles(Array.from(e.target.files || []).slice(0, 5))}
            className="w-full rounded-xl border p-3" />
          <p className="text-sm text-gray-500">{imageFiles.length} تصویر انتخاب شده</p>
          {imageFiles.map((file, i) => <p key={i} className="text-sm">{file.name}</p>)}
        </div>
        {selectedCategory?.attributes?.some((a: any) => a.isActive !== false) && (
            <section className="space-y-3 rounded-xl bg-gray-50 p-4">
              <h3 className="font-bold">ویژگی‌های اختصاصی {selectedCategory.name}</h3>
              <div className="grid gap-3 md:grid-cols-2">
                {selectedCategory.attributes.filter((a: any) => a.isActive !== false).map((a: any) => (
                  <label key={a.id} className="space-y-1 text-sm font-medium">
                    <span>{a.name}{a.isRequired ? " *" : ""}</span>
                    {a.type === "SELECT" ? (
                      <select required={a.isRequired} className="w-full rounded-xl border p-3"
                        value={attributeValues[a.id] || ""}
                        onChange={e => setAttributeValues({...attributeValues, [a.id]:e.target.value})}>
                        <option value="">انتخاب کنید</option>
                        {(Array.isArray(a.options) ? a.options : []).map((o: any) => {
                          const value = typeof o === "string" ? o : o.value;
                          return <option key={value} value={value}>{typeof o === "string" ? o : o.label || value}</option>;
                        })}
                      </select>
                    ) : a.type === "BOOLEAN" ? (
                      <select className="w-full rounded-xl border p-3" value={attributeValues[a.id] || ""}
                        onChange={e => setAttributeValues({...attributeValues, [a.id]:e.target.value})}>
                        <option value="">انتخاب کنید</option><option value="true">بله</option><option value="false">خیر</option>
                      </select>
                    ) : (
                      <input required={a.isRequired} type={a.type === "NUMBER" ? "number" : a.type === "COLOR" ? "text" : "text"}
                        className="w-full rounded-xl border p-3" value={attributeValues[a.id] || ""}
                        onChange={e => setAttributeValues({...attributeValues, [a.id]:e.target.value})} />
                    )}
                  </label>
                ))}
              </div>
            </section>
          )}
          <p className="text-sm text-gray-500">محصول پس از ثبت در وضعیت پیش‌نویس قرار می‌گیرد.</p>
          <div className="flex flex-wrap gap-2">
            <button disabled={busy === "create"} className="rounded-xl bg-green-700 px-5 py-3 font-bold text-white disabled:opacity-50">
              {busy === "create" ? "در حال ثبت..." : "ثبت محصول"}
            </button>
            <button type="button" onClick={() => setShowCreateForm(false)} className="rounded-xl bg-gray-200 px-5 py-3 font-bold">
              انصراف
            </button>
          </div>
        </form>
      )}

      <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 id="admin-products-heading" className="break-words text-xl font-black text-gray-900 sm:text-2xl">
              مدیریت محصولات
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              بررسی، تأیید و مدیریت محصولات فروشندگان
            </p>
          </div>

          <button
            type="button"
            onClick={load}
            className={button + " bg-gray-900 text-white"}
          >
            بروزرسانی
          </button>
        </header>

        {message && (
          <div role="status" aria-live="polite" className="rounded-xl border border-gray-200 bg-white p-3 text-sm">
            {message}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {[
            ["کل محصولات", products.length],
            ["در انتظار تأیید", products.filter(p => p.status === "PENDING_REVIEW").length],
            ["تأیید شده", products.filter(p => p.status === "APPROVED").length],
            ["رد شده", products.filter(p => p.status === "REJECTED").length],
            ["بایگانی", products.filter(p => p.status === "ARCHIVED").length]
          ].map(([title, value]) => (
            <div className={card} key={String(title)}>
              <p className="text-sm text-gray-500">{title}</p>
              <p className="mt-2 text-2xl font-black">{value}</p>
            </div>
          ))}
        </div>

        <section role="search" aria-label="جست‌وجو و فیلتر محصولات" className={card + " space-y-3"}>
          <input
            type="search"
            aria-label="جست‌وجوی محصول، فروشگاه یا دسته‌بندی"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="جست‌وجوی محصول، فروشگاه یا دسته‌بندی..."
            className="w-full rounded-xl border border-gray-300 p-3 text-sm outline-none focus:border-emerald-600"
          />

          <select
            aria-label="فیلتر وضعیت محصول"
            value={filter}
            onChange={e => setFilter(e.target.value)}
            className="w-full rounded-xl border border-gray-300 bg-white p-3 text-sm"
          >
            <option value="ALL">همه وضعیت‌ها</option>
            <option value="PENDING_REVIEW">در انتظار تأیید</option>
            <option value="APPROVED">تأیید شده</option>
            <option value="DRAFT">پیش‌نویس</option>
            <option value="REJECTED">رد شده</option>
            <option value="ARCHIVED">بایگانی شده</option>
          </select>
        </section>

        <section aria-label="فهرست محصولات" className="space-y-3">
          {filtered.map(product => (
            <article className={card} key={product.id} aria-labelledby={`admin-product-${product.id}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 id={`admin-product-${product.id}`} className="break-words text-lg font-black">{product.name}</h2>
                  <p className="mt-1 text-sm text-gray-500">
                    فروشگاه: {product.seller?.storeName || "نامشخص"}
                  </p>
                  <p className="mt-1 text-sm text-gray-500">
                    فروشنده: {product.seller?.user?.name || "نامشخص"}
                  </p>
                  <p className="mt-1 text-sm text-gray-500">
                    دسته‌بندی: {product.category?.name || "بدون دسته‌بندی"}
                  </p>
              {product.attributeValues?.length ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {product.attributeValues.map((item) => (
                    <span key={item.attributeId} className="rounded-lg bg-blue-50 px-2 py-1 text-xs text-blue-800">
                      {item.attribute?.name || "ویژگی"}: {item.value}
                    </span>
                  ))}
                </div>
              ) : null}
                </div>

                <span className="rounded-full bg-gray-100 px-3 py-2 text-sm font-bold">
                  {labels[product.status] || product.status}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-gray-50 p-3 sm:gap-3">
                <div>
                  <p className="text-xs text-gray-500">قیمت</p>
                  <p className="mt-1 font-bold">
                    {product.price != null
                      ? new Intl.NumberFormat("fa-IR").format(Number(product.price)) + " تومان"
                      : "ثبت نشده"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">موجودی</p>
                  <p className="mt-1 font-bold">
                    {product.stock ?? "ثبت نشده"}
                  </p>
                </div>
              </div>

              <p className="mt-3 text-xs text-gray-400">
                تاریخ ثبت: {new Date(product.createdAt).toLocaleDateString("fa-IR")}
              </p>

        
      <div className="mt-4">
        <button
          type="button"
          disabled={!!galleryBusy}
          onClick={() => toggleGallery(product.id)}
          className={button + " bg-indigo-700 text-white"}
        >
          {galleryProductId === product.id ? "بستن گالری تصاویر" : "مدیریت تصاویر محصول"}
        </button>

        {galleryProductId === product.id && (
          <section className="mt-3 space-y-3 rounded-xl border bg-gray-50 p-4">
            <h3 className="font-bold">گالری تصاویر محصول</h3>
            <label className="block text-sm font-medium">
              افزودن تصاویر جدید (حداکثر ۱۰ فایل در هر بار)
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                disabled={!!galleryBusy}
                onChange={e => {
                  uploadMoreImages(product.id, e.target.files);
                  e.target.value = "";
                }}
                className="mt-2 block w-full rounded-xl border bg-white p-3"
              />
            </label>

            {galleryBusy === product.id && <p className="text-sm">در حال انجام...</p>}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {(galleryImages[product.id] || []).map((image: any) => (
                <div key={image.id} className="rounded-xl border bg-white p-2">
                  <img
                    src={image.url}
                    alt={image.altText || product.name}
                    className="h-32 w-full rounded-lg object-cover"
                  />
                  {image.isPrimary && (
                    <p className="mt-2 text-center text-sm font-bold text-emerald-700">
                      تصویر اصلی
                    </p>
                  )}
                  <div className="mt-2 flex flex-col gap-2">
                    {!image.isPrimary && (
                      <button
                        type="button"
                        disabled={!!galleryBusy}
                        onClick={() => setPrimaryImage(product.id, image.id)}
                        className="rounded-lg bg-emerald-700 px-2 py-2 text-xs text-white"
                      >
                        انتخاب تصویر اصلی
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!!galleryBusy}
                      onClick={() => deleteGalleryImage(product.id, image.id)}
                      className="rounded-lg bg-red-600 px-2 py-2 text-xs text-white"
                    >
                      حذف تصویر
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {(galleryImages[product.id] || []).length === 0 && (
              <p className="text-sm text-gray-500">هنوز تصویری برای این محصول ثبت نشده است.</p>
            )}
          </section>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
                {editingProduct === product.id ? (
  <section className="mb-4 space-y-3 rounded-xl border bg-blue-50 p-4">
    <h3 className="font-bold">ویرایش محصول</h3>
    <input value={editForm.name} onChange={e => setEditForm({ ...editForm, name: e.target.value })} placeholder="نام محصول" className="w-full rounded-xl border p-3" />
    <textarea value={editForm.description} onChange={e => setEditForm({ ...editForm, description: e.target.value })} placeholder="توضیحات" className="w-full rounded-xl border p-3" rows={4} />
    <select value={editForm.categoryId} onChange={e => setEditForm({ ...editForm, categoryId: e.target.value })} className="w-full rounded-xl border bg-white p-3">
      <option value="">انتخاب دسته‌بندی</option>
      {categories.map((category: any) => <option key={category.id} value={category.id}>{category.name}</option>)}
    </select>
    <select value={editForm.brandId} onChange={e => setEditForm({ ...editForm, brandId: e.target.value })} className="w-full rounded-xl border bg-white p-3">
      <option value="">بدون برند</option>
      {brands.map((brand: any) => <option key={brand.id} value={brand.id}>{brand.name}{brand.isActive ? "" : " (غیرفعال)"}</option>)}
    </select>
              {categories.find((c: any) => c.id === editForm.categoryId)?.attributes?.filter((a: any) => a.isActive !== false).map((attr: any) => (
                <div key={attr.id} className="space-y-1">
                  <label className="text-sm font-medium">{attr.name}{attr.isRequired ? " *" : ""}</label>
                  {attr.type === "SELECT" ? (
                    <select
                      value={editAttributeValues[attr.id] || ""}
                      onChange={e => setEditAttributeValues({ ...editAttributeValues, [attr.id]: e.target.value })}
                      className="w-full rounded-xl border bg-white p-3"
                    >
                      <option value="">انتخاب کنید</option>
                      {(Array.isArray(attr.options) ? attr.options : []).map((option: string) => (
                        <option key={option} value={option}>{option}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={attr.type === "NUMBER" ? "number" : "text"}
                      value={editAttributeValues[attr.id] || ""}
                      onChange={e => setEditAttributeValues({ ...editAttributeValues, [attr.id]: e.target.value })}
                      className="w-full rounded-xl border p-3"
                      placeholder={attr.name}
                    />
                  )}
                </div>
              ))}
    <input type="number" min="0" value={editForm.price} onChange={e => setEditForm({ ...editForm, price: e.target.value })} placeholder="قیمت" className="w-full rounded-xl border p-3" />
    <input type="number" min="0" value={editForm.compareAtPrice} onChange={e => setEditForm({ ...editForm, compareAtPrice: e.target.value })} placeholder="قیمت قبلی" className="w-full rounded-xl border p-3" />
    <input type="number" min="0" value={editForm.stock} onChange={e => setEditForm({ ...editForm, stock: e.target.value })} placeholder="موجودی" className="w-full rounded-xl border p-3" />
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={!!busy} onClick={() => saveProductEdit(product.id)} className={button + " bg-emerald-700 text-white"}>ذخیره تغییرات</button>
      <button type="button" disabled={!!busy} onClick={() => setEditingProduct("")} className={button + " bg-gray-500 text-white"}>انصراف</button>
    </div>
  </section>
) : (
  <button type="button" disabled={!!busy || optionsLoading} onClick={() => startEdit(product)} className={button + " mb-3 bg-blue-700 text-white disabled:cursor-not-allowed disabled:opacity-50"}>ویرایش محصول</button>
)}
{product.status === "PENDING_REVIEW" && (
                  <>
                    <button
                      disabled={!!busy}
                      onClick={() => changeStatus(product, "APPROVE")}
                      className={button + " bg-emerald-700 text-white"}
                    >
                      تأیید و انتشار
                    </button>

                    <button
                      disabled={!!busy}
                      onClick={() => changeStatus(product, "REQUEST_CHANGES")}
                      className={button + " bg-amber-500 text-white"}
                    >
                      درخواست اصلاح
                    </button>

                    <button
                      disabled={!!busy}
                      onClick={() => changeStatus(product, "REJECT")}
                      className={button + " bg-red-600 text-white"}
                    >
                      رد محصول
                    </button>
                  </>
                )}

                {product.status === "APPROVED" && (
                  <button
                    disabled={!!busy}
                    onClick={() => changeStatus(product, "ARCHIVE")}
                    className={button + " bg-gray-800 text-white"}
                  >
                    بایگانی محصول
                  </button>
                )}

                {["ARCHIVED", "REJECTED"].includes(product.status) && (
                  <button
                    disabled={!!busy}
                    onClick={() => changeStatus(product, "RESTORE")}
                    className={button + " bg-blue-700 text-white"}
                  >
                    بازگردانی به پیش‌نویس
                  </button>
                )}
              </div>
            </article>
          ))}

          {filtered.length === 0 && (
            <div className={card + " text-center text-gray-500"}>
              محصولی با این مشخصات پیدا نشد.
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
