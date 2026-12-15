"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export default function NotificationBell() {
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    let active = true;
    fetch("/api/account/notifications", { credentials: "include", cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return null;
        return response.json();
      })
      .then((data) => {
        if (active && data && Number.isFinite(data.unreadCount)) {
          setUnread(Math.max(0, Math.floor(data.unreadCount)));
        }
      })
      .catch(() => {
        // Notification status is supplementary; it must not affect navigation.
      });
    return () => { active = false; };
  }, []);

  return (
    <Link
      href="/account/notifications"
      aria-label={unread > 0 ? `اعلان‌ها، ${unread} خوانده‌نشده` : "اعلان‌ها"}
      className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-neutral-200 text-lg text-neutral-700 transition hover:border-neutral-950 hover:text-neutral-950"
    >
      <span aria-hidden>♧</span>
      {unread > 0 ? (
        <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#e11d48] px-1 text-[10px] font-black leading-none text-white">
          {unread > 99 ? "۹۹+" : unread.toLocaleString("fa-IR")}
        </span>
      ) : null}
    </Link>
  );
}
