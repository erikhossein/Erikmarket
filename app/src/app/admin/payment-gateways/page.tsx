import { Suspense } from "react";
import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { AdminShell } from "../_components/admin-ui";
import PaymentGatewayManager from "./payment-gateway-manager";

async function PaymentGatewayContent() {
  await connection();
  const admin = await requirePermission("orders.view");

  return (
    <AdminShell activeHref="/admin/payment-gateways" adminName={admin.name || admin.email || "مدیر"}>
      <PaymentGatewayManager />
    </AdminShell>
  );
}

export default function AdminPaymentGatewaysPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center">در حال بارگذاری...</div>}>
      <PaymentGatewayContent />
    </Suspense>
  );
}
