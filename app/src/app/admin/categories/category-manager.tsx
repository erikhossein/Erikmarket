"use client";

import { useEffect, useState } from "react";

export default function CategoryManager() {
  const [categories, setCategories] = useState<any[]>([]);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [parentId, setParentId] = useState("");
  const [selected, setSelected] = useState("");
  const [attrName, setAttrName] = useState("");
  const [attrSlug, setAttrSlug] = useState("");
  const [type, setType] = useState("TEXT");
  const [options, setOptions] = useState("");
  const [required, setRequired] = useState(false);
  const [editingAttribute, setEditingAttribute] = useState<any>(null);
  const [editAttr, setEditAttr] = useState<any>({});
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    try {
      const r = await fetch("/api/admin/categories");
      const d = await r.json();
      if (!r.ok) {
        setMessage(d.error || "خطا در دریافت اطلاعات");
        return false;
      }
      setCategories(d.categories || []);
      return true;
    } catch {
      setMessage("ارتباط با سرور برای دریافت دسته‌بندی‌ها برقرار نشد");
      return false;
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function send(method: string, body: any) {
    try {
      const r = await fetch("/api/admin/categories", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const d = await r.json();
      setMessage(d.error || (r.ok ? "عملیات با موفقیت انجام شد" : "خطا"));
      if (r.ok) await load();
      return r.ok;
    } catch {
      setMessage("ارتباط با سرور برقرار نشد؛ عملیات انجام نشد");
      return false;
    }
  }

  async function addCategory(e: any) {
    e.preventDefault();
    const saved = await send("POST", { name, slug, parentId: parentId || null });
    if (saved) { setName(""); setSlug(""); setParentId(""); }
  }

  async function addAttribute(e: any) {
    e.preventDefault();
    const saved = await send("POST", {
      action: "CREATE_ATTRIBUTE",
      categoryId: selected,
      name: attrName,
      slug: attrSlug,
      type,
      isRequired: required,
      options: options ? options.split(",").map(x => x.trim()).filter(Boolean) : undefined
    });
    if (saved) { setAttrName(""); setAttrSlug(""); setOptions(""); }
  }

  async function saveAttribute(e: any) {
    e.preventDefault();
    await send("PATCH", {
      action: "UPDATE_ATTRIBUTE",
      id: editingAttribute,
      name: editAttr.name,
      slug: editAttr.slug,
      type: editAttr.type,
      isRequired: editAttr.isRequired,
      sortOrder: (categories.find((category: any) => category.attributes?.some((attribute: any) => attribute.id === editingAttribute))?.attributes || []).find((attribute: any) => attribute.id === editingAttribute)?.sortOrder ?? 0,
      options: editAttr.type === "SELECT"
        ? editAttr.options.split(",").map((x: string) => x.trim()).filter(Boolean)
        : null
    });
    setEditingAttribute(null);
  }


  async function moveCategory(category: any, direction: number) {
    const group = categories
      .filter((c: any) => (c.parentId || null) === (category.parentId || null))
      .sort((a: any, b: any) => (a.sortOrder || 0) - (b.sortOrder || 0));

    const index = group.findIndex((c: any) => c.id === category.id);
    const next = index + direction;
    if (index < 0 || next < 0 || next >= group.length) return;

    [group[index], group[next]] = [group[next], group[index]];

    try {
      const results = await Promise.all(group.map((c: any, i: number) =>
        fetch("/api/admin/categories", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: c.id, name: c.name, slug: c.slug,
            parentId: c.parentId, image: c.image,
            isActive: c.isActive, sortOrder: i
          })
        })
      ));

      if (results.some(r => !r.ok)) {
        setMessage("ذخیره ترتیب انجام نشد؛ دوباره تلاش کنید");
        await load();
        return;
      }

      setMessage("ترتیب دسته‌ها ذخیره شد");
      await load();
    } catch {
      setMessage("ارتباط با سرور هنگام مرتب‌سازی دسته‌ها قطع شد");
      await load();
    }
  }


  async function moveAttribute(category: any, attribute: any, direction: number) {
    const group = [...(category.attributes || [])]
      .sort((a: any, b: any) => (a.sortOrder || 0) - (b.sortOrder || 0));

    const index = group.findIndex((a: any) => a.id === attribute.id);
    const next = index + direction;
    if (index < 0 || next < 0 || next >= group.length) return;

    [group[index], group[next]] = [group[next], group[index]];

    try {
      const results = await Promise.all(group.map((a: any, i: number) =>
        fetch("/api/admin/categories", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "UPDATE_ATTRIBUTE",
            id: a.id,
            name: a.name,
            slug: a.slug,
            type: a.type,
            isRequired: a.isRequired,
            options: a.options,
            sortOrder: i
          })
        })
      ));

      if (results.some(r => !r.ok)) {
        setMessage("ذخیره ترتیب ویژگی‌ها انجام نشد؛ دوباره تلاش کنید");
        await load();
        return;
      }

      setMessage("ترتیب ویژگی‌ها ذخیره شد");
      await load();
    } catch {
      setMessage("ارتباط با سرور هنگام مرتب‌سازی ویژگی‌ها قطع شد");
      await load();
    }
  }

  const field = "w-full rounded-xl border p-3";
  const btn = "rounded-xl bg-gray-900 px-4 py-3 text-white font-bold";

  return (
    <main dir="rtl" className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <h1 className="text-2xl font-black">مدیریت دسته‌بندی و ویژگی‌ها</h1>
        {message && <p role="status" aria-live="polite" className="rounded-xl bg-blue-50 p-3">{message}</p>}
        {loading && <p role="status" aria-live="polite" className="rounded-xl bg-white p-3 text-sm text-gray-500">در حال دریافت دسته‌بندی‌ها...</p>}

        <form onSubmit={addCategory} className="rounded-2xl bg-white p-5 space-y-3">
          <h2 className="text-lg font-bold">ایجاد دسته یا زیردسته</h2>
          <input aria-label="نام دسته‌بندی" className={field} placeholder="نام دسته‌بندی" value={name}
            onChange={e => setName(e.target.value)} required />
          <input aria-label="نامک انگلیسی دسته‌بندی" className={field} placeholder="نامک انگلیسی، مانند shoes" value={slug}
            onChange={e => setSlug(e.target.value)} required />
          <select aria-label="دسته والد" className={field} value={parentId} onChange={e => setParentId(e.target.value)}>
            <option value="">دسته اصلی</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button type="submit" disabled={loading} className={btn + " min-h-11 disabled:cursor-not-allowed disabled:opacity-50"}>ثبت دسته‌بندی</button>
        </form>

        <form onSubmit={addAttribute} className="rounded-2xl bg-white p-5 space-y-3">
          <h2 className="text-lg font-bold">تعریف ویژگی اختصاصی</h2>
          <select aria-label="دسته‌بندی ویژگی" className={field} value={selected} onChange={e => setSelected(e.target.value)} required>
            <option value="">انتخاب دسته‌بندی</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input aria-label="نام ویژگی" className={field} placeholder="نام ویژگی؛ مثلاً رنگ یا سایز"
            value={attrName} onChange={e => setAttrName(e.target.value)} required />
          <input aria-label="نامک انگلیسی ویژگی" className={field} placeholder="نامک انگلیسی؛ مثلاً color"
            value={attrSlug} onChange={e => setAttrSlug(e.target.value)} required />
          <select aria-label="نوع ویژگی" className={field} value={type} onChange={e => setType(e.target.value)}>
            <option value="TEXT">متن</option>
            <option value="NUMBER">عدد</option>
            <option value="SELECT">انتخاب از گزینه‌ها</option>
            <option value="COLOR">رنگ</option>
            <option value="BOOLEAN">بله / خیر</option>
          </select>
          <input aria-label="گزینه‌های ویژگی" className={field} placeholder="گزینه‌ها با کاما جدا شوند؛ مثل قرمز، آبی، مشکی"
            value={options} onChange={e => setOptions(e.target.value)} />
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={required} onChange={e => setRequired(e.target.checked)} />
            این ویژگی اجباری باشد
          </label>
          <button type="submit" disabled={loading || !selected} className={btn + " min-h-11 disabled:cursor-not-allowed disabled:opacity-50"}>ثبت ویژگی</button>
        </form>

        <section className="space-y-3">
          <h2 className="text-xl font-black">دسته‌بندی‌های موجود</h2>
          {!loading && categories.map(c => (
            <div key={c.id} className="rounded-2xl bg-white p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <strong>{c.name}</strong>
                  <p className="text-sm text-gray-500">/{c.slug} · {c._count?.products || 0} محصول</p>
                </div>
                <div className="flex gap-2">
                  <button type="button" className="rounded-lg border px-3 py-2"
                    title="انتقال به بالا"
                    onClick={() => moveCategory(c, -1)}>↑</button>
                  <button type="button" className="rounded-lg border px-3 py-2"
                    title="انتقال به پایین"
                    onClick={() => moveCategory(c, 1)}>↓</button>
                  <button className="rounded-lg border px-3 py-2"
                    onClick={() => {
                      const n = prompt("نام جدید دسته", c.name);
                      const s = n ? prompt("نامک دسته", c.slug) : null;
                      if (n && s) send("PATCH", {
                        id: c.id, name: n, slug: s, parentId: c.parentId,
                        image: c.image, sortOrder: c.sortOrder, isActive: c.isActive
                      });
                    }}>ویرایش</button>
                  <button className="rounded-lg border border-red-300 px-3 py-2 text-red-600"
                    onClick={() => {
                      if (confirm("دسته حذف شود؟")) send("DELETE", { id: c.id });
                    }}>حذف</button>
                </div>
              </div>
              <p className="text-sm text-gray-500">
                {c.children?.length || 0} زیردسته · {c.attributes?.length || 0} ویژگی
              </p>
              {c.attributes?.map((a: any) => (
        <div key={a.id} className="rounded-lg bg-gray-50 p-3 text-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span>{a.name} · {a.type} {a.isRequired ? " · اجباری " : ""}</span>
            <div className="flex items-center gap-3">
              <button type="button" className="rounded border px-2 py-1"
                title="انتقال به بالا"
                onClick={() => moveAttribute(c, a, -1)}>↑</button>
              <button type="button" className="rounded border px-2 py-1"
                title="انتقال به پایین"
                onClick={() => moveAttribute(c, a, 1)}>↓</button>
              <button type="button"
                    className={a.isActive ? "text-orange-600" : "text-green-600"}
                    onClick={() => send("PATCH", {
                      action: "TOGGLE_ATTRIBUTE",
                      id: a.id,
                      isActive: !a.isActive
                    })}>
                    {a.isActive ? "غیرفعال کردن" : "فعال کردن"}
                  </button>
                  <button className="text-blue-700" onClick={() => {
                setEditingAttribute(a.id);
                setEditAttr({
                  name: a.name, slug: a.slug, type: a.type,
                  isRequired: a.isRequired,
                  options: Array.isArray(a.options) ? a.options.join(", ") : ""
                });
              }}>ویرایش</button>
              <button className="text-red-600" onClick={() => {
                if (confirm("این ویژگی حذف شود؟"))
                  send("DELETE", { id: a.id, type: "ATTRIBUTE" });
              }}>حذف</button>
            </div>
          </div>
          {editingAttribute === a.id && (
            <form onSubmit={saveAttribute} className="space-y-2 rounded-xl border bg-white p-3">
              <input className={field} placeholder="نام ویژگی" value={editAttr.name}
                onChange={e => setEditAttr({ ...editAttr, name: e.target.value })} required />
              <input className={field} placeholder="نامک انگلیسی" value={editAttr.slug}
                onChange={e => setEditAttr({ ...editAttr, slug: e.target.value })} required />
              <select className={field} value={editAttr.type}
                onChange={e => setEditAttr({ ...editAttr, type: e.target.value })}>
                <option value="TEXT">متن</option>
                <option value="NUMBER">عدد</option>
                <option value="SELECT">از گزینه‌ها</option>
                <option value="COLOR">رنگ</option>
                <option value="BOOLEAN">بله / خیر</option>
              </select>
              {editAttr.type === "SELECT" && (
                <input className={field} placeholder="گزینه‌ها با کاما جدا شوند"
                  value={editAttr.options}
                  onChange={e => setEditAttr({ ...editAttr, options: e.target.value })} />
              )}
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={!!editAttr.isRequired}
                  onChange={e => setEditAttr({ ...editAttr, isRequired: e.target.checked })} />
                این ویژگی اجباری باشد
              </label>
              <div className="flex gap-2">
                <button className={btn} type="submit">ذخیره تغییرات</button>
                <button type="button" className="rounded-xl border px-4 py-3"
                  onClick={() => setEditingAttribute(null)}>انصراف</button>
              </div>
            </form>
          )}
        </div>
      ))}
          </div>
    ))}
    {!loading && categories.length === 0 && <p className="text-gray-500">هنوز دسته‌ای ثبت نشده است.</p>}
        </section>
      </div>
    </main>
  );
}
