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
  const siteName = appearance?.siteName || "Erikmarket";
  const logoUrl = appearance?.logoUrl;
  return (
    <nav dir="rtl" aria-label="منوی اصلی" className="w-full border-b px-4 py-3" style={{ backgroundColor: "var(--site-secondary)", borderColor: "color-mix(in srgb, var(--site-primary) 15%, transparent)" }}>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-6">
        <Link href="/" className="flex items-center gap-3 text-xl font-black" style={{ color: "var(--site-primary)" }}>
          {logoUrl ? <img src={logoUrl} alt={siteName} className="h-12 w-auto max-w-40 object-contain" /> : siteName}
        </Link>
        <div className="flex flex-wrap items-center gap-5">
          {menu?.items.map(item => (
            <div key={item.id} className="group relative">
              <Link href={item.url} target={item.target} rel={item.target === "_blank" ? "noopener noreferrer" : undefined} className="text-sm font-medium hover:underline" style={{ color: "var(--site-primary)" }}>{item.label}</Link>
              {item.children.length > 0 ? (
                <div className="absolute right-0 top-full z-50 hidden min-w-40 rounded-lg border p-3 shadow-lg group-hover:block group-focus-within:block" style={{ backgroundColor: "var(--site-secondary)", borderColor: "color-mix(in srgb, var(--site-primary) 15%, transparent)" }}>
                  {item.children.map(child => <Link key={child.id} href={child.url} target={child.target} rel={child.target === "_blank" ? "noopener noreferrer" : undefined} className="block py-2 text-sm hover:underline" style={{ color: "var(--site-primary)" }}>{child.label}</Link>)}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </nav>
  );
}
