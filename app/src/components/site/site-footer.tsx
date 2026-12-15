import Link from "next/link";
import { prisma } from "@/lib/prisma";

export default async function SiteFooter() {
  const [appearance, menu] = await Promise.all([
    prisma.siteAppearance.findUnique({ where: { id: "main" } }),
    prisma.siteMenu.findUnique({
      where: { location: "FOOTER" },
      include: { items: { where: { parentId: null }, orderBy: { sortOrder: "asc" }, include: { children: { orderBy: { sortOrder: "asc" } } } } },
    }),
  ]);
  const config = appearance?.footerConfig && typeof appearance.footerConfig === "object" && !Array.isArray(appearance.footerConfig)
    ? appearance.footerConfig as { tagline?: string; copyright?: string; showFooter?: boolean }
    : {};
  if (config.showFooter === false) return null;
  const siteName = appearance?.siteName || "Eriksport";
  const logoUrl = appearance?.logoUrl;
  return (
    <footer dir="rtl" className="mt-auto border-t border-neutral-200 bg-neutral-950 px-5 pb-6 pt-12 text-white">
      <div className="mx-auto grid max-w-7xl gap-10 md:grid-cols-[1.2fr_.8fr]">
        <div>
          <Link href="/" className="inline-flex items-center gap-3 text-xl font-black tracking-tight">{logoUrl ? <img src={logoUrl} alt={siteName} className="h-10 max-w-32 object-contain" /> : <img src="/icon.svg" alt="" aria-hidden="true" className="h-10 w-10 rounded-xl" />}{siteName}</Link>
          <p className="mt-4 max-w-xl text-sm leading-8 text-neutral-300">{config.tagline || "دنیای انتخاب و استایل متفاوت شما؛ انتخاب‌های متنوع از فروشندگان منتخب."}</p>
          <Link href="/products" className="mt-5 inline-flex rounded-full bg-white px-5 py-3 text-xs font-bold text-neutral-950 transition hover:bg-[#e11d48] hover:text-white">مشاهده فروشگاه <span className="mr-2">←</span></Link>
        </div>
        {menu?.items.length ? (
          <nav aria-label="پیوندهای پاورقی" className="flex flex-wrap content-start gap-x-8 gap-y-5">
            {menu.items.map(item => (
              <div key={item.id} className="min-w-28 flex flex-col gap-3 text-sm">
                <Link href={item.url} target={item.target} rel={item.target === "_blank" ? "noopener noreferrer" : undefined} className="font-bold text-white transition hover:text-[#fb7185]">{item.label}</Link>
                {item.children.map(child => <Link key={child.id} href={child.url} target={child.target} rel={child.target === "_blank" ? "noopener noreferrer" : undefined} className="text-xs text-neutral-400 transition hover:text-white">{child.label}</Link>)}
              </div>
            ))}
          </nav>
        ) : null}
      </div>
      <div className="mx-auto mt-10 max-w-7xl border-t border-white/15 pt-5 text-xs text-neutral-400">© {new Date().getFullYear()} {siteName} · {config.copyright || "تمام حقوق محفوظ است"}</div>
    </footer>
  );
}
