import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getAdminApiErrorStatus } from "@/lib/admin-api-errors.mjs";


async function readRequestBody(request: Request): Promise<any | null> {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > 16 * 1024) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value as any : null;
  } catch { return null; }
}
export async function GET(request: Request) {
  try {
    await requirePermission("customers.view");

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const search = searchParams.get("search")?.trim() || "";

    const where: any = {
      role: "CUSTOMER"
    };

    if (["ACTIVE", "SUSPENDED", "PENDING"].includes(status || "")) {
      where.status = status;
    }

    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { phone: { contains: search, mode: "insensitive" } }
      ];
    }

    const customers = await prisma.user.findMany({
      where,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        createdAt: true,
        _count: {
          select: {
            orders: true,
            addresses: true,
            favorites: true
          }
        }
      },
      orderBy: { createdAt: "desc" },
      take: 500
    });

    return NextResponse.json({
      success: true,
      customers
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("ADMIN_CUSTOMERS_GET:", error);
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json(
      { success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : "دریافت مشتریان ناموفق بود" },
      { status }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requirePermission("customers.manage");
    const body = await readRequestBody(request);
    if (!body) return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });

    const customerId = String(body.customerId || "");
    const action = String(body.action || "");

    if (!customerId || !["SUSPEND", "ACTIVATE"].includes(action)) {
      return NextResponse.json(
        { success: false, message: "اطلاعات عملیات معتبر نیست" },
        { status: 400 }
      );
    }

    const customer = await prisma.user.findUnique({
      where: { id: customerId },
      select: {
        id: true,
        name: true,
        role: true,
        status: true
      }
    });

    if (!customer || customer.role !== "CUSTOMER") {
      return NextResponse.json(
        { success: false, message: "مشتری پیدا نشد" },
        { status: 404 }
      );
    }

    if (customer.status === "PENDING" && action === "ACTIVATE") {
      // فعال‌سازی حساب در انتظار تأیید مجاز است.
    }

    const newStatus = action === "SUSPEND" ? "SUSPENDED" : "ACTIVE";

    const updated = await prisma.$transaction(async tx => {
      const result = await tx.user.update({
        where: { id: customerId },
        data: { status: newStatus }
      });

      await tx.adminLog.create({
        data: {
          actorId: admin.id,
          action: `CUSTOMER_${action}`,
          targetType: "User",
          targetId: customerId,
          details: {
            customerName: customer.name,
            previousStatus: customer.status,
            newStatus
          }
        }
      });

      return result;
    });

    return NextResponse.json({
      success: true,
      message: action === "SUSPEND"
        ? "حساب مشتری مسدود شد"
        : "حساب مشتری فعال شد",
      customer: {
        id: updated.id,
        status: updated.status
      }
    });
  } catch (error) {
    console.error("ADMIN_CUSTOMERS_PATCH:", error);
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json(
      { success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : status === 404 ? "مشتری پیدا نشد" : "تغییر وضعیت مشتری ناموفق بود" },
      { status }
    );
  }
}
