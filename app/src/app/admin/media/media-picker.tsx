"use client";

import { useState } from "react";

type MediaItem = { name: string; url: string; size: number };

export default function MediaPicker({
  onSelect,
  multiple = false,
  buttonLabel = "انتخاب از کتابخانه رسانه",
}: {
  onSelect: (urls: string[]) => void;
  multiple?: boolean;
  buttonLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<MediaItem[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function show() {
    setSelected([]);
    setOpen(true);
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/media", { credentials: "include" });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "دریافت تصاویر ناموفق بود");
      setFiles(data.files || []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "خطا در دریافت تصاویر");
    } finally {
      setLoading(false);
    }
  }

  function choose(url: string) {
    if (!multiple) {
      onSelect([url]);
      setOpen(false);
      return;
    }
    setSelected(current => current.includes(url) ? current.filter(item => item !== url) : [...current, url]);
  }

  return (
    <>
      <button type="button" onClick={() => void show()} className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">
        {buttonLabel}
      </button>
      {open && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3" role="dialog" aria-modal="true" aria-label="انتخاب تصویر">
        <section dir="rtl" className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
          <header className="flex items-center justify-between border-b p-4">
            <div><h2 className="font-black">انتخاب از کتابخانه رسانه</h2><p className="mt-1 text-xs text-slate-500">{multiple ? "می‌توانید چند تصویر انتخاب کنید." : "یک تصویر انتخاب کنید."}</p></div>
            <button type="button" onClick={() => setOpen(false)} className="rounded-lg border px-3 py-2 text-sm">بستن</button>
          </header>
          <div className="min-h-40 flex-1 overflow-y-auto p-4">
            {loading ? <p className="py-12 text-center text-sm text-slate-500">در حال بارگذاری...</p>
              : error ? <p role="alert" className="py-8 text-center text-sm text-red-700">{error}</p>
              : files.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
                {files.map(file => {
                  const active = selected.includes(file.url);
                  return <button type="button" key={file.name} onClick={() => choose(file.url)}
                    className={`overflow-hidden rounded-xl border-2 text-right ${active ? "border-rose-500 bg-rose-50" : "border-slate-200"}`}>
                    <img src={file.url} alt={file.name} loading="lazy" className="aspect-square w-full object-contain" />
                    <span className="block truncate p-2 text-[11px]">{active ? "✓ " : ""}{file.name}</span>
                  </button>;
                })}
              </div> : <p className="py-12 text-center text-sm text-slate-500">کتابخانه خالی است؛ ابتدا از صفحه کتابخانه رسانه تصویر بارگذاری کنید.</p>}
          </div>
          {multiple && <footer className="flex items-center justify-between gap-3 border-t p-4">
            <span className="text-xs text-slate-500">{selected.length} تصویر انتخاب شده</span>
            <button type="button" disabled={!selected.length} onClick={() => { onSelect(selected); setOpen(false); setSelected([]); }}
              className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-40">تأیید انتخاب</button>
          </footer>}
        </section>
      </div>}
    </>
  );
}
