import { Suspense } from "react";
import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { AdminShell } from "../_components/admin-ui";
import OrderManager from "./order-manager";

async function OrderAdminContent() {
  await connection();
  const admin = await requirePermission("orders.view");

  return (
    <AdminShell activeHref="/admin/orders" adminName={admin.name || admin.email || "سوپر ادمین"}>
      <OrderManager />
    </AdminShell>
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center">در حال بارگذاری مدیریت سفارش‌ها...</div>}>
      <OrderAdminContent />
    </Suspense>
  );
}
