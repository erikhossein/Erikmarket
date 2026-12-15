import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readLimitedJsonObject } from "@/lib/read-limited-json.mjs";

export async function GET() {
  try {
    const session = await getSession();
    if (!session?.userId) return NextResponse.json({ success: false, message: "ابتدا وارد حساب کاربری شوید." }, { status: 401 });
    const seller = await prisma.sellerProfile.findUnique({
      where: { userId: session.userId },
      select: { id: true, storeName: true, slug: true, description: true, status: true, rejectionReason: true, reviewedAt: true, createdAt: true },
    });
    return NextResponse.json({ success: true, seller }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("SELLER_APPLICATION_GET:", error);
    return NextResponse.json({ success: false, message: "دریافت وضعیت درخواست فروشندگی ناموفق بود." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session?.userId) return NextResponse.json({ success: false, message: "برای ثبت درخواست وارد حساب کاربری شوید." }, { status: 401 });
    const body = await readLimitedJsonObject(request, 8 * 1024);
    if (!body) return NextResponse.json({ success: false, message: "اطلاعات درخواست معتبر نیست." }, { status: 400 });

    const storeName = typeof body.storeName === "string" ? body.storeName.trim() : "";
    const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    if (storeName.length < 2 || storeName.length > 80 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80 || description.length > 1000) {
      return NextResponse.json({ success: false, message: "نام فروشگاه، نشانی انگلیسی و توضیحات را بررسی کنید." }, { status: 400 });
    }

    const user = await prisma.user.findFirst({
      where: { id: session.userId, status: "ACTIVE" },
      select: { id: true },
    });
    if (!user) return NextResponse.json({ success: false, message: "حساب کاربری فعال نیست." }, { status: 403 });

    const existing = await prisma.sellerProfile.findUnique({
      where: { userId: session.userId },
      select: { id: true, status: true },
    });
    if (existing && existing.status !== "REJECTED") {
      return NextResponse.json({ success: false, message: existing.status === "APPROVED" ? "فروشگاه شما قبلاً تأیید شده است." : existing.status === "PENDING" ? "درخواست فروشندگی شما در انتظار بررسی است." : "امکان ثبت درخواست جدید برای این حساب وجود ندارد." }, { status: 409 });
    }

    const duplicate = await prisma.sellerProfile.findFirst({
      where: { slug, ...(existing ? { NOT: { id: existing.id } } : {}) },
      select: { id: true },
    });
    if (duplicate) return NextResponse.json({ success: false, message: "این نشانی فروشگاه قبلاً استفاده شده است." }, { status: 409 });

    const seller = existing
      ? await prisma.sellerProfile.update({
          where: { id: existing.id },
          data: { storeName, slug, description: description || null, status: "PENDING", rejectionReason: null, reviewedAt: null },
          select: { id: true, storeName: true, slug: true, description: true, status: true, createdAt: true },
        })
      : await prisma.sellerProfile.create({
          data: { userId: session.userId, storeName, slug, description: description || null, status: "PENDING" },
          select: { id: true, storeName: true, slug: true, description: true, status: true, createdAt: true },
        });

    return NextResponse.json({ success: true, message: "درخواست فروشندگی ثبت شد و پس از بررسی مدیریت نتیجه اعلام می‌شود.", seller }, { status: existing ? 200 : 201 });
  } catch (error) {
    console.error("SELLER_APPLICATION_POST:", error);
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      return NextResponse.json({ success: false, message: "این نشانی فروشگاه قبلاً استفاده شده است." }, { status: 409 });
    }
    return NextResponse.json({ success: false, message: "ثبت درخواست فروشندگی ناموفق بود." }, { status: 500 });
  }
}
