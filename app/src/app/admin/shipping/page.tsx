import { Suspense } from "react";
import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { AdminShell } from "../_components/admin-ui";
import ShippingManager from "./shipping-manager";

async function ShippingContent() {
  await connection();
  const admin = await requirePermission("orders.view");

  return (
    <AdminShell activeHref="/admin/shipping" adminName={admin.name || admin.email || "مدیر"}>
      <ShippingManager />
    </AdminShell>
  );
}

export default function AdminShippingPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center">در حال بارگذاری...</div>}>
      <ShippingContent />
    </Suspense>
  );
}
