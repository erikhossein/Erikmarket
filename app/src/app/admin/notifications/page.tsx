import { Suspense } from "react";
import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { AdminShell } from "../_components/admin-ui";
import AdminNotificationsManager from "./notification-manager";

async function NotificationsContent() {
  await connection();
  const admin = await requirePermission("customers.view");
  return (
    <AdminShell activeHref="/admin/notifications" adminName={admin.name || admin.email || "مدیر"}>
      <AdminNotificationsManager />
    </AdminShell>
  );
}

export default function AdminNotificationsPage() {
  return <Suspense fallback={<div className="p-8 text-center">در حال بارگذاری اعلان‌های مدیریتی...</div>}>
    <NotificationsContent />
  </Suspense>;
}
