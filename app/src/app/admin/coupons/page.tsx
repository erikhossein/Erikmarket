import { Suspense } from "react";
import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { AdminShell } from "../_components/admin-ui";
import CouponManager from "./coupon-manager";

async function CouponContent() {
  await connection();
  const admin = await requirePermission("finance.view");

  return (
    <AdminShell activeHref="/admin/coupons" adminName={admin.name || admin.email || "مدیر"}>
      <CouponManager />
    </AdminShell>
  );
}

export default function AdminCouponsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center">در حال بارگذاری...</div>}>
      <CouponContent />
    </Suspense>
  );
}
