import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const name = String(body.name ?? "").trim();
    const email = body.email
      ? String(body.email).trim().toLowerCase()
      : null;
    const phone = body.phone
      ? String(body.phone).trim()
      : null;
    const password = String(body.password ?? "");

    if (!name || (!email && !phone) || password.length < 10) {
      return NextResponse.json(
        { error: "اطلاعات ثبت‌نام معتبر نیست." },
        { status: 400 }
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
    console.error("REGISTER_ERROR:", error);

    return NextResponse.json(
      { error: "ثبت‌نام انجام نشد. خطای سرور رخ داده است." },
      { status: 500 }
    );
  }
}
