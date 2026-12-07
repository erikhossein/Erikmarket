import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { AdminShell } from "../_components/admin-ui";
import MenuManager from "./menu-manager";

export default async function AdminMenusPage() {
  await connection();
  const admin = await requirePermission("appearance.manage");
  return <AdminShell activeHref="/admin/menus" adminName={admin.name || admin.email || "مدیر"}><MenuManager /></AdminShell>;
}
