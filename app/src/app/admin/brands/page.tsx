import { requirePermission } from "@/lib/permissions";
import BrandManager from "./brand-manager";

export default async function BrandsPage() {
  await requirePermission("products.view");
  return <BrandManager />;
}
