import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getSession } from "@/lib/auth";

export async function GET() {
  try {
    await requirePermission("staff.view");

    const staff = await prisma.user.findMany({
      where: { role: "STAFF" },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        status: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" }
    });

    return NextResponse.json({ success: true, staff }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch {
    return NextResponse.json(
      { success: false, message: "دسترسی غیرمجاز" },
      { status: 403 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    await requirePermission("staff.manage");

    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { success: false, message: "دسترسی غیرمجاز" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const staffId = String(body.staffId || "");
    const action = String(body.action || "");

    if (!staffId || !["SUSPEND", "ACTIVATE"].includes(action)) {
      return NextResponse.json(
        { success: false, message: "اطلاعات نامعتبر است" },
        { status: 400 }
      );
    }

    const staff = await prisma.user.findUnique({
      where: { id: staffId },
      select: { id: true, role: true }
    });

    if (!staff || staff.role !== "STAFF") {
      return NextResponse.json(
        { success: false, message: "کارمند پیدا نشد" },
        { status: 404 }
      );
    }

    const updated = await prisma.user.update({
      where: { id: staffId },
      data: {
        status: action === "SUSPEND" ? "SUSPENDED" : "ACTIVE"
      },
      select: { id: true, name: true, status: true }
    });

    await prisma.adminLog.create({
      data: {
        actorId: session.userId,
        action: `STAFF_${action}`,
        targetType: "STAFF",
        targetId: staffId,
        details: {
          staffName: updated.name,
          status: updated.status
        }
      }
    });

    return NextResponse.json({
      success: true,
      message: "وضعیت کارمند بروزرسانی شد",
      staff: updated
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "عملیات ناموفق بود" },
      { status: 400 }
    );
  }
}
