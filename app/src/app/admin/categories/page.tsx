import { requirePermission } from "@/lib/permissions";
import CategoryManager from "./category-manager";

export default async function CategoriesPage() {
  await requirePermission("products.view");
  return <CategoryManager />;
}
