"use client";

import { useEffect, useState, FormEvent } from "react";

type Address = {
  id: string;
  title?: string;
  recipient?: string;
  phone?: string;
  province?: string;
  city?: string;
  postalCode?: string;
  addressLine?: string;
  isDefault?: boolean;
};

const emptyForm = {
  title: "",
  recipient: "",
  phone: "",
  province: "",
  city: "",
  postalCode: "",
  address: "",
  isDefault: false,
};

export default function AddressesPage() {
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadAddresses() {
    try {
      setLoading(true);
      const response = await fetch("/api/address", {
        credentials: "include",
        cache: "no-store",
      });

      const data = await response.json();

      if (response.status === 401) {
        window.location.href = "/login";
        return;
      }

      if (!response.ok) {
        throw new Error(data.error || "دریافت آدرس‌ها ناموفق بود.");
      }

      setAddresses(data.addresses || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در دریافت اطلاعات");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAddresses();
  }, []);

  function updateField(
    field: keyof typeof emptyForm,
    value: string | boolean
  ) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  function startEdit(item: Address) {
    setEditingId(item.id);
    setForm({
      title: item.title || "",
      recipient: item.recipient || "",
      phone: item.phone || "",
      province: item.province || "",
      city: item.city || "",
      postalCode: item.postalCode || "",
      address: item.addressLine || "",
      isDefault: Boolean(item.isDefault),
    });
    setMessage("");
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
  }

  async function submitAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        editingId ? `/api/address/${editingId}` : "/api/address",
        {
          method: editingId ? "PATCH" : "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...form, addressLine: form.address }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "ذخیره آدرس ناموفق بود.");
      }

      setMessage(data.message || "آدرس با موفقیت ذخیره شد.");
      resetForm();
      await loadAddresses();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ذخیره آدرس");
    } finally {
      setSaving(false);
    }
  }

  async function deleteAddress(id: string) {
    if (!window.confirm("از حذف این آدرس مطمئن هستید؟")) return;

    setError("");
    setMessage("");

    try {
      const response = await fetch(`/api/address/${id}`, {
        method: "DELETE",
        credentials: "include",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "حذف آدرس ناموفق بود.");
      }

      setMessage("آدرس حذف شد.");
      await loadAddresses();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در حذف آدرس");
    }
  }

  async function makeDefault(id: string) {
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/api/address/${id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDefault: true }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "تغییر آدرس پیش‌فرض ناموفق بود.");
      }

      setMessage("آدرس پیش‌فرض تغییر کرد.");
      await loadAddresses();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در تغییر آدرس");
    }
  }

  const inputStyle = {
    width: "100%",
    padding: "13px",
    border: "1px solid #d8dedb",
    borderRadius: "10px",
    fontSize: "16px",
    background: "#fff",
    color: "#183b32",
    boxSizing: "border-box" as const,
    outline: "none",
  };

  const buttonStyle = {
    border: "none",
    borderRadius: "9px",
    padding: "11px 17px",
    cursor: "pointer",
    fontWeight: 700,
    fontSize: "13px",
    minHeight: "44px",
    touchAction: "manipulation" as const,
  };

  return (
    <main
      dir="rtl"
      style={{
        minHeight: "100vh",
        background: "#f5f7f5",
        padding: "30px 16px 60px",
        color: "#183b32",
        fontFamily: "Tahoma, Arial, sans-serif",
      }}
    >
      <div style={{ maxWidth: "900px", margin: "0 auto" }}>
        <a
          href="/account"
          style={{
            color: "#397765",
            textDecoration: "none",
            fontSize: "14px",
          }}
        >
          ← بازگشت به حساب کاربری
        </a>

        <header style={{ margin: "25px 0" }}>
          <h1 style={{ fontSize: "clamp(22px, 5vw, 27px)", lineHeight: 1.4, margin: "0 0 10px", overflowWrap: "anywhere" }}>
            دفترچه آدرس‌های من
          </h1>
          <p style={{ color: "#718078", fontSize: "14px", margin: 0 }}>
            آدرس‌های ارسال سفارش‌های Eriksport را مدیریت کنید.
          </p>
        </header>

        {message && (
          <div
            role="status"
            style={{
              background: "#e5f5ec",
              color: "#17633d",
              padding: "13px",
              borderRadius: "10px",
              marginBottom: "15px",
            }}
          >
            {message}
          </div>
        )}

        {error && (
          <div
            role="alert"
            style={{
              background: "#fff0ef",
              color: "#a52b25",
              padding: "13px",
              borderRadius: "10px",
              marginBottom: "15px",
            }}
          >
            {error}
          </div>
        )}

        <section
          style={{
            background: "#fff",
            borderRadius: "16px",
            padding: "clamp(16px, 4vw, 22px)",
            boxShadow: "0 5px 25px #183b320c",
            marginBottom: "25px",
          }}
        >
          <h2 style={{ fontSize: "19px", marginTop: 0 }}>
            {editingId ? "ویرایش آدرس" : "افزودن آدرس جدید"}
          </h2>

          <form onSubmit={submitAddress}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))",
                gap: "14px",
              }}
            >
              {([
                ["title", "عنوان آدرس", "مثلاً خانه یا محل کار"],
                ["recipient", "نام تحویل‌گیرنده", "نام و نام خانوادگی"],
                ["phone", "شماره تماس", "شماره موبایل"],
                ["province", "استان", "نام استان"],
                ["city", "شهر", "نام شهر"],
                ["postalCode", "کد پستی", "کد پستی ۱۰ رقمی"],
              ] as const).map(([field, label, placeholder]) => (
                <label key={field} style={{ fontSize: "13px", fontWeight: 700 }}>
                  {label}
                  <input
                    required
                    value={form[field]}
                    onChange={(e) => updateField(field, e.target.value)}
                    placeholder={placeholder}
                    style={{ ...inputStyle, marginTop: "8px" }}
                  />
                </label>
              ))}
            </div>

            <label
              style={{
                display: "block",
                marginTop: "15px",
                fontSize: "13px",
                fontWeight: 700,
              }}
            >
              نشانی دقیق
              <textarea
                required
                rows={3}
                value={form.address}
                onChange={(e) => updateField("address", e.target.value)}
                placeholder="خیابان، کوچه، پلاک، واحد و..."
                style={{
                  ...inputStyle,
                  marginTop: "8px",
                  resize: "vertical",
                }}
              />
            </label>

            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "9px",
                marginTop: "17px",
                fontSize: "14px",
              }}
            >
              <input
                type="checkbox"
                checked={form.isDefault}
                onChange={(e) => updateField("isDefault", e.target.checked)}
              />
              انتخاب به عنوان آدرس پیش‌فرض
            </label>

            <div
              style={{
                display: "flex",
                gap: "10px",
                flexWrap: "wrap",
                marginTop: "20px",
              }}
            >
              <button
                type="submit"
                disabled={saving}
                style={{
                  ...buttonStyle,
                  background: "#174c3d",
                  color: "#fff",
                  opacity: saving ? 0.6 : 1,
                }}
              >
                {saving
                  ? "در حال ذخیره..."
                  : editingId
                    ? "ذخیره تغییرات"
                    : "ثبت آدرس"}
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  style={{
                    ...buttonStyle,
                    background: "#edf0ee",
                    color: "#29483d",
                  }}
                >
                  انصراف
                </button>
              )}
            </div>
          </form>
        </section>

        <section>
          <h2 style={{ fontSize: "19px", marginBottom: "15px" }}>
            آدرس‌های ذخیره‌شده
          </h2>

          {loading ? (
            <p>در حال دریافت آدرس‌ها...</p>
          ) : addresses.length === 0 ? (
            <div
              style={{
                background: "#fff",
                borderRadius: "14px",
                padding: "30px",
                textAlign: "center",
                color: "#78847e",
              }}
            >
              هنوز آدرسی ثبت نکرده‌اید.
            </div>
          ) : (
            <div style={{ display: "grid", gap: "14px" }}>
              {addresses.map((item) => (
                <article
                  key={item.id}
                  style={{
                    background: "#fff",
                    border: item.isDefault
                      ? "1px solid #36866b"
                      : "1px solid #e8ece9",
                    borderRadius: "14px",
                    padding: "clamp(14px, 3vw, 19px)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: "10px",
                      flexWrap: "wrap",
                    }}
                  >
                    <strong>{item.title || "آدرس ارسال"}</strong>
                    {item.isDefault && (
                      <span
                        style={{
                          color: "#17633d",
                          background: "#e5f5ec",
                          padding: "5px 10px",
                          borderRadius: "20px",
                          fontSize: "12px",
                        }}
                      >
                        آدرس پیش‌فرض
                      </span>
                    )}
                  </div>

                  <p style={{ lineHeight: 2, fontSize: "14px", overflowWrap: "anywhere" }}>
                    {item.recipient} {item.phone && ` | ${item.phone}`}
                    <br />
                    {item.province}، {item.city}
                    <br />
                    {item.addressLine}
                    <br />
                    کد پستی: {item.postalCode}
                  </p>

                  <div style={{ display: "flex", gap: "9px", flexWrap: "wrap" }}>
                    <button
                      onClick={() => startEdit(item)}
                      style={{
                        ...buttonStyle,
                        background: "#edf2ef",
                        color: "#245443",
                      }}
                    >
                      ویرایش
                    </button>

                    {!item.isDefault && (
                      <button
                        onClick={() => makeDefault(item.id)}
                        style={{
                          ...buttonStyle,
                          background: "#e7f3ed",
                          color: "#17633d",
                        }}
                      >
                        انتخاب به‌عنوان پیش‌فرض
                      </button>
                    )}

                    <button
                      onClick={() => deleteAddress(item.id)}
                      style={{
                        ...buttonStyle,
                        background: "#fff0ef",
                        color: "#a52b25",
                      }}
                    >
                      حذف
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
