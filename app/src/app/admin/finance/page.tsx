import { Suspense } from "react";
import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import FinanceManager from "./finance-manager";

function Loading() {
  return (
    <main dir="rtl" className="min-h-screen bg-gray-50 p-8">
      <div className="mx-auto max-w-7xl rounded-2xl bg-white p-8 text-center">
        در حال بارگذاری مدیریت مالی...
      </div>
    </main>
  );
}

async function FinanceContent() {
  await connection();
  await requirePermission("finance.view");

  return <FinanceManager />;
}

export default function FinancePage() {
  return (
    <Suspense fallback={<Loading />}>
      <FinanceContent />
    </Suspense>
  );
}
