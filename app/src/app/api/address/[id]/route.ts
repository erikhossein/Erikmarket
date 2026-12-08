import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const model = Prisma.dmmf.datamodel.models.find(
  (item) => item.name === "Address"
);

const writableFields = model?.fields
  .filter(
    (field) =>
      field.kind === "scalar" &&
      !["id", "userId", "createdAt", "updatedAt"].includes(field.name)
  )
  .map((field) => field.name) ?? [];

function cleanData(body: Record<string, unknown>) {
  const data: Record<string, unknown> = {};

  for (const key of writableFields) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      data[key] = body[key];
    }
  }

  return data;
}

type Context = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: NextRequest, context: Context) {
  try {
    const session = await getSession();

    if (!session?.userId) {
      return NextResponse.json(
        { error: "لطفاً وارد حساب کاربری شوید." },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const body = await request.json();

    if (!id || !body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "درخواست نامعتبر است." },
        { status: 400 }
      );
    }

    const data = cleanData(body);

    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        { error: "اطلاعاتی برای ویرایش ارسال نشده است." },
        { status: 400 }
      );
    }

    const defaultField = writableFields.includes("isDefault");

    const address = await prisma.$transaction(async (tx) => {
      const existing = await (tx.address as any).findFirst({
        where: { id, userId: session.userId },
      });

      if (!existing) return null;

      if (defaultField && body.isDefault === true) {
        await (tx.address as any).updateMany({
          where: { userId: session.userId },
          data: { isDefault: false },
        });
      }

      return (tx.address as any).update({
        where: { id },
        data,
      });
    });

    if (!address) {
      return NextResponse.json(
        { error: "آدرس پیدا نشد." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      message: "آدرس با موفقیت ویرایش شد.",
      address,
    });
  } catch (error) {
    console.error("ADDRESS_PATCH_ERROR:", error);
    return NextResponse.json(
      { error: "ویرایش آدرس انجام نشد." },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: NextRequest, context: Context) {
  try {
    const session = await getSession();

    if (!session?.userId) {
      return NextResponse.json(
        { error: "لطفاً وارد حساب کاربری شوید." },
        { status: 401 }
      );
    }

    const { id } = await context.params;

    const existing = await (prisma.address as any).findFirst({
      where: { id, userId: session.userId },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "آدرس پیدا نشد." },
        { status: 404 }
      );
    }

    await (prisma.address as any).delete({
      where: { id },
    });

    return NextResponse.json({
      message: "آدرس با موفقیت حذف شد.",
    });
  } catch (error) {
    console.error("ADDRESS_DELETE_ERROR:", error);
    return NextResponse.json(
      { error: "حذف آدرس انجام نشد." },
      { status: 500 }
    );
  }
}
