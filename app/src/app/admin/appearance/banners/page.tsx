import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AdminShell } from "../../_components/admin-ui";
import BannerManager from "./banner-manager";

export default async function BannersPage() {
  await connection();
  await requirePermission("appearance.manage");

  const session = await getSession();
  const admin = session
    ? await prisma.user.findUnique({
        where: { id: session.userId },
        select: { name: true, email: true },
      })
    : null;

  return (
    <AdminShell
      activeHref="/admin/appearance"
      adminName={admin?.name || admin?.email || "مدیر"}
    >
      <BannerManager />
    </AdminShell>
  );
}
