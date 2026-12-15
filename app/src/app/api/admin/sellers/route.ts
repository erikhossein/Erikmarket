import { NextResponse } from "next/server";
import { readLimitedJsonObject } from "@/lib/read-limited-json.mjs";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getAdminApiErrorStatus } from "@/lib/admin-api-errors.mjs";
import { projectSellerDirectoryRecord } from "@/lib/seller-directory-view.mjs";


async function readRequestBody(request: Request): Promise<Record<string, unknown> | null> {
  return readLimitedJsonObject(request, 16 * 1024);
}
export async function GET() {
  try {
    await requirePermission("sellers.view");

    const sellers = await prisma.sellerProfile.findMany({
      // Seller-directory access is not financial access. Explicitly select
      // directory fields so bank account and payout identifiers never leak
      // through Prisma's default scalar-field selection.
      select: {
        id: true,
        storeName: true,
        slug: true,
        description: true,
        status: true,
        commissionRate: true,
        rejectionReason: true,
        createdAt: true,
        updatedAt: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            status: true,
            createdAt: true
          }
        },
        _count: {
          select: {
            products: true,
            orderItems: true,
            payouts: true
          }
        }
      },
      orderBy: { createdAt: "desc" },
      take: 500
    });

    return NextResponse.json({
      success: true,
      sellers: sellers.map(projectSellerDirectoryRecord)
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("ADMIN_SELLERS_GET:", error);
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json(
      { success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : "دریافت فروشندگان ناموفق بود" },
      { status }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requirePermission("sellers.manage");
    const body = await readRequestBody(request);
    if (!body) return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ success: false, message: "درخواست نامعتبر است" }, { status: 400 });

    const sellerId = String(body.sellerId || "");
    const action = String(body.action || "");
    const reason = String(body.reason || "").trim();

    if (!sellerId) {
      return NextResponse.json(
        { success: false, message: "شناسه فروشنده الزامی است" },
        { status: 400 }
      );
    }

    const seller = await prisma.sellerProfile.findUnique({
      where: { id: sellerId },
      select: {
        id: true,
        storeName: true,
        slug: true,
        description: true,
        status: true,
        userId: true,
        commissionRate: true
      }
    });

    if (!seller) {
      return NextResponse.json(
        { success: false, message: "فروشنده پیدا نشد" },
        { status: 404 }
      );
    }

    if (action === "UPDATE_PROFILE") {
      const storeName = typeof body.storeName === "string" ? body.storeName.trim() : "";
      const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
      const description = typeof body.description === "string" ? body.description.trim() : "";
      if (storeName.length < 2 || storeName.length > 80 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80 || description.length > 1000) {
        return NextResponse.json({ success: false, message: "نام فروشگاه، نشانی انگلیسی یا توضیحات نامعتبر است" }, { status: 400 });
      }
      const duplicate = await prisma.sellerProfile.findFirst({
        where: { slug, NOT: { id: sellerId } },
        select: { id: true }
      });
      if (duplicate) return NextResponse.json({ success: false, message: "این نشانی فروشگاه قبلاً استفاده شده است" }, { status: 409 });
      const updated = await prisma.$transaction(async tx => {
        const result = await tx.sellerProfile.update({
          where: { id: sellerId },
          data: { storeName, slug, description: description || null }
        });
        await tx.adminLog.create({
          data: {
            actorId: admin.id,
            action: "SELLER_PROFILE_UPDATED",
            targetType: "SellerProfile",
            targetId: sellerId,
            details: {
              previous: { storeName: seller.storeName, slug: seller.slug, description: seller.description },
              updated: { storeName, slug, description: description || null }
            }
          }
        });
        return result;
      });
      return NextResponse.json({ success: true, message: "اطلاعات فروشگاه ذخیره شد", seller: updated });
    }

    if (action === "UPDATE_COMMISSION") {
      const rate = Number(body.commissionRate);
      if (!Number.isFinite(rate) || rate < 0 || rate > 100 || Math.round(rate * 100) !== rate * 100) {
        return NextResponse.json({ success: false, message: "نرخ کمیسیون باید عددی بین صفر تا ۱۰۰ و حداکثر با دو رقم اعشار باشد" }, { status: 400 });
      }
      const updated = await prisma.$transaction(async tx => {
        const result = await tx.sellerProfile.update({
          where: { id: sellerId },
          data: { commissionRate: rate }
        });
        await tx.adminLog.create({
          data: {
            actorId: admin.id,
            action: "SELLER_COMMISSION_UPDATED",
            targetType: "SellerProfile",
            targetId: sellerId,
            details: { storeName: seller.storeName, previousRate: Number(seller.commissionRate), newRate: rate }
          }
        });
        return result;
      });
      return NextResponse.json({ success: true, message: "نرخ کمیسیون فروشنده به‌روزرسانی شد", seller: updated });
    }

    let newStatus: "APPROVED" | "REJECTED" | "SUSPENDED" | "PENDING";

    if (action === "APPROVE") {
      if (seller.status !== "PENDING") return NextResponse.json({ success: false, message: "فقط درخواست‌های در انتظار بررسی قابل تأیید هستند" }, { status: 409 });
      newStatus = "APPROVED";
    } else if (action === "REJECT") {
      if (seller.status !== "PENDING") return NextResponse.json({ success: false, message: "فقط درخواست‌های در انتظار بررسی قابل رد هستند" }, { status: 409 });
      if (!reason) {
        return NextResponse.json(
          { success: false, message: "دلیل رد درخواست الزامی است" },
          { status: 400 }
        );
      }
      newStatus = "REJECTED";
    } else if (action === "SUSPEND") {
      if (seller.status !== "APPROVED") return NextResponse.json({ success: false, message: "فقط فروشنده تأییدشده قابل تعلیق است" }, { status: 409 });
      newStatus = "SUSPENDED";
    } else if (action === "REACTIVATE") {
      if (seller.status !== "SUSPENDED" && seller.status !== "REJECTED") return NextResponse.json({ success: false, message: "وضعیت فعلی فروشنده قابل فعال‌سازی مجدد نیست" }, { status: 409 });
      newStatus = "APPROVED";
    } else {
      return NextResponse.json(
        { success: false, message: "عملیات نامعتبر است" },
        { status: 400 }
      );
    }

    const updated = await prisma.$transaction(async tx => {
      // Compare-and-set the state so concurrent reviews cannot overwrite
      // each other after both admins read the same previous status.
      const changed = await tx.sellerProfile.updateMany({
        where: { id: sellerId, status: seller.status },
        data: {
          status: newStatus,
          rejectionReason: action === "REJECT" ? reason : null,
          reviewedAt: new Date()
        }
      });
      if (changed.count !== 1) throw new Error("SELLER_STATUS_CONFLICT");

      await tx.user.updateMany({
        where: { id: seller.userId, role: { in: ["CUSTOMER", "SELLER"] } },
        data: { role: newStatus === "APPROVED" ? "SELLER" : "CUSTOMER" },
      });

      const result = await tx.sellerProfile.findUniqueOrThrow({
        where: { id: sellerId }
      });

      await tx.adminLog.create({
        data: {
          actorId: admin.id,
          action: `SELLER_${action}`,
          targetType: "SellerProfile",
          targetId: sellerId,
          details: {
            storeName: seller.storeName,
            previousStatus: seller.status,
            newStatus,
            reason: reason || null
          }
        }
      });

      await tx.notification.create({
        data: {
          userId: seller.userId,
          title: newStatus === "APPROVED" ? "درخواست فروشندگی تأیید شد" : newStatus === "REJECTED" ? "درخواست فروشندگی نیازمند اصلاح است" : newStatus === "SUSPENDED" ? "دسترسی فروشگاه تعلیق شد" : "وضعیت درخواست فروشندگی تغییر کرد",
          body: newStatus === "REJECTED" && reason ? "دلیل رد درخواست: " + reason : "وضعیت فروشگاه «" + seller.storeName + "» به‌روزرسانی شد.",
          href: newStatus === "APPROVED" ? "/account/seller" : "/account/seller-application",
        },
      });

      return result;
    });

    return NextResponse.json({
      success: true,
      message: "وضعیت فروشنده به‌روزرسانی شد",
      seller: updated
    });
  } catch (error) {
    console.error("ADMIN_SELLERS_PATCH:", error);
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json(
      { success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : status === 404 ? "فروشنده پیدا نشد" : status === 409 ? "تغییرات فروشنده با داده‌های موجود تداخل دارد" : "تغییر وضعیت فروشنده ناموفق بود" },
      { status }
    );
  }
}
