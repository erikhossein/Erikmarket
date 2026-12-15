import Link from "next/link";
import { prisma } from "@/lib/prisma";
import NotificationBell from "./notification-bell";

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
    <header dir="rtl" className="sticky top-0 z-40 w-full border-b border-neutral-200/80 bg-white/95 shadow-[0_4px_24px_rgba(0,0,0,0.035)] backdrop-blur-xl">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex min-h-[76px] items-center gap-3 sm:gap-6">
          <Link href="/" className="flex shrink-0 items-center gap-2.5 text-lg font-black tracking-tight text-neutral-950 sm:text-xl">
            {logoUrl ? <img src={logoUrl} alt={siteName} className="h-10 w-auto max-w-32 object-contain" /> : <img src="/icon.svg" alt="" aria-hidden="true" className="h-10 w-10 rounded-xl" />}
            <span className="hidden min-[380px]:inline">{siteName}</span>
          </Link>

          <form action="/products" role="search" aria-label="جستجوی محصولات" className="hidden min-w-0 flex-1 items-center rounded-full border border-neutral-200 bg-neutral-50 p-1.5 transition focus-within:border-neutral-400 focus-within:bg-white md:flex">
            <span className="px-3 text-lg text-neutral-400" aria-hidden>⌕</span>
            <input name="search" type="search" placeholder="دنبال چه چیزی می‌گردی؟ نام محصول یا برند..." className="min-w-0 flex-1 bg-transparent px-1 py-2 text-sm text-neutral-800 outline-none placeholder:text-neutral-400" />
            <button className="rounded-full bg-neutral-950 px-6 py-2.5 text-xs font-bold text-white transition hover:bg-[#e11d48]">جستجو</button>
          </form>

          <div className="mr-auto flex shrink-0 items-center gap-2">
            <NotificationBell />
            <Link href="/account" aria-label="حساب کاربری" className="flex h-10 items-center gap-2 rounded-full border border-neutral-200 px-3 text-xs font-bold text-neutral-700 transition hover:border-neutral-950 hover:text-neutral-950">
              <span className="text-base" aria-hidden>♙</span><span className="hidden sm:inline">حساب من</span>
            </Link>
            <Link href="/cart" aria-label="سبد خرید" className="flex h-10 items-center gap-2 rounded-full bg-neutral-950 px-3.5 text-xs font-bold text-white transition hover:bg-[#e11d48] sm:px-4">
              <span className="text-base" aria-hidden>▢</span><span>سبد خرید</span>
            </Link>
          </div>
        </div>

        <form action="/products" role="search" aria-label="جستجوی محصولات" className="mb-3 flex items-center rounded-full border border-neutral-200 bg-neutral-50 p-1 md:hidden">
          <span className="px-3 text-lg text-neutral-400" aria-hidden>⌕</span>
          <input name="search" type="search" placeholder="جستجوی محصول یا برند..." className="min-w-0 flex-1 bg-transparent px-1 py-2.5 text-xs outline-none placeholder:text-neutral-400" />
          <button className="rounded-full bg-neutral-950 px-4 py-2.5 text-[11px] font-bold text-white">جستجو</button>
        </form>

        <nav aria-label="منوی اصلی موبایل" className="-mx-4 flex min-h-11 items-center gap-6 overflow-x-auto border-t border-neutral-100 px-4 md:hidden">
          {items.map(item => (
            <Link key={item.id} href={item.url} target={item.target} rel={item.target === "_blank" ? "noopener noreferrer" : undefined} className="shrink-0 py-3 text-xs font-bold text-neutral-600 transition hover:text-[#e11d48]">{item.label}</Link>
          ))}
        </nav>

        <nav aria-label="منوی اصلی" className="hidden min-h-11 items-center gap-8 border-t border-neutral-100 md:flex">
          {items.map(item => (
            <div key={item.id} className="group relative flex h-11 items-center">
              <Link href={item.url} target={item.target} rel={item.target === "_blank" ? "noopener noreferrer" : undefined} className="text-xs font-bold text-neutral-600 transition hover:text-[#e11d48]">{item.label}</Link>
              {item.children.length > 0 ? (
                <div className="absolute right-0 top-full z-50 hidden min-w-48 rounded-2xl border border-neutral-200 bg-white p-2 shadow-xl group-hover:block group-focus-within:block">
                  {item.children.map(child => <Link key={child.id} href={child.url} target={child.target} rel={child.target === "_blank" ? "noopener noreferrer" : undefined} className="block rounded-xl px-3 py-2.5 text-xs text-neutral-600 transition hover:bg-neutral-50 hover:text-[#e11d48]">{child.label}</Link>)}
                </div>
              ) : null}
            </div>
          ))}
          <span className="mr-auto text-[11px] font-medium text-neutral-400">انتخاب متفاوت، خرید مطمئن</span>
        </nav>
      </div>
    </header>
  );
}
