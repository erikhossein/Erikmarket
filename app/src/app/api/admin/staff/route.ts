import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getAdminApiErrorStatus } from "@/lib/admin-api-errors.mjs";
import { getSession } from "@/lib/auth";
import { canChangeStaffStatus } from "@/lib/role-security.mjs";


async function readRequestBody(request: Request): Promise<any | null> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 16 * 1024) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  try {
    const raw = Buffer.concat(chunks).toString("utf8");
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value as any : null;
  } catch { return null; }
}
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
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json(
      { success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : "دریافت فهرست کارکنان ناموفق بود" },
      { status }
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

    const body = await readRequestBody(request);
    if (!body) return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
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

    if (!canChangeStaffStatus({ actorId: session.userId, targetId: staffId, action })) {
      return NextResponse.json(
        { success: false, message: "تعلیق حساب کاربری خودتان مجاز نیست" },
        { status: 403 }
      );
    }

    const updated = await prisma.$transaction(async tx => {
      const changed = await tx.user.update({
        where: { id: staffId },
        data: {
          status: action === "SUSPEND" ? "SUSPENDED" : "ACTIVE"
        },
        select: { id: true, name: true, status: true }
      });
      await tx.adminLog.create({
        data: {
          actorId: session.userId,
          action: `STAFF_${action}`,
          targetType: "STAFF",
          targetId: staffId,
          details: {
            staffName: changed.name,
            status: changed.status
          }
        }
      });
      return changed;
    });

    return NextResponse.json({
      success: true,
      message: "وضعیت کارمند بروزرسانی شد",
      staff: updated
    });
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json(
      { success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "اجازه مدیریت کارکنان را ندارید" : status === 404 ? "کارمند پیدا نشد" : "عملیات کارکنان ناموفق بود" },
      { status }
    );
  }
}
