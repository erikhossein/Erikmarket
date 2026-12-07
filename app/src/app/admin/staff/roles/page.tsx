import { Suspense } from "react";
import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import RoleManager from "../role-manager";

async function RoleContent() {
  await connection();
  await requirePermission("staff.manage");

  return <RoleManager />;
}

export default function RolesPage() {
  return (
    <Suspense fallback={<main dir="rtl" className="p-8">در حال بارگذاری...</main>}>
      <RoleContent />
    </Suspense>
  );
}
