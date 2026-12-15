import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/auth";
import { readLimitedJsonObject } from "@/lib/read-limited-json.mjs";
import { consumeAuthRateLimit, getRateLimitClientIp } from "@/lib/auth-rate-limit";

export async function POST(request: Request) {
  try {
    const clientIp = getRateLimitClientIp(request);
    if (clientIp) {
      const ipLimit = await consumeAuthRateLimit(
        request,
        [{ scope: "login-ip", value: clientIp, limit: 30 }],
        15 * 60 * 1000,
      );
      if (!ipLimit.allowed) {
        return NextResponse.json(
          { error: "تعداد تلاش‌های ورود بیش از حد مجاز است. کمی بعد دوباره تلاش کنید." },
          { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) } },
        );
      }
    }

    const body = await readLimitedJsonObject(request, 16 * 1024);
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

    const identityLimit = await consumeAuthRateLimit(
      request,
      [{ scope: "login-identity", value: identifier, limit: 8 }],
      15 * 60 * 1000,
    );
    if (!identityLimit.allowed) {
      return NextResponse.json(
        { error: "تعداد تلاش برای این حساب بیش از حد مجاز است. کمی بعد دوباره تلاش کنید." },
        { status: 429, headers: { "Retry-After": String(identityLimit.retryAfterSeconds) } },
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
