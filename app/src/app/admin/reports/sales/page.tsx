import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { AdminShell } from "../../_components/admin-ui";
import SalesReports from "./sales-reports";

export default async function SalesReportsPage() {
  await connection();
  const admin = await requirePermission("orders.view");
  return (
    <AdminShell activeHref="/admin/reports/sales" adminName={admin.name || admin.email || "مدیر"}>
      <SalesReports />
    </AdminShell>
  );
}
