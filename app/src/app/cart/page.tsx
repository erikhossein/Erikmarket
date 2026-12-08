import CartClient from "./cart-client";
import SiteNavigation from "@/components/site/site-navigation";
import SiteFooter from "@/components/site/site-footer";

export default function CartPage() {
  return (
    <main dir="rtl" className="min-h-screen bg-[#faf9f6]">
      <SiteNavigation />
      <CartClient />
      <SiteFooter />
    </main>
  );
}
