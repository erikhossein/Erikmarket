import { Suspense } from "react";
import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { AdminShell } from "../_components/admin-ui";
import PaymentReconciliationManager from "./payment-reconciliation-manager";

async function PaymentReconciliationContent() {
  await connection();
  const admin = await requirePermission("finance.view");

  return (
    <AdminShell activeHref="/admin/payment-reconciliation" adminName={admin.name || admin.email || "مدیر"}>
      <PaymentReconciliationManager />
    </AdminShell>
  );
}

export default function PaymentReconciliationPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center">در حال بارگذاری...</div>}>
      <PaymentReconciliationContent />
    </Suspense>
  );
}
