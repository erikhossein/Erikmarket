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
        [{ scope: "register-ip", value: clientIp, limit: 10 }],
        60 * 60 * 1000,
      );
      if (!ipLimit.allowed) {
        return NextResponse.json(
          { error: "تعداد درخواست‌های ثبت‌نام بیش از حد مجاز است. یک ساعت دیگر دوباره تلاش کنید." },
          { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) } },
        );
      }
    }

    const body = await readLimitedJsonObject(request, 16 * 1024);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "فرمت اطلاعات ثبت‌نام معتبر نیست." },
        { status: 400 }
      );
    }

    const input = body as Record<string, unknown>;

    const name = String(input.name ?? "").trim();
    const email = input.email
      ? String(input.email).trim().toLowerCase()
      : null;
    const phone = input.phone
      ? String(input.phone).trim()
      : null;
    const password = String(input.password ?? "");

    const passwordBytes = Buffer.byteLength(password, "utf8");
    const validEmail = !email || (
      email.length <= 254 &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    );
    const validPhone = !phone || /^[+0-9()\-\s]{8,20}$/.test(phone);

    if (
      !name ||
      name.length > 100 ||
      (!email && !phone) ||
      !validEmail ||
      !validPhone ||
      password.length < 10 ||
      passwordBytes > 72
    ) {
      return NextResponse.json(
        { error: "اطلاعات ثبت‌نام معتبر نیست. رمز عبور باید حداقل ۱۰ نویسه و حداکثر ۷۲ بایت باشد." },
        { status: 400 }
      );
    }

    const identityBuckets = [
      ...(email ? [{ scope: "register-email", value: email, limit: 3 }] : []),
      ...(phone ? [{ scope: "register-phone", value: phone, limit: 3 }] : []),
    ];
    const identityLimit = await consumeAuthRateLimit(request, identityBuckets, 60 * 60 * 1000);
    if (!identityLimit.allowed) {
      return NextResponse.json(
        { error: "برای این ایمیل یا شماره همراه، درخواست ثبت‌نام بیش از حد مجاز است." },
        { status: 429, headers: { "Retry-After": String(identityLimit.retryAfterSeconds) } },
      );
    }

    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [
          ...(email ? [{ email }] : []),
          ...(phone ? [{ phone }] : []),
        ],
      },
    });

    if (existingUser) {
      return NextResponse.json(
        { error: "این ایمیل یا شماره تلفن قبلاً ثبت شده است." },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await prisma.user.create({
      data: {
        name,
        email,
        phone,
        passwordHash,
        role: "CUSTOMER",
      },
      select: {
        id: true,
        name: true,
        role: true,
      },
    });

    await createSession(user);

    return NextResponse.json(
      { message: "ثبت‌نام با موفقیت انجام شد.", user },
      { status: 201 }
    );
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "این ایمیل یا شماره تلفن قبلاً ثبت شده است." },
        { status: 409 }
      );
    }

    console.error("REGISTER_ERROR:", error);

    return NextResponse.json(
      { error: "ثبت‌نام انجام نشد. خطای سرور رخ داده است." },
      { status: 500 }
    );
  }
}
