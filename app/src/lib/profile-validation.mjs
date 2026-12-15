export function validateProfileInput(body) {
  const name = typeof body?.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const phone = typeof body?.phone === "string" ? body.phone.replace(/[\s-]/g, "") : "";

  if (name.length < 2 || name.length > 100) {
    return { ok: false, error: "نام باید بین ۲ تا ۱۰۰ نویسه باشد." };
  }
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return { ok: false, error: "ایمیل معتبر وارد کنید یا آن را خالی بگذارید." };
  }
  if (phone && !/^09\d{9}$/.test(phone)) {
    return { ok: false, error: "شماره موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد." };
  }
  return { ok: true, data: { name, email, phone } };
}
