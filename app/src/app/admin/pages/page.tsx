import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { AdminShell } from "../_components/admin-ui";
import PageBuilder from "./page-builder";

export default async function AdminPagesPage() {
  await connection();
  const admin = await requirePermission("content.manage");
  return <AdminShell activeHref="/admin/pages" adminName={admin.name || admin.email || "مدیر"}><PageBuilder /></AdminShell>;
}
