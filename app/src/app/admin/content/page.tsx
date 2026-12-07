import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AdminShell } from "../_components/admin-ui";
import PageManager from "./page-manager";

export default async function ContentPage() {
  await connection();
  await requirePermission("content.manage");

  const session = await getSession();
  const admin = session
    ? await prisma.user.findUnique({
        where: { id: session.userId },
        select: { name: true, email: true },
      })
    : null;

  return (
    <AdminShell
      activeHref="/admin/content"
      adminName={admin?.name || admin?.email || "مدیر"}
    >
      <PageManager />
    </AdminShell>
  );
}
