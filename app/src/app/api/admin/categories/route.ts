import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";

export async function GET() {
  try {
    await requirePermission("products.view");

    const categories = await prisma.category.findMany({
      include: {
        children: { orderBy: { sortOrder: "asc" } },
        attributes: { orderBy: { sortOrder: "asc" } },
        _count: { select: { products: true } }
      },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }]
    });

    return NextResponse.json({ categories });
  } catch {
    return NextResponse.json({ error: "دسترسی غیرمجاز" }, { status: 403 });
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("products.manage");
    const body = await request.json();

    if (body.action === "CREATE_ATTRIBUTE") {
      const attribute = await prisma.categoryAttribute.create({
        data: {
          categoryId: body.categoryId,
          name: body.name,
          slug: body.slug,
          type: body.type || "TEXT",
          isRequired: !!body.isRequired,
          options: body.options || undefined,
          sortOrder: Number(body.sortOrder || 0)
        }
      });
      return NextResponse.json({ attribute });
    }

    const category = await prisma.category.create({
      data: {
        name: body.name,
        slug: body.slug,
        parentId: body.parentId || null,
        image: body.image || null,
        sortOrder: Number(body.sortOrder || 0),
        isActive: body.isActive !== false
      }
    });

    return NextResponse.json({ category });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.code === "P2002" ? "این نامک قبلاً ثبت شده است" : "ثبت انجام نشد" },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    await requirePermission("products.manage");
    const body = await request.json();

    if (body.action === "UPDATE_ATTRIBUTE") {
      const attribute = await prisma.categoryAttribute.update({
        where: { id: body.id },
        data: {
          name: body.name,
          slug: body.slug,
          type: body.type,
          isRequired: body.isRequired,
          options: body.options,
          sortOrder: body.sortOrder
        }
      });
      return NextResponse.json({ attribute });
    }

    if (body.action === "TOGGLE_ATTRIBUTE") {
  const attribute = await prisma.categoryAttribute.update({
    where: { id: body.id },
    data: { isActive: Boolean(body.isActive) }
  });
  return NextResponse.json({ attribute });
}

    const category = await prisma.category.update({
      where: { id: body.id },
      data: {
        name: body.name,
        slug: body.slug,
        parentId: body.parentId || null,
        image: body.image || null,
        sortOrder: Number(body.sortOrder || 0),
        isActive: body.isActive
      }
    });

    return NextResponse.json({ category });
  } catch {
    return NextResponse.json({ error: "ویرایش انجام نشد" }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  try {
    await requirePermission("products.manage");
    const body = await request.json();

    if (body.type === "ATTRIBUTE") {
      await prisma.categoryAttribute.delete({ where: { id: body.id } });
      return NextResponse.json({ success: true });
    }

    const [children, products] = await Promise.all([
      prisma.category.count({ where: { parentId: body.id } }),
      prisma.product.count({ where: { categoryId: body.id } })
    ]);

    if (children || products) {
      return NextResponse.json(
        { error: "ابتدا زیر‌دسته‌ها و محصولات این دسته را منتقل یا حذف کنید" },
        { status: 409 }
      );
    }

    await prisma.category.delete({ where: { id: body.id } });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "حذف انجام نشد" }, { status: 400 });
  }
}
