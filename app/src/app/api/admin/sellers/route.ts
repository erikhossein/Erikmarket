import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";

export async function GET() {
  try {
    await requirePermission("sellers.view");

    const sellers = await prisma.sellerProfile.findMany({
      include: {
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
      sellers
    });
  } catch (error) {
    console.error("ADMIN_SELLERS_GET:", error);
    return NextResponse.json(
      { success: false, message: "دریافت فروشندگان ناموفق بود" },
      { status: 403 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requirePermission("sellers.manage");
    const body = await request.json();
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
      const result = await tx.sellerProfile.update({
        where: { id: sellerId },
        data: {
          status: newStatus,
          rejectionReason: action === "REJECT" ? reason : null,
          reviewedAt: new Date()
        }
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

      return result;
    });

    return NextResponse.json({
      success: true,
      message: "وضعیت فروشنده به‌روزرسانی شد",
      seller: updated
    });
  } catch (error) {
    console.error("ADMIN_SELLERS_PATCH:", error);
    return NextResponse.json(
      { success: false, message: "تغییر وضعیت فروشنده انجام نشد" },
      { status: 400 }
    );
  }
}
