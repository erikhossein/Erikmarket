import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function requireSuperAdmin() {
  const session = await getSession();

  if (!session?.userId) {
    redirect("/login");
  }

  const configuredEmail = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();

  if (!configuredEmail) {
    throw new Error("SUPER_ADMIN_EMAIL is not configured");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      name: true,
      email: true,
      status: true,
    },
  });

  if (
    !user ||
    user.status !== "ACTIVE" ||
    !user.email ||
    user.email.toLowerCase() !== configuredEmail
  ) {
    redirect("/account");
  }

  return user;
}
