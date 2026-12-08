import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";


async function readRequestBody(request: Request): Promise<any | null> {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > 16 * 1024) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value as any : null;
  } catch { return null; }
}
type AddressWriteData = {
  title?: string | null;
  recipient?: string;
  phone?: string;
  province?: string;
  city?: string;
  postalCode?: string | null;
  addressLine?: string;
  isDefault?: boolean;
};

function cleanData(body: Record<string, unknown>): AddressWriteData {
  const data: AddressWriteData = {};
  if (typeof body.title === "string" || body.title === null) data.title = body.title;
  if (typeof body.recipient === "string") data.recipient = body.recipient;
  if (typeof body.phone === "string") data.phone = body.phone;
  if (typeof body.province === "string") data.province = body.province;
  if (typeof body.city === "string") data.city = body.city;
  if (typeof body.postalCode === "string" || body.postalCode === null) data.postalCode = body.postalCode;
  if (typeof body.addressLine === "string") data.addressLine = body.addressLine;
  if (typeof body.isDefault === "boolean") data.isDefault = body.isDefault;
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
    const body = await readRequestBody(request);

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

    const defaultField = true;

    const address = await prisma.$transaction(async (tx) => {
      const existing = await tx.address.findFirst({
        where: { id, userId: session.userId },
      });

      if (!existing) return null;

      if (defaultField && body.isDefault === true) {
        await tx.address.updateMany({
          where: { userId: session.userId },
          data: { isDefault: false },
        });
      }

      return tx.address.update({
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

    const existing = await prisma.address.findFirst({
      where: { id, userId: session.userId },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "آدرس پیدا نشد." },
        { status: 404 }
      );
    }

    await prisma.address.delete({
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
