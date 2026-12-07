"use client";

import { useEffect, useState } from "react";

type Block = {
  id: string;
  type: string;
  title: string;
  content: string;
  imageUrl: string;
  linkUrl: string;
};

type Page = {
  id: string;
  title: string;
  slug: string;
  content: any;
  seoTitle?: string | null;
  seoDescription?: string | null;
  status: string;
};

const empty = {
  id: "",
  title: "",
  slug: "",
  seoTitle: "",
  seoDescription: "",
};

const types = [
  ["heading", "عنوان"],
  ["text", "متن"],
  ["image", "تصویر"],
  ["slider", "اسلایدر تصاویر"],
  ["banner", "بنر تبلیغاتی"],
  ["button", "دکمه"],
  ["products", "بخش محصولات"],
  ["columns", "دو ستون"],
];

function newBlock(type: string): Block {
  return {
    id: `${Date.now()}-${Math.random()}`,
    type,
    title: type === "heading" ? "عنوان جدید" : "",
    content: "",
    imageUrl: "",
    linkUrl: "",
  };
}

export default function PageManager() {
  const [pages, setPages] = useState<Page[]>([]);
  const [form, setForm] = useState(empty);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(false);

  async function load() {
    try {
      const response = await fetch("/api/admin/pages");
      const result = await response.json();
      if (result.success) setPages(result.pages);
      else setMessage("دریافت صفحات انجام نشد");
    } catch {
      setMessage("ارتباط با سرور برقرار نشد");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  function edit(page: Page) {
    setForm({
      id: page.id,
      title: page.title,
      slug: page.slug,
      seoTitle: page.seoTitle || "",
      seoDescription: page.seoDescription || "",
    });

    const saved = page.content?.blocks;
    if (Array.isArray(saved)) {
      setBlocks(saved);
    } else {
      setBlocks(
        page.content?.body
          ? [{ ...newBlock("text"), content: page.content.body }]
          : []
      );
    }
    setPreview(false);
    setMessage("");
  }

  function addBlock(type: string) {
    setBlocks(old => [...old, newBlock(type)]);
  }

  function updateBlock(id: string, changes: Partial<Block>) {
    setBlocks(old =>
      old.map(block => block.id === id ? { ...block, ...changes } : block)
    );
  }

  function moveBlock(index: number, direction: number) {
    const next = [...blocks];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setBlocks(next);
  }

  async function save(action = "SAVE") {
    if (!form.title.trim() || !form.slug.trim()) {
      setMessage("عنوان و آدرس صفحه الزامی است");
      return;
    }

    setSaving(true);
    setMessage("");

    try {
      const response = await fetch("/api/admin/pages", {
        method: form.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(form.id ? { id: form.id, action } : {}),
          title: form.title,
          slug: form.slug,
          content: { blocks },
          seoTitle: form.seoTitle,
          seoDescription: form.seoDescription,
        }),
      });

      const result = await response.json();
      if (!result.success) {
        setMessage(result.message || "ذخیره انجام نشد");
        return;
      }

      setMessage(action === "PUBLISH" ? "صفحه منتشر شد" : "صفحه ذخیره شد");
      if (!form.id) setForm(empty);
      await load();
    } catch {
      setMessage("خطا در ارتباط با سرور");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    if (!window.confirm("این صفحه حذف شود؟")) return;
    const response = await fetch("/api/admin/pages", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    const result = await response.json();
    setMessage(result.success ? "صفحه حذف شد" : "حذف صفحه انجام نشد");
    if (result.success) {
      if (form.id === id) reset();
      await load();
    }
  }

  function reset() {
    setForm(empty);
    setBlocks([]);
    setPreview(false);
    setMessage("");
  }

  function renderBlock(block: Block) {
    switch (block.type) {
      case "heading":
        return <h2 className="text-2xl font-black">{block.title || "عنوان"}</h2>;
      case "text":
        return <p className="whitespace-pre-wrap leading-8">{block.content}</p>;
      case "image":
      case "banner":
        return block.imageUrl ? (
          <img src={block.imageUrl} alt={block.title}
            className="w-full rounded-xl object-cover" />
        ) : <div className="rounded-xl bg-gray-100 p-8 text-center">تصویر انتخاب نشده</div>;
      case "button":
        return <span className="inline-block rounded-xl bg-gray-900 px-6 py-3 text-white">
          {block.title || "مشاهده"}
        </span>;
      case "slider":
      return <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto rounded-xl">{block.content.split("\n").filter(Boolean).map((src, i) => <img key={i} src={src.trim()} alt={block.title || `اسلاید ${i + 1}`} className="h-56 w-4/5 shrink-0 snap-center rounded-xl object-cover" />)}</div>;
    case "products":
        return <div className="rounded-xl border p-6 text-center">
          بخش نمایش محصولات فروشگاه
        </div>;
      case "columns":
        return <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg bg-gray-100 p-5">{block.content || "ستون اول"}</div>
          <div className="rounded-lg bg-gray-100 p-5">{block.title || "ستون دوم"}</div>
        </div>;
      default:
        return null;
    }
  }

  if (loading) return <div className="p-6">صفحات در حال بارگذاری...</div>;

  return (
    <div dir="rtl" className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">صفحه‌ساز Erikmarket</h1>
        <p className="mt-2 text-sm text-gray-500">
          صفحات را با بلوک‌های آماده طراحی و مدیریت کن.
        </p>
      </div>

      <section className="space-y-4 rounded-2xl border bg-white p-5">
        <h2 className="font-bold">{form.id ? "ویرایش صفحه" : "ساخت صفحه جدید"}</h2>

        <input className="w-full rounded-xl border p-3"
          placeholder="عنوان صفحه" value={form.title}
          onChange={e => setForm({ ...form, title: e.target.value })} />

        <input className="w-full rounded-xl border p-3"
          placeholder="آدرس انگلیسی صفحه مثل about-us"
          value={form.slug} dir="ltr"
          onChange={e => setForm({ ...form, slug: e.target.value })} />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-bold">بلوک‌های صفحه</h3>
          <button onClick={() => setPreview(!preview)}
            className="rounded-lg border px-4 py-2 text-sm">
            {preview ? "بازگشت به ویرایش" : "پیش‌نمایش"}
          </button>
        </div>

        {!preview && (
          <div className="flex flex-wrap gap-2">
            {types.map(([type, label]) => (
              <button key={type} onClick={() => addBlock(type)}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm hover:bg-gray-100">
                + {label}
              </button>
            ))}
          </div>
        )}

        <div className="space-y-4 rounded-xl bg-gray-50 p-3">
          {blocks.map((block, index) => (
            <div key={block.id} className="space-y-3 rounded-xl border bg-white p-4">
              {!preview && (
                <>
                  <div className="flex items-center justify-between">
                    <strong>{types.find(x => x[0] === block.type)?.[1]}</strong>
                    <div className="flex gap-2">
                      <button onClick={() => moveBlock(index, -1)} className="border rounded px-2">↑</button>
                      <button onClick={() => moveBlock(index, 1)} className="border rounded px-2">↓</button>
                      <button onClick={() => setBlocks(old => old.filter(x => x.id !== block.id))}
                        className="rounded border border-red-300 px-2 text-red-600">حذف</button>
                    </div>
                  </div>

                  {["heading", "button", "columns", "banner"].includes(block.type) && (
                    <input className="w-full rounded-lg border p-3"
                      placeholder={block.type === "columns" ? "متن ستون دوم" : "عنوان"}
                      value={block.title}
                      onChange={e => updateBlock(block.id, { title: e.target.value })} />
                  )}

                  {["text", "columns"].includes(block.type) && (
                    <textarea className="min-h-24 w-full rounded-lg border p-3"
                      placeholder="متن محتوا"
                      value={block.content}
                      onChange={e => updateBlock(block.id, { content: e.target.value })} />
                  )}

                  {["image", "banner"].includes(block.type) && (
                    <input className="w-full rounded-lg border p-3"
                      placeholder="آدرس تصویر"
                      value={block.imageUrl}
                      onChange={e => updateBlock(block.id, { imageUrl: e.target.value })} />
                  )}

                  {["image", "banner", "button"].includes(block.type) && (
                    <input className="w-full rounded-lg border p-3"
                      placeholder="لینک مقصد (اختیاری)"
                      value={block.linkUrl}
                      onChange={e => updateBlock(block.id, { linkUrl: e.target.value })} />
                  )}
                </>
              )}
              {renderBlock(block)}
            </div>
          ))}
          {blocks.length === 0 && (
            <p className="p-5 text-center text-sm text-gray-500">
              هنوز بلوکی اضافه نشده است.
            </p>
          )}
        </div>

        {!preview && (
          <>
            <h3 className="pt-3 font-bold">تنظیمات سئو</h3>
            <input className="w-full rounded-xl border p-3"
              placeholder="عنوان سئو"
              value={form.seoTitle}
              onChange={e => setForm({ ...form, seoTitle: e.target.value })} />
            <textarea className="min-h-20 w-full rounded-xl border p-3"
              placeholder="توضیحات سئو"
              value={form.seoDescription}
              onChange={e => setForm({ ...form, seoDescription: e.target.value })} />

            <div className="flex flex-wrap gap-2">
              <button disabled={saving} onClick={() => save("SAVE")}
                className="rounded-xl bg-gray-900 px-5 py-3 text-white">
                {saving ? "در حال ذخیره..." : "ذخیره پیش‌نویس"}
              </button>
              {form.id && (
                <button disabled={saving} onClick={() => save("PUBLISH")}
                  className="rounded-xl bg-green-700 px-5 py-3 text-white">
                  انتشار صفحه
                </button>
              )}
              <button onClick={reset} className="rounded-xl border px-5 py-3">
                صفحه جدید
              </button>
            </div>
          </>
        )}
        {message && <p className="text-sm">{message}</p>}
      </section>

      <section className="rounded-2xl border bg-white p-5">
        <h2 className="mb-4 font-bold">صفحات ساخته‌شده ({pages.length})</h2>
        <div className="space-y-3">
          {pages.map(page => (
            <div key={page.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
              <div>
                <p className="font-medium">{page.title}</p>
                <p dir="ltr" className="text-sm text-gray-500">/{page.slug}</p>
                <p className="mt-1 text-xs text-gray-500">
                  {page.status === "PUBLISHED" ? "منتشر شده" : "پیش‌نویس"}
                </p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => edit(page)} className="rounded-lg border px-3 py-2 text-sm">ویرایش</button>
                <button onClick={() => remove(page.id)}
                  className="rounded-lg border border-red-300 px-3 py-2 text-sm text-red-600">حذف</button>
              </div>
            </div>
          ))}
          {pages.length === 0 && <p className="text-sm text-gray-500">هنوز صفحه‌ای ساخته نشده است.</p>}
        </div>
      </section>
    </div>
  );
}
