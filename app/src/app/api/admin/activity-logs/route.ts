import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

const PAGE_SIZE = 50;
const MAX_PAGE = 10_000;

export async function GET(request: Request) {
  try {
    await requirePermission("staff.manage");

    const { searchParams } = new URL(request.url);
    const search = (searchParams.get("search") || "").trim().slice(0, 120);
    const action = (searchParams.get("action") || "").trim().slice(0, 80);
    const pageValue = Number(searchParams.get("page") || "1");
    const page = Number.isSafeInteger(pageValue)
      ? Math.min(Math.max(pageValue, 1), MAX_PAGE)
      : 1;
    const fromValue = searchParams.get("from");
    const toValue = searchParams.get("to");
    const from = fromValue ? new Date(fromValue) : null;
    const to = toValue ? new Date(toValue) : null;

    if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime()))) {
      return NextResponse.json(
        { success: false, message: "بازه زمانی نامعتبر است" },
        { status: 400 }
      );
    }
    if (from && to && from > to) {
      return NextResponse.json(
        { success: false, message: "تاریخ شروع نباید بعد از تاریخ پایان باشد" },
        { status: 400 }
      );
    }

    const where = {
      ...(action ? { action } : {}),
      ...((from || to) ? {
        createdAt: {
          ...(from ? { gte: from } : {}),
          ...(to ? { lte: to } : {}),
        },
      } : {}),
      ...(search
        ? {
            OR: [
              { action: { contains: search, mode: "insensitive" as const } },
              { targetType: { contains: search, mode: "insensitive" as const } },
              { targetId: { contains: search, mode: "insensitive" as const } },
              { actor: { name: { contains: search, mode: "insensitive" as const } } },
              { actor: { email: { contains: search, mode: "insensitive" as const } } },
            ],
          }
        : {}),
    };

    const [total, logs] = await prisma.$transaction([
      prisma.adminLog.count({ where }),
      prisma.adminLog.findMany({
        where,
        include: {
          actor: {
            select: { id: true, name: true, email: true, role: true },
          },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
    ]);

    return NextResponse.json({
      success: true,
      logs,
      pagination: {
        page,
        pageSize: PAGE_SIZE,
        total,
        totalPages: Math.ceil(total / PAGE_SIZE),
      },
    }, {
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "UNAUTHORIZED" ? 401 : 403;
    return NextResponse.json(
      { success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : "دسترسی غیرمجاز" },
      { status }
    );
  }
}
