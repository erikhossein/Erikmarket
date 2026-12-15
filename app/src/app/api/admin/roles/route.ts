import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getUserPermissions, requirePermission } from "@/lib/permissions";
import { getSession } from "@/lib/auth";


async function readRequestBody(request: Request): Promise<any | null> {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > 16 * 1024) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value as any : null;
  } catch { return null; }
}
const catalog = [
  ["dashboard.view", "مشاهده داشبورد"],
  ["products.view", "مشاهده محصولات"],
  ["products.manage", "مدیریت محصولات"],
  ["products.approve", "تأیید محصولات"],
  ["sellers.view", "مشاهده فروشندگان"],
  ["sellers.manage", "مدیریت فروشندگان"],
  ["customers.view", "مشاهده مشتریان"],
  ["customers.manage", "مدیریت مشتریان"],
  ["orders.view", "مشاهده سفارش‌ها"],
  ["orders.manage", "مدیریت سفارش‌ها"],
  ["finance.view", "مشاهده امور مالی"],
  ["finance.manage", "مدیریت امور مالی"],
  ["content.view", "مشاهده محتوا، بنرها و رسانه‌ها"],
  ["staff.view", "مشاهده کارکنان"],
  ["staff.manage", "مدیریت کارکنان و نقش‌ها"],
  ["content.manage", "مدیریت محتوا و سئو"],
  ["appearance.manage", "مدیریت ظاهر سایت"],
  ["settings.manage", "مدیریت تنظیمات سایت"]
];


async function logRoleAction(
  actorId: string,
  action: string,
  targetType: string,
  targetId: string,
  details: Prisma.InputJsonValue
) {
  await prisma.adminLog.create({
    data: { actorId, action, targetType, targetId, details }
  });
}

