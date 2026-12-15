"use client";

import { useEffect } from "react";

const STORAGE_KEY = "eriksport_recently_viewed_v1";

export default function RecentlyViewedTracker({ productId }: { productId: string }) {
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      const current = Array.isArray(parsed)
        ? parsed.filter((value): value is string => typeof value === "string" && value.length > 0)
        : [];
      const next = [productId, ...current.filter((id) => id !== productId)].slice(0, 12);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Browsing history is optional; private browsing/storage restrictions must not break product pages.
    }
  }, [productId]);

  return null;
}
