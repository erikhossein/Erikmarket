import { Suspense } from "react";
import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import SellerManager from "./seller-manager";

function Loading() {
  return (
    <main dir="rtl" className="min-h-screen bg-gray-50 p-8">
      <div className="mx-auto max-w-7xl rounded-2xl bg-white p-8 text-center">
        در حال بارگذاری مدیریت فروشندگان...
      </div>
    </main>
  );
}

async function SellersContent() {
  await connection();
  await requirePermission("sellers.view");

  return <SellerManager />;
}

export default function SellersPage() {
  return (
    <Suspense fallback={<Loading />}>
      <SellersContent />
    </Suspense>
  );
}
