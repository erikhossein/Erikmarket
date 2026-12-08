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
  const [parentId,setParentId]=useState("");
  const [target,setTarget]=useState("_self");
  const [editingId,setEditingId]=useState("");
  const [editLabel,setEditLabel]=useState("");
  const [editUrl,setEditUrl]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);

  async function load() {
    const response=await fetch("/api/admin/menus");
    const data=await response.json();
    if(!response.ok||!data.success) throw new Error(data.message||"دریافت منوها ناموفق بود");
    setMenus(data.menus||[]);
    if(!selected&&data.menus?.[0]) setSelected(data.menus[0].id);
  }
  useEffect(()=>{load().catch(error=>setMessage(error.message));},[]);
  const current=menus.find(menu=>menu.id===selected);
  const roots=current?.items.filter(item=>!item.parentId)||[];

  async function send(method:"POST"|"PATCH"|"DELETE",body:Record<string,unknown>,urlPath="/api/admin/menus") {
    setBusy(true);setMessage("");
    try {
      const response=await fetch(urlPath,{method,headers:{"Content-Type":"application/json"},body:method==="DELETE"?undefined:JSON.stringify(body)});
      const data=await response.json();
      if(!response.ok||!data.success) throw new Error(data.message||"عملیات انجام نشد");
      await load();setMessage("تغییرات ذخیره شد.");
    } catch(error) {setMessage(error instanceof Error?error.message:"خطا");}
    finally {setBusy(false);}
  }
  async function addMenu() {
    if(!name.trim()) return;
    await send("POST",{name,location});setName("");
  }
  async function addItem() {
    if(!current||!label.trim()||!url.trim()) return;
    await send("PATCH",{action:"ADD_ITEM",menuId:current.id,label,url,parentId:parentId||null,target,sortOrder:current.items.length});
    setLabel("");setUrl("");setParentId("");setTarget("_self");
  }
  async function updateItem(item:Item,patch:Partial<Item>) {
    if(!current) return;
    await send("PATCH",{action:"UPDATE_ITEM",menuId:current.id,itemId:item.id,...patch});
    setEditingId("");
  }
  async function removeItem(item:Item) {
    if(!current||!window.confirm("این پیوند و زیرپیوندهای احتمالی آن حذف شوند؟")) return;
    await send("PATCH",{action:"DELETE_ITEM",menuId:current.id,itemId:item.id});
  }
  async function removeMenu() {
    if(!current||!window.confirm("کل این منو و پیوندهای آن حذف شود؟")) return;
    await send("DELETE",{},`/api/admin/menus?id=${encodeURIComponent(current.id)}`);
    setSelected("");
  }
  function beginEdit(item:Item) {setEditingId(item.id);setEditLabel(item.label);setEditUrl(item.url);}
  function move(item:Item,direction:-1|1) {
    const siblings=(current?.items||[]).filter(candidate=>(candidate.parentId||null)===(item.parentId||null)).sort((a,b)=>a.sortOrder-b.sortOrder);
    const index=siblings.findIndex(candidate=>candidate.id===item.id);
    const other=siblings[index+direction];
    if(!other) return;
    void (async()=>{
      await updateItem(item,{sortOrder:other.sortOrder});
      await updateItem(other,{sortOrder:item.sortOrder});
    })();
  }
  function renderItem(item:Item,depth=0) {
    const children=current?.items.filter(child=>child.parentId===item.id).sort((a,b)=>a.sortOrder-b.sortOrder)||[];
    return <div key={item.id} className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3" style={{marginRight:depth*18}}>
        {editingId===item.id ? <div className="grid min-w-0 flex-1 gap-2 md:grid-cols-2">
          <input value={editLabel} onChange={event=>setEditLabel(event.target.value)} className="min-w-0 rounded-lg border p-2" aria-label="عنوان پیوند"/>
          <input value={editUrl} onChange={event=>setEditUrl(event.target.value)} dir="ltr" className="min-w-0 rounded-lg border p-2" aria-label="نشانی پیوند"/>
        </div> : <div className="min-w-0"><strong>{item.label}</strong><p dir="ltr" className="mt-1 break-all text-left text-xs text-slate-500">{item.url}</p><span className="text-xs text-slate-400">{depth?"زیرمنو":"پیوند اصلی"} · {item.target==="_blank"?"زبانه جدید":"همان زبانه"}</span></div>}
        <div className="flex flex-wrap gap-1">
          {editingId===item.id ? <>
            <button disabled={busy} onClick={()=>updateItem(item,{label:editLabel,url:editUrl})} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white">ذخیره</button>
            <button onClick={()=>setEditingId("")} className="rounded-lg border px-3 py-2 text-xs">انصراف</button>
          </> : <>
            <button disabled={busy} onClick={()=>move(item,-1)} className="rounded-lg border px-2 py-2 text-xs" aria-label="انتقال به بالا">↑</button>
            <button disabled={busy} onClick={()=>move(item,1)} className="rounded-lg border px-2 py-2 text-xs" aria-label="انتقال به پایین">↓</button>
            <button disabled={busy} onClick={()=>beginEdit(item)} className="rounded-lg border px-3 py-2 text-xs">ویرایش</button>
            <button disabled={busy} onClick={()=>removeItem(item)} className="rounded-lg border border-red-200 px-3 py-2 text-xs text-red-700">حذف</button>
          </>}
        </div>
      </div>
      {children.map(child=>renderItem(child,depth+1))}
    </div>;
  }

  return <div dir="rtl" className="space-y-6">
    <header><p className="text-sm font-bold text-emerald-700">طراحی سایت</p><h1 className="mt-1 text-2xl font-black">مدیریت منوها</h1><p className="mt-2 text-sm text-slate-500">ساخت منو، ویرایش پیوندها، ساخت زیرمنو و مرتب‌سازی بدون کدنویسی.</p></header>
    <section className="grid gap-5 lg:grid-cols-2">
      <div className="rounded-2xl border bg-white p-5"><h2 className="mb-4 font-bold">ساخت منوی جدید</h2><div className="space-y-3">
        <label className="block text-sm">نام منو<input value={name} onChange={event=>setName(event.target.value)} className="mt-1 w-full rounded-xl border p-3"/></label>
        <label className="block text-sm">جایگاه منو<select value={location} onChange={event=>setLocation(event.target.value)} className="mt-1 w-full rounded-xl border p-3"><option value="HEADER">سربرگ</option><option value="FOOTER">پاورقی</option><option value="MOBILE">موبایل</option></select></label>
        <button disabled={busy||!name.trim()} onClick={addMenu} className="rounded-xl bg-slate-900 px-5 py-3 font-bold text-white disabled:opacity-40">ساخت منو</button>
      </div></div>
      <div className="rounded-2xl border bg-white p-5"><h2 className="mb-4 font-bold">انتخاب منو</h2><select value={selected} onChange={event=>setSelected(event.target.value)} className="w-full rounded-xl border p-3"><option value="">انتخاب کنید</option>{menus.map(menu=><option key={menu.id} value={menu.id}>{menu.name} ({menu.location})</option>)}</select><p className="mt-3 text-xs text-slate-500">هر جایگاه منو باید مطابق محدودیت دیتابیس یکتا باشد.</p></div>
    </section>
    {current&&<section className="space-y-5 rounded-2xl border bg-white p-5">
      <div className="flex items-center justify-between gap-3"><h2 className="font-black">پیوندهای منوی {current.name}</h2><button disabled={busy} onClick={removeMenu} className="rounded-lg border border-red-200 px-3 py-2 text-xs text-red-700">حذف کل منو</button></div>
      <div className="grid gap-3 md:grid-cols-2">
        <input value={label} onChange={event=>setLabel(event.target.value)} placeholder="عنوان پیوند" className="rounded-xl border p-3"/>
        <input value={url} onChange={event=>setUrl(event.target.value)} placeholder="/products یا https://example.com" dir="ltr" className="rounded-xl border p-3"/>
        <select value={parentId} onChange={event=>setParentId(event.target.value)} className="rounded-xl border p-3"><option value="">پیوند اصلی</option>{roots.map(item=><option key={item.id} value={item.id}>زیرمنوی {item.label}</option>)}</select>
        <select value={target} onChange={event=>setTarget(event.target.value)} className="rounded-xl border p-3"><option value="_self">باز شدن در همین زبانه</option><option value="_blank">باز شدن در زبانه جدید</option></select>
      </div>
      <button disabled={busy||!label.trim()||!url.trim()} onClick={addItem} className="rounded-xl bg-emerald-700 px-5 py-3 font-bold text-white disabled:opacity-40">افزودن پیوند</button>
      <div className="space-y-2">{roots.sort((a,b)=>a.sortOrder-b.sortOrder).map(item=>renderItem(item))}{!current.items.length&&<p className="py-6 text-center text-sm text-slate-500">هنوز پیوندی برای این منو ثبت نشده است.</p>}</div>
    </section>}
    {message&&<p role="status" className="text-sm text-slate-600">{message}</p>}
  </div>;
}
