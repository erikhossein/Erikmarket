import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";

const transitions: Record<string, string[]> = {
  PENDING: ["APPROVED", "REJECTED"],
  APPROVED: ["RECEIVED"],
  REJECTED: [],
  RECEIVED: [],
  REFUNDED: [],
};

export async function GET() {
  try {
    await requirePermission("orders.view");
    const requests = await prisma.returnRequest.findMany({
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        order: { select: { id: true, orderNumber: true, status: true, totalAmount: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 300,
    });
    return NextResponse.json({ success: true, returnRequests: requests });
  } catch (error) {
    console.error("ADMIN_RETURN_REQUESTS_GET:", error);
    return NextResponse.json({ success: false, message: "دسترسی غیرمجاز یا دریافت درخواست‌ها ناموفق بود" }, { status: 403 });
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requirePermission("orders.manage");
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ success: false, message: "بدنه درخواست معتبر نیست" }, { status: 400 });
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ success: false, message: "اطلاعات درخواست نامعتبر است" }, { status: 400 });
    }

    const data = body as Record<string, unknown>;
    const id = typeof data.id === "string" ? data.id.trim() : "";
    const status = typeof data.status === "string" ? data.status : "";
    const adminNote = typeof data.adminNote === "string" ? data.adminNote.trim() : undefined;
    if (!id || !["APPROVED", "REJECTED", "RECEIVED"].includes(status) ||
        (adminNote !== undefined && adminNote.length > 1000)) {
      return NextResponse.json({ success: false, message: "شناسه، وضعیت یا یادداشت مدیر معتبر نیست" }, { status: 400 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const current = await tx.returnRequest.findUnique({ where: { id } });
      if (!current) throw new Error("RETURN_REQUEST_NOT_FOUND");
      if (!(transitions[current.status] || []).includes(status)) {
        throw new Error("INVALID_RETURN_TRANSITION");
      }

      const changed = await tx.returnRequest.updateMany({
        where: { id, status: current.status },
        data: {
          status: status as "APPROVED" | "REJECTED" | "RECEIVED",
          ...(adminNote !== undefined ? { adminNote: adminNote || null } : {}),
        },
      });
      if (changed.count !== 1) throw new Error("INVALID_RETURN_TRANSITION");

      const result = await tx.returnRequest.findUniqueOrThrow({
        where: { id },
        include: { order: { select: { id: true, orderNumber: true } }, user: { select: { id: true, name: true } } },
      });
      await tx.adminLog.create({
        data: {
          actorId: admin.id,
          action: "RETURN_REQUEST_STATUS_CHANGED",
          targetType: "ReturnRequest",
          targetId: id,
          details: {
            orderNumber: result.order.orderNumber,
            previousStatus: current.status,
            newStatus: status,
            adminNote: adminNote ?? null,
            performedAt: new Date().toISOString(),
          },
        },
      });
      return result;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({ success: true, message: "وضعیت درخواست مرجوعی به‌روزرسانی شد", returnRequest: updated });
  } catch (error) {
    if (error instanceof Error && error.message === "RETURN_REQUEST_NOT_FOUND") {
      return NextResponse.json({ success: false, message: "درخواست مرجوعی پیدا نشد" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "INVALID_RETURN_TRANSITION") {
      return NextResponse.json({ success: false, message: "این تغییر وضعیت مجاز نیست" }, { status: 409 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json({ success: false, message: "درخواست هم‌زمان تغییر کرده است؛ دوباره تلاش کنید" }, { status: 409 });
    }
    console.error("ADMIN_RETURN_REQUESTS_PATCH:", error);
    return NextResponse.json({ success: false, message: "تغییر وضعیت درخواست مرجوعی انجام نشد" }, { status: 400 });
  }
}
