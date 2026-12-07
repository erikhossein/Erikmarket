import { Suspense } from "react";
import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import ProductManager from "./product-manager";

function Loading() {
  return (
    <main dir="rtl" className="min-h-screen bg-gray-50 p-8">
      <div className="mx-auto max-w-7xl rounded-2xl bg-white p-8 text-center">
        در حال بارگذاری مدیریت محصولات...
      </div>
    </main>
  );
}

async function ProductsContent() {
  await connection();
  await requirePermission("products.view");

  return <ProductManager />;
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <ProductsContent />
    </Suspense>
  );
}
