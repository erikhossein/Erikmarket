import { Suspense } from "react";
import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { AdminShell } from "../_components/admin-ui";
import SupportManager from "./support-manager";

async function SupportContent() {
  await connection();
  const admin = await requirePermission("customers.view");
  return <AdminShell activeHref="/admin/support" adminName={admin.name || admin.email || "مدیر"}><SupportManager /></AdminShell>;
}

export default function AdminSupportPage() {
  return <Suspense fallback={<div className="p-8 text-center">در حال بارگذاری مرکز پشتیبانی...</div>}><SupportContent /></Suspense>;
}
