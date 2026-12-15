import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AdminShell } from "../_components/admin-ui";
import MediaLibrary from "./media-library";

export default async function MediaPage() {
  await connection();
  await requirePermission("content.view");
  const session = await getSession();
  const admin = session ? await prisma.user.findUnique({
    where: { id: session.userId },
    select: { name: true, email: true },
  }) : null;

  return (
    <AdminShell activeHref="/admin/media" adminName={admin?.name || admin?.email || "مدیر"}>
      <MediaLibrary />
    </AdminShell>
  );
}