export async function GET() {
  try {
    await requirePermission("staff.manage");

    await Promise.all(catalog.map(([key, description]) =>
      prisma.permission.upsert({
        where: { key },
        update: { description },
        create: { key, description }
      })
    ));

    const [roles, permissions, staff] = await Promise.all([
      prisma.staffRole.findMany({
        include: {
          permissions: { include: { permission: true } },
          users: {
            include: {
              user: {
                select: { id: true, name: true, email: true, status: true }
              }
            }
          }
        },
        orderBy: { name: "asc" }
      }),
      prisma.permission.findMany({ orderBy: { key: "asc" } }),
      prisma.user.findMany({
        where: { role: "STAFF" },
        select: { id: true, name: true, email: true, status: true },
        orderBy: { name: "asc" }
      })
    ]);

    return NextResponse.json({
      success: true, roles, permissions, staff
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "دسترسی غیرمجاز" },
      { status: 403 }
    );
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("staff.manage");
    const access = await getUserPermissions();
    const session = await getSession();
    if (!session) throw new Error("UNAUTHORIZED");
    const body = await readRequestBody(request);
    if (!body) return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    const action = String(body.action || "");

    if (action === "CREATE_ROLE") {
      const name = String(body.name || "").trim();
      if (!name || name.length > 60) {
        return NextResponse.json({ success: false, message: "نام نقش نامعتبر است" }, { status: 400 });
      }

      const role = await prisma.staffRole.create({
        data: {
          name,
          description: String(body.description || "").trim() || null
        }
      });

      await logRoleAction(session.userId, "ROLE_CREATED", "STAFF_ROLE", role.id, { name: role.name });
      return NextResponse.json({ success: true, role });
    }

    if (action === "UPDATE_ROLE") {
      const roleId = String(body.roleId || "");
      const name = String(body.name || "").trim();

      if (!roleId || !name || name.length > 60) {
        return NextResponse.json({ success: false, message: "اطلاعات نقش نامعتبر است" }, { status: 400 });
      }

      const role = await prisma.staffRole.update({
        where: { id: roleId },
        data: {
          name,
          description: String(body.description || "").trim() || null
        }
      });

      await logRoleAction(session.userId, "ROLE_UPDATED", "STAFF_ROLE", role.id, { name: role.name });
      return NextResponse.json({ success: true, role });
    }

    if (action === "DELETE_ROLE") {
      const roleId = String(body.roleId || "");
      if (!roleId) {
        return NextResponse.json({ success: false, message: "شناسه نقش لازم است" }, { status: 400 });
      }

      await prisma.$transaction([
        prisma.userStaffRole.deleteMany({ where: { roleId } }),
        prisma.staffRolePermission.deleteMany({ where: { roleId } }),
        prisma.staffRole.delete({ where: { id: roleId } })
      ]);

      await logRoleAction(session.userId, "ROLE_DELETED", "STAFF_ROLE", roleId, {});
      return NextResponse.json({ success: true });
    }

    if (action === "SAVE_PERMISSIONS") {
      const roleId = String(body.roleId || "");
      const restrictedKeys = new Set(["staff.manage", "settings.manage"]);
      const keys = Array.isArray(body.permissionKeys)
        ? body.permissionKeys.filter((key: unknown) =>
            typeof key === "string" &&
            catalog.some(item => item[0] === key) &&
            (access.isSuperAdmin || !restrictedKeys.has(key))
          )
        : [];

      if (!access.isSuperAdmin && Array.isArray(body.permissionKeys) &&
          body.permissionKeys.some((key: unknown) => typeof key === "string" && restrictedKeys.has(key))) {
        return NextResponse.json({ success: false, message: "اعطای دسترسی‌های حساس فقط توسط سوپر ادمین مجاز است" }, { status: 403 });
      }

      if (!roleId) {
        return NextResponse.json({ success: false, message: "شناسه نقش لازم است" }, { status: 400 });
      }

      const permissions = await prisma.permission.findMany({
        where: { key: { in: keys } },
        select: { id: true }
      });

      await prisma.$transaction([
        prisma.staffRolePermission.deleteMany({ where: { roleId } }),
        prisma.staffRolePermission.createMany({
          data: permissions.map(permission => ({
            roleId,
            permissionId: permission.id
          }))
        })
      ]);

      await logRoleAction(session.userId, "ROLE_PERMISSIONS_UPDATED", "STAFF_ROLE", roleId, {
        permissionKeys: keys
      });
      return NextResponse.json({ success: true });
    }

    if (action === "ASSIGN_ROLE" || action === "REMOVE_ROLE") {
      const userId = String(body.userId || "");
      const roleId = String(body.roleId || "");

      if (!access.isSuperAdmin && userId === session.userId) {
        return NextResponse.json({ success: false, message: "تغییر نقش حساب کاربری خودتان مجاز نیست" }, { status: 403 });
      }

      const staff = await prisma.user.findFirst({
        where: { id: userId, role: "STAFF" },
        select: { id: true }
      });

      if (!staff || !roleId) {
        return NextResponse.json({ success: false, message: "کارمند یا نقش معتبر نیست" }, { status: 404 });
      }

      if (action === "ASSIGN_ROLE") {
        await prisma.userStaffRole.upsert({
          where: { userId_roleId: { userId, roleId } },
          update: {},
          create: { userId, roleId }
        });
      } else {
        await prisma.userStaffRole.deleteMany({
          where: { userId, roleId }
        });
      }

      await logRoleAction(
        session.userId,
        action === "ASSIGN_ROLE" ? "ROLE_ASSIGNED" : "ROLE_REMOVED",
        "STAFF",
        userId,
        { roleId }
      );
      return NextResponse.json({ success: true });
    }

    return NextResponse.json(
      { success: false, message: "عملیات ناشناخته است" },
      { status: 400 }
    );
  } catch (error) {
    console.error("ROLE API ERROR:", error);
    return NextResponse.json(
      { success: false, message: "عملیات انجام نشد؛ اطلاعات را بررسی کن" },
      { status: 400 }
    );
  }
}
