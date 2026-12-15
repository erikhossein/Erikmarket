"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const STORAGE_KEY = "eriksport:compare-products";
const MAX_COMPARE = 4;

export default function CompareButton({ slug }: { slug: string }) {
  const [count, setCount] = useState(0);
  const [added, setAdded] = useState(false);
  const [slugs, setSlugs] = useState<string[]>([]);

  useEffect(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      const slugs = Array.isArray(stored) ? stored.filter((item): item is string => typeof item === "string").slice(0, MAX_COMPARE) : [];
      setSlugs(slugs);
      setCount(slugs.length);
      setAdded(slugs.includes(slug));
    } catch {
      setCount(0);
      setAdded(false);
    }
  }, [slug]);

  function toggle() {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      const slugs = Array.isArray(stored) ? stored.filter((item): item is string => typeof item === "string").slice(0, MAX_COMPARE) : [];
      if (slugs.includes(slug)) {
        const next = slugs.filter((item) => item !== slug);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        setSlugs(next);
        setCount(next.length);
        setAdded(false);
        return;
      }
      if (slugs.length >= MAX_COMPARE) {
        window.alert("برای مقایسه حداکثر ۴ محصول انتخاب کنید.");
        return;
      }
      const next = [...slugs, slug];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setSlugs(next);
      setCount(next.length);
      setAdded(true);
    } catch {
      window.alert("ذخیره فهرست مقایسه در این مرورگر ممکن نیست.");
    }
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <button type="button" onClick={toggle} aria-pressed={added}
        className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#dedede] px-5 py-3 text-sm font-bold text-[#333] transition hover:border-[#171717]">
        {added ? "حذف از مقایسه" : "＋ افزودن به مقایسه"}
      </button>
      <Link href={slugs.length ? `/compare?products=${encodeURIComponent(slugs.join(","))}` : "/compare"} className="text-sm font-bold text-[#a12d48] hover:underline">
        مشاهده مقایسه {count > 0 ? `(${count})` : ""}
      </Link>
    </div>
  );
}
