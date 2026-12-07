import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { connection } from "next/server";

export default async function SiteBanners({
  position = "HOME",
}: {
  position?: string;
}) {
  await connection();
  const now = new Date();

  const banners = await prisma.siteBanner.findMany({
    where: {
      position,
      isActive: true,
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
      ],
    },
    orderBy: { sortOrder: "asc" },
  });

  if (!banners.length) return null;

  return (
    <section dir="rtl" className="mx-auto w-full max-w-7xl space-y-4 px-4 py-5">
      {banners.map((banner) => {
        const image = (
          <img
            src={banner.imageUrl}
            alt={banner.altText || banner.title}
            className="h-auto max-h-[420px] w-full rounded-2xl object-cover"
          />
        );

        return (
          <div key={banner.id}>
            {banner.linkUrl ? (
              <Link href={banner.linkUrl}>{image}</Link>
            ) : image}
          </div>
        );
      })}
    </section>
  );
}
