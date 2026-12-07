import { Suspense } from "react";
import { connection } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { AdminShell } from "../_components/admin-ui";
import BannerManager from "./banner-manager";
async function BannerContent() {
  await connection();
  const admin = await requirePermission("content.view");
  return <AdminShell activeHref="/admin/banners" adminName={admin.name || admin.email || "مدیر"}><BannerManager /></AdminShell>;
}
export default function AdminBannersPage() {
  return <Suspense fallback={<div className="p-8 text-center">در حال بارگذاری...</div>}><BannerContent /></Suspense>;
}
