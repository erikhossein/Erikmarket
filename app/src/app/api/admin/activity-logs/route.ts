import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  try {
    await requirePermission("staff.manage");

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search")?.trim() || "";
    const action = searchParams.get("action") || "";

    const logs = await prisma.adminLog.findMany({
      where: {
        ...(action ? { action } : {}),
        ...(search
          ? {
              OR: [
                { action: { contains: search, mode: "insensitive" } },
                { targetType: { contains: search, mode: "insensitive" } },
                { actor: { name: { contains: search, mode: "insensitive" } } },
                { actor: { email: { contains: search, mode: "insensitive" } } }
              ]
            }
          : {})
      },
      include: {
        actor: {
          select: { id: true, name: true, email: true, role: true }
        }
      },
      orderBy: { createdAt: "desc" },
      take: 200
    });

    return NextResponse.json({ success: true, logs });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "UNAUTHORIZED" ? 401 : 403;
    return NextResponse.json({ success: false }, { status });
  }
}
