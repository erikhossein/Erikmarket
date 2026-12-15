import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { AdminShell } from "../_components/admin-ui";
import SeoManager from "./seo-manager";

export default async function SeoPage() {
  await connection();
  const admin = await requirePermission("content.manage");
  return (
    <AdminShell activeHref="/admin/seo" adminName={admin.name || admin.email || "مدیر"}>
      <SeoManager />
    </AdminShell>
  );
}
