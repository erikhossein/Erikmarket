"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (!email.trim() && !phone.trim()) {
      setError("برای ثبت‌نام، ایمیل یا شماره موبایل را وارد کن.");
      return;
    }

    if (password.length < 10) {
      setError("رمز عبور باید حداقل ۱۰ کاراکتر باشد.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name, email, phone, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || data.message || "ثبت‌نام انجام نشد.");
        return;
      }

      router.push("/account");
      router.refresh();
    } catch {
      setError("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main dir="rtl" style={styles.page} aria-labelledby="register-heading">
      <section style={styles.card}>
        <Link href="/" style={styles.logo}>Eriksport</Link>
        <h1 id="register-heading" style={styles.heading}>ساخت حساب کاربری</h1>
        <p style={styles.subtitle}>به خانواده اریک‌اسپورت خوش آمدی.</p>

        <form onSubmit={handleSubmit} style={styles.form}>
          <label htmlFor="register-name" style={styles.label}>نام و نام خانوادگی</label>
          <input id="register-name" name="name" autoComplete="name" style={styles.input} value={name} onChange={(e) => setName(e.target.value)} placeholder="نام کامل" required />

          <label htmlFor="register-email" style={styles.label}>ایمیل</label>
          <input id="register-email" name="email" autoComplete="email" style={styles.input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="example@email.com" />

          <label htmlFor="register-phone" style={styles.label}>شماره موبایل</label>
          <input id="register-phone" name="phone" autoComplete="tel" style={styles.input} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="شماره موبایل (در صورت نداشتن ایمیل)" />

          <label htmlFor="register-password" style={styles.label}>رمز عبور</label>
          <input id="register-password" name="password" autoComplete="new-password" style={styles.input} type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="حداقل ۱۰ کاراکتر" minLength={10} required />

          {error && <p role="alert" aria-live="polite" style={styles.error}>{error}</p>}

          <button type="submit" style={styles.button} disabled={loading} aria-busy={loading}>
            {loading ? "در حال ثبت‌نام..." : "ایجاد حساب"}
          </button>
        </form>

        <p style={styles.footer}>
          قبلاً ثبت‌نام کرده‌ای؟ <Link href="/login" style={styles.link}>وارد شو</Link>
        </p>
        <Link href="/" style={styles.home}>بازگشت به فروشگاه</Link>
      </section>
    </main>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: { minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, background: "#f8fafc", fontFamily: "var(--font-vazirmatn), Tahoma, Arial, sans-serif" },
  card: { width: "100%", maxWidth: 430, background: "#fff", padding: "clamp(20px, 6vw, 32px)", borderRadius: 20, boxShadow: "0 12px 45px #172b1712" },
  logo: { display: "block", textAlign: "center", color: "#111827", fontSize: 28, fontWeight: 900, textDecoration: "none" },
  heading: { textAlign: "center", color: "#111827", marginTop: 28 },
  subtitle: { textAlign: "center", color: "#777", lineHeight: 1.9, fontSize: 14 },
  form: { display: "flex", flexDirection: "column", gap: 12, marginTop: 28 },
  label: { fontSize: 14, fontWeight: 700, color: "#333" },
  input: { padding: 14, border: "1px solid #ddd", borderRadius: 10, fontSize: 16, outlineColor: "#e11d48" },
  button: { border: 0, borderRadius: 10, padding: 15, background: "#111827", color: "#fff", fontSize: 16, fontWeight: 700, cursor: "pointer", marginTop: 10 },
  error: { color: "#c62828", fontSize: 13 },
  footer: { textAlign: "center", color: "#666", fontSize: 14, marginTop: 24 },
  link: { color: "#e11d48", fontWeight: 700, textDecoration: "none" },
  home: { display: "block", textAlign: "center", color: "#777", fontSize: 13, marginTop: 18, textDecoration: "none" },
};
