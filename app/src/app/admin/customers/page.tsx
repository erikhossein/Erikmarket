import { Suspense } from "react";
import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import CustomerManager from "./customer-manager";

function Loading() {
  return (
    <main dir="rtl" className="min-h-screen bg-gray-50 p-8">
      <div className="mx-auto max-w-7xl rounded-2xl bg-white p-8 text-center">
        در حال بارگذاری مدیریت مشتریان...
      </div>
    </main>
  );
}

async function CustomersContent() {
  await connection();
  await requirePermission("customers.view");

  return <CustomerManager />;
}

export default function CustomersPage() {
  return (
    <Suspense fallback={<Loading />}>
      <CustomersContent />
    </Suspense>
  );
}
