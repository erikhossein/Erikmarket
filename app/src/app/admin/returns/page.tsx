import { requireSuperAdmin } from "@/lib/super-admin";
import { AdminShell } from "../_components/admin-ui";
import ReturnRequestsAdmin from "./return-requests-admin";

export default async function AdminReturnsPage() {
  const admin = await requireSuperAdmin();
  return (
    <AdminShell activeHref="/admin/returns" adminName={admin.name || admin.email || "سوپر ادمین"}>
      <ReturnRequestsAdmin />
    </AdminShell>
  );
}
