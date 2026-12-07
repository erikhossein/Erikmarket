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
  const siteName = appearance?.siteName || "Erikmarket";
  return (
    <footer dir="rtl" className="mt-auto px-5 py-10 text-white" style={{ backgroundColor: "var(--site-primary)" }}>
      <div className="mx-auto grid max-w-7xl gap-8 md:grid-cols-2">
        <div>
          <Link href="/" className="text-xl font-black">{siteName}</Link>
          <p className="mt-3 max-w-xl text-sm leading-7 opacity-80">{config.tagline || "دنیای انتخاب و استایل متفاوت شما"}</p>
        </div>
        {menu?.items.length ? (
          <nav aria-label="پیوندهای پاورقی" className="flex flex-wrap content-start gap-x-5 gap-y-3">
            {menu.items.map(item => (
              <div key={item.id} className="flex flex-col gap-2 text-sm">
                <Link href={item.url} target={item.target} rel={item.target === "_blank" ? "noopener noreferrer" : undefined} className="font-bold hover:underline">{item.label}</Link>
                {item.children.map(child => <Link key={child.id} href={child.url} target={child.target} rel={child.target === "_blank" ? "noopener noreferrer" : undefined} className="text-xs opacity-75 hover:underline">{child.label}</Link>)}
              </div>
            ))}
          </nav>
        ) : null}
      </div>
      <div className="mx-auto mt-8 max-w-7xl border-t border-white/20 pt-5 text-xs opacity-70">© {new Date().getFullYear()} {siteName} · {config.copyright || "تمام حقوق محفوظ است"}</div>
    </footer>
  );
}
