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

function hasRequiredAddressFields(
  data: AddressWriteData
): data is AddressWriteData & Required<Pick<AddressWriteData, "recipient" | "phone" | "province" | "city" | "addressLine">> {
  return Boolean(data.recipient && data.phone && data.province && data.city && data.addressLine);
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

    const addresses = await prisma.address.findMany({
      where: { userId: session.userId },
    });

    return NextResponse.json({ addresses }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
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

    const body = await readRequestBody(request);

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "اطلاعات ارسالی نامعتبر است." },
        { status: 400 }
      );
    }

    const data = cleanData(body);

    if (!hasRequiredAddressFields(data)) {
      return NextResponse.json(
        { error: "اطلاعات آدرس وارد نشده است." },
        { status: 400 }
      );
    }

    const makeDefault = data.isDefault === true;

    const address = await prisma.$transaction(async (tx) => {
      if (makeDefault) {
        await tx.address.updateMany({
          where: { userId: session.userId },
          data: { isDefault: false },
        });
      }

      return tx.address.create({
        data: {
          ...data,
          userId: session.userId,
          ...(makeDefault ? { isDefault: true } : {}),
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
