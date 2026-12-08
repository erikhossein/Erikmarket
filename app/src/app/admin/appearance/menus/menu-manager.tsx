"use client";

import { useEffect, useState } from "react";

type Item = {
  id: string;
  label: string;
  url: string;
  parentId: string | null;
  sortOrder: number;
  target: string;
};

type Menu = {
  id: string;
  name: string;
  location: string;
  items: Item[];
};

export default function MenuManager() {
  const [menus, setMenus] = useState<Menu[]>([]);
  const [menuId, setMenuId] = useState("");
  const [name, setName] = useState("");
  const [location, setLocation] = useState("HEADER");
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [parentId, setParentId] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    try {
      const r = await fetch("/api/admin/menus");
      const d = await r.json();
      if (d.success) {
        setMenus(d.menus);
        if (!menuId && d.menus.length) setMenuId(d.menus[0].id);
      }
    } catch {
      setMessage("دریافت منوها ناموفق بود");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const selected = menus.find((m) => m.id === menuId);

  async function send(method: string, body: any, path = "") {
    const r = await fetch("/api/admin/menus" + path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: method === "DELETE" ? undefined : JSON.stringify(body),
    });
    const d = await r.json();
    setMessage(d.success ? "عملیات با موفقیت انجام شد" : d.message || "عملیات ناموفق بود");
    if (d.success) await load();
  }

  async function createMenu() {
    if (!name.trim()) return setMessage("نام منو را وارد کن");
    await send("POST", { name, location });
    setName("");
  }

  async function addItem() {
    if (!selected || !label.trim() || !url.trim()) {
      return setMessage("منو، عنوان و آدرس الزامی است");
    }
    await send("PATCH", {
      menuId,
      action: "ADD_ITEM",
      label,
      url,
      parentId: parentId || null,
      sortOrder: selected.items.length,
    });
    setLabel("");
    setUrl("");
    setParentId("");
  }

  async function removeItem(itemId: string) {
    if (!window.confirm("این لینک حذف شود؟")) return;
    await send("PATCH", { menuId, action: "DELETE_ITEM", itemId });
  }

  async function moveItem(item: Item, direction: number) {
    if (!selected) return;
    const items = [...selected.items].sort((a, b) => a.sortOrder - b.sortOrder);
    const index = items.findIndex((x) => x.id === item.id);
    const next = index + direction;
    if (next < 0 || next >= items.length) return;
    const a = items[index];
    const b = items[next];
    await send("PATCH", {
      menuId,
      action: "UPDATE_ITEM",
      itemId: a.id,
      sortOrder: b.sortOrder,
    });
    await send("PATCH", {
      menuId,
      action: "UPDATE_ITEM",
      itemId: b.id,
      sortOrder: a.sortOrder,
    });
  }

  if (loading) return <div className="p-6">در حال بارگذاری...</div>;

  return (
    <div dir="rtl" className="space-y-6">
      <div>
        <h1 className="break-words text-xl font-bold sm:text-2xl">مدیریت منوهای سایت</h1>
        <p className="mt-2 text-sm text-gray-500">
          منوهای سربرگ و فوتر و لینک‌های چندسطحی را مدیریت کن.
        </p>
      </div>

      <section className="min-w-0 space-y-3 rounded-2xl border bg-white p-4 sm:p-5">
        <h2 className="font-bold">ساخت منوی جدید</h2>
        <input
          className="w-full rounded-xl border p-3"
          placeholder="نام منو، مثلاً منوی اصلی"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <select
          className="w-full rounded-xl border p-3"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
        >
          <option value="HEADER">سربرگ سایت</option>
          <option value="FOOTER">فوتر سایت</option>
          <option value="MOBILE">منوی موبایل</option>
        </select>
        <button onClick={createMenu} className="rounded-xl bg-gray-900 px-5 py-3 text-white">
          ایجاد منو
        </button>
      </section>

      <section className="min-w-0 space-y-4 rounded-2xl border bg-white p-4 sm:p-5">
        <h2 className="font-bold">انتخاب منو</h2>
        <select
          className="w-full rounded-xl border p-3"
          value={menuId}
          onChange={(e) => setMenuId(e.target.value)}
        >
          {menus.map((m) => (
            <option key={m.id} value={m.id}>{m.name} — {m.location}</option>
          ))}
        </select>

        {selected && (
          <>
            <div className="space-y-3 rounded-xl bg-slate-50 p-4">
              <h3 className="font-bold">افزودن لینک</h3>
              <input
                className="w-full rounded-xl border p-3"
                placeholder="عنوان لینک"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
              <input
                className="w-full rounded-xl border p-3"
                placeholder="آدرس لینک، مثل /about-us"
                dir="ltr"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
              <select
                className="w-full rounded-xl border p-3"
                value={parentId}
                onChange={(e) => setParentId(e.target.value)}
              >
                <option value="">لینک اصلی</option>
                {selected.items.map((item) => (
                  <option key={item.id} value={item.id}>
                    زیرمجموعه {item.label}
                  </option>
                ))}
              </select>
              <button onClick={addItem} className="rounded-xl bg-emerald-700 px-5 py-3 text-white">
                افزودن لینک
              </button>
            </div>

            <div className="space-y-2">
              <h3 className="font-bold">لینک‌های منو</h3>
              {[...selected.items]
                .sort((a, b) => a.sortOrder - b.sortOrder)
                .map((item) => (
                  <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3">
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-medium">
                        {item.parentId ? "↳ " : ""}{item.label}
                      </p>
                      <p className="break-all text-xs text-gray-500" dir="ltr">{item.url}</p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <button onClick={() => moveItem(item, -1)} className="rounded-lg border px-3 py-2">↑</button>
                      <button onClick={() => moveItem(item, 1)} className="rounded-lg border px-3 py-2">↓</button>
                      <button onClick={() => removeItem(item.id)} className="rounded-lg border border-red-300 px-3 py-2 text-red-600">حذف</button>
                    </div>
                  </div>
                ))}
              {selected.items.length === 0 && (
                <p className="text-sm text-gray-500">هنوز لینکی اضافه نشده است.</p>
              )}
            </div>

            <button
              onClick={() => {
                if (window.confirm("کل این منو حذف شود؟")) {
                  send("DELETE", {}, "?id=" + selected.id);
                }
              }}
              className="rounded-xl border border-red-300 px-4 py-2 text-red-600"
            >
              حذف کل منو
            </button>
          </>
        )}
      </section>
      {message && <p className="text-sm">{message}</p>}
    </div>
  );
}
