"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Props = { productId: string };

export default function FavoriteButton({ productId }: Props) {
  const router = useRouter();
  const [favorite, setFavorite] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function loadFavorite() {
      try {
        const response = await fetch("/api/favorites", { credentials: "include", cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json();
        const exists = Array.isArray(data.favorites) && data.favorites.some(
          (item: { productId?: string; product?: { id?: string } }) =>
            item.productId === productId || item.product?.id === productId
        );
        if (!cancelled) setFavorite(exists);
      } catch {
        // Keep the control usable even if the initial status cannot be loaded.
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadFavorite();
    return () => { cancelled = true; };
  }, [productId]);

  async function toggleFavorite() {
    if (saving) return;
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/favorites", {
        method: favorite ? "DELETE" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId }),
      });
      if (response.status === 401) {
        router.push("/login");
        return;
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(data.error || "تغییر فهرست علاقه‌مندی‌ها انجام نشد.");
        return;
      }
      setFavorite(!favorite);
      setMessage(favorite ? "از علاقه‌مندی‌ها حذف شد." : "به علاقه‌مندی‌ها اضافه شد.");
    } catch {
      setMessage("ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-3">
      <button type="button" onClick={toggleFavorite} disabled={loading || saving}
        aria-pressed={favorite}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#dedede] px-5 py-3 text-sm font-bold text-[#333] transition hover:border-[#e11d48] hover:text-[#a12d48] disabled:cursor-wait disabled:opacity-60">
        <span aria-hidden="true">{favorite ? "♥" : "♡"}</span>
        {loading ? "در حال بررسی..." : favorite ? "حذف از علاقه‌مندی‌ها" : "افزودن به علاقه‌مندی‌ها"}
      </button>
      {message ? <p role="status" aria-live="polite" className="mt-2 text-xs text-gray-500">{message}</p> : null}
    </div>
  );
}
