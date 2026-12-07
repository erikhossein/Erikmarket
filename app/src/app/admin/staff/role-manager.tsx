"use client";

import { useEffect, useState } from "react";

type Role = {
  id: string;
  name: string;
  description?: string | null;
  permissions: { permission: { key: string } }[];
  users: { user: { id: string; name: string; email: string } }[];
};

type Permission = { id: string; key: string; description?: string };
type Staff = { id: string; name: string; email: string };

export default function RoleManager() {
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [selected, setSelected] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [keys, setKeys] = useState<string[]>([]);
  const [userId, setUserId] = useState("");
  const [roleId, setRoleId] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const response = await fetch("/api/admin/roles", {
      credentials: "include",
      cache: "no-store"
    });
    const data = await response.json();
    if (!response.ok || !data.success) throw new Error("دریافت اطلاعات ناموفق بود");

    setRoles(data.roles);
    setPermissions(data.permissions);
    setStaff(data.staff);
  }

  useEffect(() => {
    load().catch(error => setMessage(error.message));
  }, []);

  const current = roles.find(role => role.id === selected);

  function selectRole(role: Role) {
    setSelected(role.id);
    setName(role.name);
    setDescription(role.description || "");
    setKeys(role.permissions.map(item => item.permission.key));
  }

  async function send(body: object) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/roles", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "عملیات ناموفق بود");
      await load();
      setMessage("عملیات با موفقیت انجام شد");
      return true;
    } catch (error: any) {
      setMessage(error.message || "خطا");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveRole() {
    if (!name.trim()) return setMessage("نام نقش را وارد کن");
    const ok = await send({
      action: selected ? "UPDATE_ROLE" : "CREATE_ROLE",
      roleId: selected,
      name,
      description
    });
    if (ok) {
      setSelected("");
      setName("");
      setDescription("");
      setKeys([]);
    }
  }

  async function savePermissions() {
    if (!selected) return setMessage("ابتدا یک نقش انتخاب کن");
    await send({ action: "SAVE_PERMISSIONS", roleId: selected, permissionKeys: keys });
  }

  async function removeRole() {
    if (!selected || !confirm("این نقش و انتساب‌های آن حذف شود؟")) return;
    const ok = await send({ action: "DELETE_ROLE", roleId: selected });
    if (ok) {
      setSelected("");
      setName("");
      setDescription("");
      setKeys([]);
    }
  }

  async function assign(action: string) {
    if (!userId || !roleId) return setMessage("کارمند و نقش را انتخاب کن");
    const ok = await send({ action, userId, roleId });
    if (ok) await load();
  }

  const card = "rounded-2xl border border-gray-200 bg-white p-4 shadow-sm";
  const button = "rounded-xl px-4 py-2 text-sm font-bold disabled:opacity-50";

  return (
    <main dir="rtl" className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <h1 className="text-2xl font-black">نقش‌ها و سطح دسترسی</h1>

        {message && <div className={card}>{message}</div>}

        <section className={card + " space-y-3"}>
          <h2 className="font-black">ساخت یا ویرایش نقش</h2>
          <select
            value={selected}
            onChange={event => {
              const role = roles.find(item => item.id === event.target.value);
              if (role) selectRole(role);
              else {
                setSelected("");
                setName("");
                setDescription("");
                setKeys([]);
              }
            }}
            className="w-full rounded-xl border p-3"
          >
            <option value="">نقش جدید</option>
            {roles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}
          </select>

          <input value={name} onChange={e => setName(e.target.value)}
            placeholder="نام نقش؛ مثلاً مدیر فروش"
            className="w-full rounded-xl border p-3" />

          <input value={description} onChange={e => setDescription(e.target.value)}
            placeholder="توضیحات نقش"
            className="w-full rounded-xl border p-3" />

          <div className="flex flex-wrap gap-2">
            <button disabled={busy} onClick={saveRole}
              className={button + " bg-emerald-700 text-white"}>
              ذخیره نقش
            </button>
            {selected && <button disabled={busy} onClick={removeRole}
              className={button + " bg-red-600 text-white"}>
              حذف نقش
            </button>}
          </div>
        </section>

        <section className={card + " space-y-3"}>
          <h2 className="font-black">مجوزهای نقش انتخاب‌شده</h2>
          {!selected && <p className="text-sm text-gray-500">ابتدا یک نقش انتخاب یا ایجاد کن.</p>}
          {selected && permissions.map(permission => (
            <label key={permission.id} className="flex items-center gap-3 border-b py-2 text-sm">
              <input type="checkbox"
                checked={keys.includes(permission.key)}
                onChange={event => setKeys(old =>
                  event.target.checked
                    ? [...old, permission.key]
                    : old.filter(key => key !== permission.key)
                )} />
              <span>{permission.description || permission.key}</span>
            </label>
          ))}
          {selected && <button disabled={busy} onClick={savePermissions}
            className={button + " bg-gray-900 text-white"}>
            ذخیره مجوزها
          </button>}
        </section>

        <section className={card + " space-y-3"}>
          <h2 className="font-black">اختصاص نقش به کارمند</h2>
          <select value={userId} onChange={e => setUserId(e.target.value)}
            className="w-full rounded-xl border p-3">
            <option value="">انتخاب کارمند</option>
            {staff.map(person => <option key={person.id} value={person.id}>
              {person.name} - {person.email}
            </option>)}
          </select>

          <select value={roleId} onChange={e => setRoleId(e.target.value)}
            className="w-full rounded-xl border p-3">
            <option value="">انتخاب نقش</option>
            {roles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}
          </select>

          <div className="flex flex-wrap gap-2">
            <button disabled={busy} onClick={() => assign("ASSIGN_ROLE")}
              className={button + " bg-emerald-700 text-white"}>
              اختصاص نقش
            </button>
            <button disabled={busy} onClick={() => assign("REMOVE_ROLE")}
              className={button + " bg-red-600 text-white"}>
              لغو نقش
            </button>
          </div>
        </section>

        <section className={card}>
          <h2 className="mb-3 font-black">نقش‌های موجود</h2>
          {roles.map(role => (
            <div key={role.id} className="border-b py-3">
              <p className="font-bold">{role.name}</p>
              <p className="text-sm text-gray-500">
                {role.permissions.length} مجوز · {role.users.length} کارمند
              </p>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}
