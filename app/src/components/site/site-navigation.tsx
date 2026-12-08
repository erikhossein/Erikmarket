import Link from "next/link";
import { prisma } from "@/lib/prisma";

export default async function SiteNavigation() {
  const [menu, appearance] = await Promise.all([
    prisma.siteMenu.findUnique({
      where: { location: "HEADER" },
      include: { items: { where: { parentId: null }, orderBy: { sortOrder: "asc" }, include: { children: { orderBy: { sortOrder: "asc" } } } } },
    }),
    prisma.siteAppearance.findUnique({ where: { id: "main" } }),
  ]);
  const siteName = appearance?.siteName || "Eriksport";
  const logoUrl = appearance?.logoUrl;
  const items = menu?.items.length ? menu.items : [
    { id: "home-products", label: "فروشگاه", url: "/products", target: "_self", children: [] },
    { id: "home-categories", label: "دسته‌بندی‌ها", url: "/#categories", target: "_self", children: [] },
    { id: "home-new", label: "تازه‌ها", url: "/#products", target: "_self", children: [] },
  ];
  return (
    <nav dir="rtl" aria-label="منوی اصلی" className="sticky top-0 z-40 w-full border-b border-[#e9e7e1] bg-[#faf9f6]/95 px-4 py-3 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-5 gap-y-3">
        <Link href="/" className="flex min-w-0 max-w-[48vw] shrink items-center gap-2 text-base font-black tracking-tight text-[#26372c] sm:max-w-none sm:gap-3 sm:text-xl">
          {logoUrl ? <img src={logoUrl} alt={siteName} className="h-10 w-auto max-w-36 object-contain" /> : <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#26372c] text-lg text-white">E</span>}
          <span className="truncate">{siteName}</span>
        </Link>
        <div className="order-3 flex w-full min-w-0 items-center justify-start gap-5 overflow-x-auto overscroll-x-contain whitespace-nowrap pb-2 sm:order-2 sm:w-auto sm:justify-center sm:pb-0">
          {items.map(item => (
            <div key={item.id} className="group relative">
              <Link href={item.url} target={item.target} rel={item.target === "_blank" ? "noopener noreferrer" : undefined} className="text-xs font-bold text-[#59645b] transition hover:text-[#a36c58] sm:text-sm">{item.label}</Link>
              {item.children.length > 0 ? (
                <div className="absolute right-0 top-full z-50 hidden min-w-44 rounded-2xl border border-[#e9e7e1] bg-white p-3 shadow-xl group-hover:block group-focus-within:block">
                  {item.children.map(child => <Link key={child.id} href={child.url} target={child.target} rel={child.target === "_blank" ? "noopener noreferrer" : undefined} className="block rounded-lg px-3 py-2 text-sm text-[#59645b] hover:bg-[#f5f4ef]">{child.label}</Link>)}
                </div>
              ) : null}
            </div>
          ))}
        </div>
        <div className="order-2 flex shrink-0 items-center gap-1.5 sm:order-3 sm:gap-2">
          <Link href="/account" aria-label="حساب کاربری" className="flex h-10 items-center gap-1.5 rounded-full border border-[#e3e2da] px-2.5 text-[11px] font-bold text-[#435348] transition hover:bg-white sm:gap-2 sm:px-3 sm:text-xs"><span className="text-base">♙</span><span className="hidden sm:inline">حساب من</span></Link>
          <Link href="/cart" aria-label="سبد خرید" className="flex h-10 items-center gap-1.5 rounded-full bg-[#26372c] px-3 text-[11px] font-bold text-white transition hover:bg-[#354a3b] sm:gap-2 sm:px-4 sm:text-xs"><span className="text-base">▢</span><span>سبد خرید</span></Link>
        </div>
      </div>
    </nav>
  );
}
