"use client";

import { useEffect, useState } from "react";
type Item = { id:string; label:string; url:string; target:string; sortOrder:number; parentId?:string|null };
type Menu = { id:string; name:string; location:string; items:Item[] };

export default function MenuManager() {
  const [menus,setMenus]=useState<Menu[]>([]);
  const [selected,setSelected]=useState("");
  const [name,setName]=useState("");
  const [location,setLocation]=useState("HEADER");
  const [label,setLabel]=useState("");
  const [url,setUrl]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  async function load(){const r=await fetch("/api/admin/menus");const d=await r.json();if(!r.ok||!d.success)throw new Error(d.message||"دریافت منوها ناموفق بود");setMenus(d.menus||[]);if(!selected&&d.menus?.[0])setSelected(d.menus[0].id);}
  useEffect(()=>{load().catch(e=>setMessage(e.message));},[]);
  const current=menus.find(m=>m.id===selected);
  async function send(method:"POST"|"PATCH"|"DELETE",body:Record<string,unknown>,urlPath="/api/admin/menus"){
    setBusy(true);setMessage("");
    try{const r=await fetch(urlPath,{method,headers:{"Content-Type":"application/json"},body:method==="DELETE"?undefined:JSON.stringify(body)});const d=await r.json();if(!r.ok||!d.success)throw new Error(d.message||"عملیات انجام نشد");await load();setMessage("تغییرات ذخیره شد.");}
    catch(e){setMessage(e instanceof Error?e.message:"خطا");}finally{setBusy(false);}
  }
  async function addMenu(){if(!name.trim()||!location.trim())return;await send("POST",{name,location});setName("");}
  async function addItem(){if(!current||!label.trim()||!url.trim())return;await send("PATCH",{action:"ADD_ITEM",menuId:current.id,label,url,sortOrder:current.items.length});setLabel("");setUrl("");}
  async function removeItem(itemId:string){if(!window.confirm("این پیوند حذف شود؟"))return;await send("PATCH",{action:"DELETE_ITEM",menuId:current?.id,itemId});}
  return <div dir="rtl" className="space-y-6">
    <header><p className="text-sm font-bold text-emerald-700">طراحی سایت</p><h1 className="mt-1 text-2xl font-black">مدیریت منوها</h1><p className="mt-2 text-sm text-slate-500">منوهای سربرگ و سایر جایگاه‌ها را بدون کدنویسی بسازید و پیوندهایشان را مدیریت کنید.</p></header>
    <section className="grid gap-5 lg:grid-cols-2">
      <div className="rounded-2xl border bg-white p-5"><h2 className="mb-4 font-bold">ساخت منوی جدید</h2><div className="space-y-3"><label className="block text-sm">نام منو<input value={name} onChange={e=>setName(e.target.value)} className="mt-1 w-full rounded-xl border p-3"/></label><label className="block text-sm">جایگاه منو<select value={location} onChange={e=>setLocation(e.target.value)} className="mt-1 w-full rounded-xl border p-3"><option value="HEADER">سربرگ</option><option value="FOOTER">پاورقی</option><option value="MOBILE">موبایل</option></select></label><button disabled={busy} onClick={addMenu} className="rounded-xl bg-slate-900 px-5 py-3 font-bold text-white">ساخت منو</button></div></div>
      <div className="rounded-2xl border bg-white p-5"><h2 className="mb-4 font-bold">انتخاب منو</h2><select value={selected} onChange={e=>setSelected(e.target.value)} className="w-full rounded-xl border p-3"><option value="">انتخاب کنید</option>{menus.map(m=><option key={m.id} value={m.id}>{m.name} ({m.location})</option>)}</select><p className="mt-3 text-xs text-slate-500">جایگاه هر منو باید یکتا باشد.</p></div>
    </section>
    {current&&<section className="rounded-2xl border bg-white p-5"><h2 className="font-black">پیوندهای منوی {current.name}</h2><div className="mt-4 grid gap-3 md:grid-cols-[1fr_1fr_auto]"><input value={label} onChange={e=>setLabel(e.target.value)} placeholder="عنوان پیوند" className="rounded-xl border p-3"/><input value={url} onChange={e=>setUrl(e.target.value)} placeholder="/products یا https://..." dir="ltr" className="rounded-xl border p-3"/><button disabled={busy} onClick={addItem} className="rounded-xl bg-emerald-700 px-5 py-3 font-bold text-white">افزودن پیوند</button></div><div className="mt-5 space-y-2">{current.items.map(item=><div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border p-3"><div><strong>{item.label}</strong><p dir="ltr" className="mt-1 text-left text-xs text-slate-500">{item.url}</p></div><button disabled={busy} onClick={()=>removeItem(item.id)} className="rounded-lg border border-red-200 px-3 py-2 text-sm text-red-700">حذف</button></div>)}{!current.items.length&&<p className="py-6 text-center text-sm text-slate-500">هنوز پیوندی برای این منو ثبت نشده است.</p>}</div></section>}
    {message&&<p role="status" className="text-sm text-slate-600">{message}</p>}
  </div>;
}
