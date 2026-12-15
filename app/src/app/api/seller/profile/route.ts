import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readLimitedJsonObject } from "@/lib/read-limited-json.mjs";

async function getSeller() {
  const session = await getSession();
  if (!session?.userId) return null;
  return prisma.sellerProfile.findFirst({
    where: { userId: session.userId, status: "APPROVED", user: { status: "ACTIVE" } },
    select: { id: true, storeName: true, slug: true, description: true, status: true, updatedAt: true },
  });
}

export async function GET() {
  try {
    const seller = await getSeller();
    if (!seller) return NextResponse.json({ success: false, message: "دسترسی فروشنده تأییدشده لازم است." }, { status: 403 });
    return NextResponse.json({ success: true, seller }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("SELLER_PROFILE_GET:", error);
    return NextResponse.json({ success: false, message: "دریافت اطلاعات فروشگاه ناموفق بود." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const seller = await getSeller();
    if (!seller) return NextResponse.json({ success: false, message: "دسترسی فروشنده تأییدشده لازم است." }, { status: 403 });
    const body = await readLimitedJsonObject(request, 8 * 1024);
    if (!body) return NextResponse.json({ success: false, message: "اطلاعات درخواست معتبر نیست." }, { status: 400 });

    const storeName = typeof body.storeName === "string" ? body.storeName.trim() : "";
    const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    if (storeName.length < 2 || storeName.length > 80 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80 || description.length > 1000) {
      return NextResponse.json({ success: false, message: "نام فروشگاه، نشانی انگلیسی یا توضیحات نامعتبر است." }, { status: 400 });
    }

    const updated = await prisma.sellerProfile.update({
      where: { id: seller.id },
      data: { storeName, slug, description: description || null },
      select: { id: true, storeName: true, slug: true, description: true, updatedAt: true },
    });
    return NextResponse.json({ success: true, message: "اطلاعات فروشگاه ذخیره شد.", seller: updated });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      return NextResponse.json({ success: false, message: "این نشانی فروشگاه قبلاً استفاده شده است." }, { status: 409 });
    }
    console.error("SELLER_PROFILE_PATCH:", error);
    return NextResponse.json({ success: false, message: "ذخیره اطلاعات فروشگاه ناموفق بود." }, { status: 500 });
  }
}
