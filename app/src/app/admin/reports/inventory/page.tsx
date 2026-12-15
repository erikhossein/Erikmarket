import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { AdminShell } from "../../_components/admin-ui";
import InventoryReports from "./inventory-reports";

export default async function InventoryReportsPage() {
  await connection();
  const admin = await requirePermission("products.view");
  return (
    <AdminShell activeHref="/admin/reports/inventory" adminName={admin.name || admin.email || "مدیر"}>
      <InventoryReports />
    </AdminShell>
  );
}
