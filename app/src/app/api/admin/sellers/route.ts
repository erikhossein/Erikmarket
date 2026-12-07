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
        userId: true
      }
    });

    if (!seller) {
      return NextResponse.json(
        { success: false, message: "فروشنده پیدا نشد" },
        { status: 404 }
      );
    }

    let newStatus: "APPROVED" | "REJECTED" | "SUSPENDED" | "PENDING";

    if (action === "APPROVE") {
      newStatus = "APPROVED";
    } else if (action === "REJECT") {
      if (!reason) {
        return NextResponse.json(
          { success: false, message: "دلیل رد درخواست الزامی است" },
          { status: 400 }
        );
      }
      newStatus = "REJECTED";
    } else if (action === "SUSPEND") {
      newStatus = "SUSPENDED";
    } else if (action === "REACTIVATE") {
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
