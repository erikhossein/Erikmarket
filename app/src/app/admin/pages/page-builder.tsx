"use client";

import { useEffect, useState } from "react";
import MediaPicker from "../media/media-picker";

type BlockType = "heading" | "text" | "image" | "slider" | "banner" | "button" | "products" | "columns";
type Block = { id: string; type: BlockType; title?: string; content?: string; imageUrl?: string; linkUrl?: string };
type Page = { id: string; title: string; slug: string; seoTitle?: string | null; seoDescription?: string | null; status: string; content?: { blocks?: Block[]; body?: string } | null };

const blockLabels: Record<BlockType, string> = {
  heading: "عنوان بخش", text: "متن", image: "تصویر", slider: "اسلایدر تصاویر", banner: "بنر تصویری", button: "دکمه پیونددار", products: "معرفی محصولات", columns: "دو ستون"
};

export default function PageBuilder() {
  const [pages, setPages] = useState<Page[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">("desktop");

  async function load() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/pages");
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "دریافت صفحات ناموفق بود");
      setPages(data.pages || []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "خطا در دریافت صفحات");
    } finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  function reset() {
    setSelectedId(""); setTitle(""); setSlug(""); setSeoTitle(""); setSeoDescription(""); setBlocks([]);
  }
  function selectPage(page: Page) {
    setSelectedId(page.id); setTitle(page.title); setSlug(page.slug);
    setSeoTitle(page.seoTitle || ""); setSeoDescription(page.seoDescription || "");
    setBlocks(Array.isArray(page.content?.blocks) ? page.content.blocks : []);
    setMessage("");
  }
  function addBlock(type: BlockType) {
    setBlocks(current => [...current, { id: crypto.randomUUID(), type, title: "", content: "", imageUrl: "", linkUrl: "" }]);
  }
  function updateBlock(id: string, patch: Partial<Block>) {
    setBlocks(current => current.map(block => block.id === id ? { ...block, ...patch } : block));
  }
  function removeBlock(id: string) { setBlocks(current => current.filter(block => block.id !== id)); }
  function moveBlock(index: number, direction: -1 | 1) {
    setBlocks(current => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current]; [next[index], next[target]] = [next[target], next[index]]; return next;
    });
  }
  async function save(action: "SAVE" | "PUBLISH" | "DRAFT" = "SAVE") {
    if (!title.trim() || !slug.trim()) { setMessage("عنوان و نشانی صفحه الزامی است."); return; }
    setSaving(true); setMessage("");
    try {
      const response = await fetch("/api/admin/pages" + (selectedId ? "" : ""), {
        method: selectedId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(selectedId
          ? { id: selectedId, title, slug, seoTitle, seoDescription, content: { blocks }, action: action === "PUBLISH" ? "PUBLISH" : action === "DRAFT" ? "DRAFT" : undefined }
          : { title, slug, seoTitle, seoDescription, content: { blocks } })
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "ذخیره صفحه انجام نشد");
      setMessage(action === "PUBLISH" ? "صفحه منتشر شد." : "تغییرات ذخیره شد.");
      if (data.page) selectPage(data.page);
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "خطا در ذخیره صفحه"); }
    finally { setSaving(false); }
  }
  async function removePage() {
    if (!selectedId || !window.confirm("این صفحه برای همیشه حذف شود؟")) return;
    setSaving(true);
    try {
      const response = await fetch("/api/admin/pages", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: selectedId }) });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "حذف صفحه ناموفق بود");
      reset(); await load(); setMessage("صفحه حذف شد.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "خطا در حذف صفحه"); }
    finally { setSaving(false); }
  }

  return <div dir="rtl" className="space-y-6">
    <header><p className="text-sm font-bold text-emerald-700">مدیریت محتوا</p><h1 className="mt-1 text-2xl font-black">صفحه‌ساز بلوکی</h1><p className="mt-2 text-sm text-slate-500">صفحات را با بلوک‌های آماده بسازید؛ نیازی به نوشتن کد نیست.</p></header>
    <div className="grid gap-5 xl:grid-cols-[300px_minmax(0,1fr)]">
      <aside className="rounded-2xl border bg-white p-4">
        <button onClick={reset} className="w-full rounded-xl bg-emerald-700 p-3 font-bold text-white">ساخت صفحه جدید</button>
        <h2 className="mb-3 mt-5 font-bold">صفحات موجود</h2>
        {loading ? <p className="text-sm text-slate-500">در حال بارگذاری...</p> : pages.length ? <div className="space-y-2">{pages.map(page => <button key={page.id} onClick={() => selectPage(page)} className={`w-full rounded-xl border p-3 text-right ${selectedId === page.id ? "border-emerald-500 bg-emerald-50" : "border-slate-200"}`}><span className="block font-bold">{page.title}</span><span className="mt-1 block text-xs text-slate-500">/{page.slug} · {page.status === "PUBLISHED" ? "منتشرشده" : "پیش‌نویس"}</span></button>)}</div> : <p className="text-sm text-slate-500">هنوز صفحه‌ای ساخته نشده است.</p>}
      </aside>
      <section className="space-y-5 rounded-2xl border bg-white p-4 md:p-6">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-2 text-sm"><span className="font-bold">عنوان صفحه</span><input value={title} onChange={e=>setTitle(e.target.value)} className="w-full rounded-xl border p-3" placeholder="مثلاً درباره ما"/></label>
          <label className="space-y-2 text-sm"><span className="font-bold">نشانی انگلیسی صفحه</span><input value={slug} onChange={e=>setSlug(e.target.value)} className="w-full rounded-xl border p-3" dir="ltr" placeholder="about-us"/></label>
          <label className="space-y-2 text-sm"><span className="font-bold">عنوان سئو</span><input value={seoTitle} onChange={e=>setSeoTitle(e.target.value)} className="w-full rounded-xl border p-3"/></label>
          <label className="space-y-2 text-sm"><span className="font-bold">توضیحات سئو</span><textarea value={seoDescription} onChange={e=>setSeoDescription(e.target.value)} className="w-full rounded-xl border p-3" rows={2}/></label>
        </div>
        <div className="flex flex-wrap gap-2 border-y py-4">{(Object.keys(blockLabels) as BlockType[]).map(type=><button key={type} onClick={()=>addBlock(type)} className="rounded-lg border px-3 py-2 text-sm hover:border-emerald-500">+ {blockLabels[type]}</button>)}</div>
        <div className="space-y-3">
          <h2 className="font-black">چیدمان صفحه ({blocks.length} بخش)</h2>
          {blocks.map((block,index)=><div key={block.id} className="space-y-3 rounded-xl border bg-slate-50 p-4">
            <div className="flex items-center justify-between gap-2"><strong>{index+1}. {blockLabels[block.type]}</strong><div className="flex gap-2"><button onClick={()=>moveBlock(index,-1)} disabled={index===0} className="rounded border px-2 py-1 disabled:opacity-30">↑</button><button onClick={()=>moveBlock(index,1)} disabled={index===blocks.length-1} className="rounded border px-2 py-1 disabled:opacity-30">↓</button><button onClick={()=>removeBlock(block.id)} className="rounded border border-red-200 px-2 py-1 text-red-700">حذف</button></div></div>
            {(block.type==="heading" || block.type==="button" || block.type==="image" || block.type==="banner" || block.type==="columns") && <label className="block space-y-1 text-sm"><span>عنوان</span><input value={block.title||""} onChange={e=>updateBlock(block.id,{title:e.target.value})} className="w-full rounded-lg border p-2"/></label>}
            {(block.type==="text" || block.type==="columns" || block.type==="slider") && <div className="space-y-2"><label className="block space-y-1 text-sm"><span>{block.type==="slider" ? "نشانی تصاویر اسلایدر (هر نشانی در یک خط)" : "متن"}</span><textarea value={block.content||""} onChange={e=>updateBlock(block.id,{content:e.target.value})} rows={4} className="w-full rounded-lg border p-2"/></label>{block.type==="slider" && <MediaPicker multiple buttonLabel="افزودن تصاویر از کتابخانه" onSelect={urls=>updateBlock(block.id,{content:[block.content, ...urls].filter(Boolean).join("\n")})}/>}</div>}
            {(block.type==="image" || block.type==="banner") && <div className="space-y-2"><label className="block space-y-1 text-sm"><span>نشانی تصویر</span><input value={block.imageUrl||""} onChange={e=>updateBlock(block.id,{imageUrl:e.target.value})} dir="ltr" className="w-full rounded-lg border p-2"/></label><MediaPicker onSelect={urls=>updateBlock(block.id,{imageUrl:urls[0] || ""})}/></div>}
            {block.type==="button" && <label className="block space-y-1 text-sm"><span>نشانی مقصد</span><input value={block.linkUrl||""} onChange={e=>updateBlock(block.id,{linkUrl:e.target.value})} dir="ltr" className="w-full rounded-lg border p-2"/></label>}
            {block.type==="products" && <p className="text-xs text-slate-500">این بلوک پیوند نمایش محصولات فروشگاه را ایجاد می‌کند.</p>}
          </div>)}
          {!blocks.length && <p className="rounded-xl border border-dashed p-8 text-center text-sm text-slate-500">برای شروع، یکی از بلوک‌های بالا را اضافه کنید.</p>}
        </div>
        <div className="space-y-3 rounded-2xl border bg-slate-100 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="font-black">پیش‌نمایش زنده صفحه</h2><p className="text-xs text-slate-500">نمای تقریبی چیدمان قبل از انتشار</p></div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setPreviewMode("desktop")} className={`rounded-lg px-3 py-2 text-xs ${previewMode === "desktop" ? "bg-slate-900 text-white" : "border bg-white"}`}>دسکتاپ</button>
              <button type="button" onClick={() => setPreviewMode("mobile")} className={`rounded-lg px-3 py-2 text-xs ${previewMode === "mobile" ? "bg-slate-900 text-white" : "border bg-white"}`}>موبایل</button>
            </div>
          </div>
          <div className={`mx-auto min-h-48 rounded-xl border bg-white p-5 shadow-sm transition-all ${previewMode === "mobile" ? "max-w-[360px]" : "max-w-full"}`}>
            <h1 className="mb-5 text-2xl font-black">{title || "عنوان صفحه"}</h1>
            {blocks.map((block, index) => {
              if (block.type === "heading") return <h2 key={block.id || index} className="my-4 text-xl font-bold">{block.title || "عنوان بخش"}</h2>;
              if (block.type === "text") return <p key={block.id || index} className="my-3 whitespace-pre-wrap leading-8">{block.content || "متن این بخش در پیش‌نمایش نمایش داده می‌شود."}</p>;
              if (block.type === "image" || block.type === "banner") return block.imageUrl ? <figure key={block.id || index} className="my-4"><img src={block.imageUrl} alt={block.title || title} className="max-h-64 w-full rounded-lg object-cover"/>{block.title ? <figcaption className="mt-2 text-center text-sm">{block.title}</figcaption> : null}</figure> : <div key={block.id || index} className="my-4 rounded-lg border border-dashed p-6 text-center text-sm text-slate-400">تصویر این بخش هنوز انتخاب نشده است</div>;
              if (block.type === "slider") return <div key={block.id || index} className="my-4 flex snap-x snap-mandatory gap-3 overflow-x-auto">{(block.content || "").split("\n").map(url => url.trim()).filter(Boolean).map((url, slideIndex) => <img key={`${block.id || index}-${slideIndex}`} src={url} alt={block.title || `اسلاید ${slideIndex + 1}`} className="h-48 w-4/5 shrink-0 snap-center rounded-lg object-cover"/>)}{!(block.content || "").trim() ? <div className="w-full rounded-lg border border-dashed p-6 text-center text-sm text-slate-400">نشانی تصاویر اسلایدر را وارد کنید</div> : null}</div>;
              if (block.type === "button") return <div key={block.id || index} className="my-4"><span className="inline-block rounded-lg bg-slate-900 px-5 py-3 text-sm font-bold text-white">{block.title || "مشاهده"}</span></div>;
              if (block.type === "products") return <div key={block.id || index} className="my-4 rounded-lg border p-5 text-center font-bold">بخش نمایش محصولات فروشگاه</div>;
              if (block.type === "columns") return <div key={block.id || index} className="my-4 grid grid-cols-2 gap-3"><div className="rounded-lg bg-slate-50 p-4 text-sm">{block.content || "ستون اول"}</div><div className="rounded-lg bg-slate-50 p-4 text-sm">{block.title || "ستون دوم"}</div></div>;
              return null;
            })}
            {!blocks.length ? <p className="py-8 text-center text-sm text-slate-400">با افزودن بلوک، پیش‌نمایش صفحه اینجا نمایش داده می‌شود.</p> : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t pt-4"><button disabled={saving} onClick={()=>save("SAVE")} className="rounded-xl bg-slate-900 px-5 py-3 font-bold text-white disabled:opacity-50">ذخیره پیش‌نویس</button><button disabled={saving || !selectedId} onClick={()=>save("PUBLISH")} className="rounded-xl bg-emerald-700 px-5 py-3 font-bold text-white disabled:opacity-40">انتشار صفحه</button><button disabled={saving || !selectedId} onClick={()=>save("DRAFT")} className="rounded-xl border px-5 py-3 font-bold disabled:opacity-40">بازگردانی به پیش‌نویس</button><button disabled={saving || !selectedId} onClick={removePage} className="rounded-xl border border-red-200 px-5 py-3 font-bold text-red-700 disabled:opacity-40">حذف صفحه</button>{message && <span role="status" className="text-sm text-slate-600">{message}</span>}</div>
        {selectedId && <a className="text-sm font-bold text-emerald-700" href={`/p/${slug}`} target="_blank" rel="noreferrer">مشاهده صفحه در زبانه جدید</a>}
      </section>
    </div>
  </div>;
}
