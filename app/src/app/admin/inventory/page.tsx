import { Suspense } from "react";
import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { AdminShell } from "../_components/admin-ui";
import InventoryManager from "./inventory-manager";

async function InventoryContent() {
  await connection();
  const admin = await requirePermission("products.view");

  return (
    <AdminShell activeHref="/admin/inventory" adminName={admin.name || admin.email || "مدیر"}>
      <InventoryManager />
    </AdminShell>
  );
}

export default function AdminInventoryPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center">در حال بارگذاری...</div>}>
      <InventoryContent />
    </Suspense>
  );
}
