import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > 16 * 1024) {
      return NextResponse.json(
        { error: "حجم درخواست بیش از حد مجاز است." },
        { status: 413 }
      );
    }

    let body: unknown;
    try {
      body = JSON.parse(rawBody);
    } catch {
      body = null;
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "فرمت اطلاعات ورود معتبر نیست." },
        { status: 400 }
      );
    }

    const input = body as Record<string, unknown>;

    const identifier = String(input.identifier ?? "").trim().toLowerCase();
    const password = String(input.password ?? "");

    if (
      !identifier ||
      identifier.length > 254 ||
      !password ||
      Buffer.byteLength(password, "utf8") > 72
    ) {
      return NextResponse.json(
        { error: "اطلاعات ورود معتبر نیست." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: identifier },
          { phone: identifier },
        ],
      },
      include: {
        sellerProfile: true,
      },
    });

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return NextResponse.json(
        { error: "اطلاعات ورود صحیح نیست." },
        { status: 401 }
      );
    }

    if (user.status !== "ACTIVE") {
      return NextResponse.json(
        { error: "حساب کاربری فعال نیست." },
        { status: 403 }
      );
    }

    if (
      user.role === "SELLER" &&
      user.sellerProfile?.status !== "APPROVED"
    ) {
      return NextResponse.json(
        { error: "حساب فروشندگی هنوز تأیید نشده است." },
        { status: 403 }
      );
    }

    await createSession({
      id: user.id,
      role: user.role,
    });

    return NextResponse.json({
      message: "ورود موفقیت‌آمیز بود.",
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("LOGIN_ERROR:", error);

    return NextResponse.json(
      { error: "خطا در ورود به حساب کاربری." },
      { status: 500 }
    );
  }
}
