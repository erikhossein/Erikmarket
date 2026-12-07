import { Suspense } from "react";
import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import StaffManager from "./staff-manager";

function Loading() {
  return (
    <main dir="rtl" className="min-h-screen bg-gray-50 p-8">
      <div className="mx-auto max-w-7xl rounded-2xl bg-white p-8 text-center">
        در حال بارگذاری مدیریت کارکنان...
      </div>
    </main>
  );
}

async function StaffContent() {
  await connection();
  await requirePermission("staff.view");
  return <StaffManager />;
}

export default function StaffPage() {
  return (
    <Suspense fallback={<Loading />}>
      <StaffContent />
    </Suspense>
  );
}
