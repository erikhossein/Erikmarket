"use client";

import { useCallback, useEffect, useState } from "react";

type MediaFile = { name: string; url: string; size: number; updatedAt?: string };

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function MediaLibrary() {
  const [files, setFiles] = useState<MediaFile[]>([]);
  const [selected, setSelected] = useState<File[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/media", { credentials: "include" });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "دریافت رسانه‌ها ناموفق بود");
      setFiles(data.files || []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "خطا در دریافت رسانه‌ها");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function upload() {
    if (!selected.length) return;
    const body = new FormData();
    selected.forEach(file => body.append("files", file));
    setUploading(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/media", { method: "POST", body, credentials: "include" });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "آپلود تصاویر ناموفق بود");
      setSelected([]);
      setMessage(`${data.files?.length || 0} تصویر با موفقیت به کتابخانه اضافه شد.`);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "خطا در آپلود تصاویر");
    } finally {
      setUploading(false);
    }
  }

  async function copyUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("نشانی تصویر کپی شد.");
    } catch {
      setMessage("کپی خودکار ممکن نیست؛ نشانی تصویر را از مسیر زیر بردارید: " + url);
    }
  }

  return (
    <section dir="rtl" className="space-y-6">
      <header>
        <p className="text-sm font-bold text-rose-700">مدیریت فایل‌ها</p>
        <h1 className="mt-1 text-2xl font-black">کتابخانه رسانه</h1>
        <p className="mt-2 text-sm leading-7 text-slate-500">تصاویر مشترک فروشگاه را یک‌بار بارگذاری کنید و نشانی آن‌ها را در بنرها و بلوک‌های صفحه‌ساز استفاده کنید.</p>
      </header>

      <div className="space-y-3 rounded-2xl border bg-white p-4">
        <h2 className="font-bold">بارگذاری تصویر</h2>
        <input type="file" accept="image/jpeg,image/png,image/webp" multiple
          onChange={event => setSelected(Array.from(event.target.files || []).slice(0, 10))}
          className="block w-full rounded-xl border p-3 text-sm" />
        <p className="text-xs text-slate-500">فرمت‌های JPG، PNG و WebP؛ حداکثر ۵ مگابایت برای هر تصویر و ۱۰ تصویر در هر بار.</p>
        {selected.length > 0 && <p className="text-sm">{selected.length} فایل انتخاب شده</p>}
        <button type="button" disabled={!selected.length || uploading} onClick={upload}
          className="rounded-xl bg-slate-900 px-5 py-3 text-sm font-bold text-white disabled:opacity-40">
          {uploading ? "در حال بارگذاری..." : "بارگذاری تصاویر"}
        </button>
      </div>

      {message && <p role="status" className="rounded-xl bg-slate-50 p-3 text-sm">{message}</p>}

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-black">تصاویر موجود ({files.length})</h2>
          <button type="button" onClick={() => void load()} className="rounded-lg border px-3 py-2 text-xs font-bold">به‌روزرسانی</button>
        </div>
        {loading ? <p className="rounded-xl border bg-white p-8 text-center text-sm text-slate-500">در حال دریافت تصاویر...</p>
          : files.length === 0 ? <p className="rounded-xl border border-dashed bg-white p-8 text-center text-sm text-slate-500">هنوز تصویری در کتابخانه بارگذاری نشده است.</p>
          : <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {files.map(file => <article key={file.name} className="min-w-0 overflow-hidden rounded-xl border bg-white">
              <img src={file.url} alt={file.name} loading="lazy" className="aspect-square w-full bg-slate-50 object-contain" />
              <div className="space-y-2 p-3">
                <p className="truncate text-xs font-bold" title={file.name}>{file.name}</p>
                <p className="text-[11px] text-slate-500">{formatSize(file.size)}</p>
                <button type="button" onClick={() => void copyUrl(file.url)}
                  className="w-full rounded-lg border px-2 py-2 text-xs font-bold hover:bg-slate-50">کپی نشانی تصویر</button>
              </div>
            </article>)}
          </div>}
      </div>
    </section>
  );
}
