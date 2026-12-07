import { Suspense } from "react";
import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import ActivityManager from "./activity-manager";

async function ActivityContent() {
  await connection();
  await requirePermission("staff.manage");
  return <ActivityManager />;
}

export default function ActivityPage() {
  return (
    <Suspense fallback={<main dir="rtl" className="p-8">در حال بارگذاری گزارش‌ها...</main>}>
      <ActivityContent />
    </Suspense>
  );
}
