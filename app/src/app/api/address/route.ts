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

export async function GET() {
  try {
    const session = await getSession();

    if (!session?.userId) {
      return NextResponse.json(
        { error: "لطفاً وارد حساب کاربری شوید." },
        { status: 401 }
      );
    }

    const addresses = await (prisma.address as any).findMany({
      where: { userId: session.userId },
    });

    return NextResponse.json({ addresses });
  } catch (error) {
    console.error("ADDRESS_GET_ERROR:", error);
    return NextResponse.json(
      { error: "خطا در دریافت آدرس‌ها" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSession();

    if (!session?.userId) {
      return NextResponse.json(
        { error: "لطفاً وارد حساب کاربری شوید." },
        { status: 401 }
      );
    }

    const body = await request.json();

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "اطلاعات ارسالی نامعتبر است." },
        { status: 400 }
      );
    }

    const data = cleanData(body);

    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        { error: "اطلاعات آدرس وارد نشده است." },
        { status: 400 }
      );
    }

    const defaultField = writableFields.includes("isDefault");
    const makeDefault = defaultField && body.isDefault === true;

    const address = await prisma.$transaction(async (tx) => {
      if (makeDefault) {
        await (tx.address as any).updateMany({
          where: { userId: session.userId },
          data: { isDefault: false },
        });
      }

      return (tx.address as any).create({
        data: {
          ...data,
          userId: session.userId,
          ...(defaultField && makeDefault ? { isDefault: true } : {}),
        },
      });
    });

    return NextResponse.json(
      { message: "آدرس با موفقیت ثبت شد.", address },
      { status: 201 }
    );
  } catch (error) {
    console.error("ADDRESS_POST_ERROR:", error);
    return NextResponse.json(
      { error: "ثبت آدرس انجام نشد. اطلاعات ارسالی را بررسی کنید." },
      { status: 500 }
    );
  }
}
