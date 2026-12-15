"use client";

import Link from "next/link";

import { useEffect, useState } from "react";

type Favorite = {
  id: string;
  productId: string;
  product: {
    id: string;
    name?: string;
    title?: string;
    slug?: string;
    price?: number | string;
    images?: { url: string; altText?: string | null }[];

  };
};

export default function FavoritesPage() {
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState("");

  async function loadFavorites() {
    try {
      const response = await fetch("/api/favorites", {
        credentials: "include",
        cache: "no-store",
      });

      const data = await response.json();

      if (response.status === 401) {
        window.location.href = "/login";
        return;
      }

      if (!response.ok) {
        throw new Error(data.error || "دریافت علاقه‌مندی‌ها ناموفق بود.");
      }

      setFavorites(data.favorites || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "خطا در دریافت اطلاعات"
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFavorites();
  }, []);

  async function removeFavorite(productId: string) {
    setRemoving(productId);
    setError("");

    try {
      const response = await fetch("/api/favorites", {
        method: "DELETE",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "حذف محصول ناموفق بود.");
      }

      setFavorites((current) =>
        current.filter((item) => item.productId !== productId)
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "خطا در حذف محصول"
      );
    } finally {
      setRemoving("");
    }
  }

  const money = (value: unknown) => {
    if (value === undefined || value === null || value === "") {
      return "قیمت ثبت نشده";
    }

    const number = Number(value);

    return Number.isFinite(number)
      ? new Intl.NumberFormat("fa-IR").format(number) + " تومان"
      : String(value);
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
      <div style={{ maxWidth: 1050, minWidth: 0, margin: "0 auto" }}>
        <a
          href="/account"
          style={{ color: "#397765", textDecoration: "none" }}
        >
          ← بازگشت به حساب کاربری
        </a>

        <header style={{ margin: "25px 0" }}>
          <h1 style={{ fontSize: "clamp(22px, 5vw, 27px)", overflowWrap: "anywhere" }}>علاقه‌مندی‌های من ♥</h1>
          <p style={{ color: "#718078", fontSize: 14 }}>
            محصولاتی که برای خرید ذخیره کرده‌اید
          </p>
        </header>

        {error && (
          <div
            role="alert"
            style={{
              background: "#fff0ef",
              color: "#a52b25",
              padding: 14,
              borderRadius: 10,
              marginBottom: 18,
            }}
          >
            {error}
          </div>
        )}

        {loading && <p>در حال دریافت محصولات...</p>}

        {!loading && favorites.length === 0 && !error && (
          <section
            style={{
              background: "#fff",
              borderRadius: 15,
              padding: "clamp(22px, 6vw, 40px)",
              textAlign: "center",
              color: "#718078",
            }}
          >
            <div style={{ fontSize: 45 }}>♡</div>
            <h2 style={{ color: "#183b32" }}>
              لیست علاقه‌مندی‌های شما خالی است
            </h2>
            <p>محصولات موردعلاقه‌تان را با علامت قلب ذخیره کنید.</p>
            <Link
              href="/"
              style={{
                display: "inline-block",
                background: "#174c3d",
                color: "#fff",
                padding: "12px 22px",
                borderRadius: 9,
                textDecoration: "none",
                marginTop: 12,
              }}
            >
              مشاهده محصولات
            </Link>
          </section>
        )}

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 210px), 1fr))",
            gap: 18,
          }}
        >
          {favorites.map((favorite) => {
            const product = favorite.product;
            const name =
              product.name || product.title || "محصول Eriksport";
            const image = product.images?.[0]?.url || "";
            const imageAlt = product.images?.[0]?.altText || name;

            return (
              <article
                key={favorite.id}
                style={{
                  minWidth: 0,
                  background: "#fff",
                  borderRadius: 14,
                  overflow: "hidden",
                  border: "1px solid #e8ece9",
                }}
              >
                <div
                  style={{
                    height: "clamp(145px, 48vw, 210px)",
                    background: "#f0f3f0",
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  {image ? (
                    <img
                      src={image}
                      alt={imageAlt}
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "contain",
                      }}
                    />
                  ) : (
                    <span style={{ fontSize: 55 }}>🛍️</span>
                  )}
                </div>

                <div style={{ minWidth: 0, padding: "clamp(12px, 3vw, 15px)" }}>
                  <h3 style={{ fontSize: 15, minHeight: 40, overflowWrap: "anywhere" }}>
                    {name}
                  </h3>

                  <p style={{ fontWeight: 700, color: "#17633d", overflowWrap: "anywhere" }}>
                    {money(product.price)}
                  </p>

                  {product.slug && (
                    <a
                      href={`/products/${product.slug}`}
                      style={{
                        display: "block",
                        textAlign: "center",
                        background: "#174c3d",
                        color: "#fff",
                        padding: 10,
                        minHeight: 44,
                        borderRadius: 8,
                        textDecoration: "none",
                        marginBottom: 8,
                      }}
                    >
                      مشاهده محصول
                    </a>
                  )}

                  <button
                    onClick={() => removeFavorite(favorite.productId)}
                    disabled={removing === favorite.productId}
                    style={{
                      width: "100%",
                      minHeight: 44,
                      border: "1px solid #e7b9b9",
                      color: "#a52b25",
                      background: "#fff",
                      padding: 10,
                      borderRadius: 8,
                      cursor: "pointer",
                    }}
                  >
                    {removing === favorite.productId
                      ? "در حال حذف..."
                      : "حذف از علاقه‌مندی‌ها"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </main>
  );
}
