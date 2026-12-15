import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { AdminShell } from "../../../_components/admin-ui";
import SellerFinanceReports from "./seller-finance-reports";

export default async function SellerFinanceReportsPage() {
  await connection();
  const admin = await requirePermission("finance.view");
  return <AdminShell activeHref="/admin/reports/sellers" adminName={admin.name || admin.email || "مدیر"}><SellerFinanceReports /></AdminShell>;
}
