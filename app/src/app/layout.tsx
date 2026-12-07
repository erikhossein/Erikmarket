import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { connection } from "next/server";
import { Geist, Geist_Mono } from "next/font/google";
import { prisma } from "@/lib/prisma";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const appearance = await prisma.siteAppearance.findUnique({
    where: { id: "main" },
  }).catch(() => null);

  return {
    title: appearance?.siteName || "Erikmarket",
    description: "فروشگاه آنلاین آرایشی، کفش و پوشاک",
    icons: appearance?.faviconUrl ? { icon: appearance.faviconUrl } : undefined,
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  await connection();

  const appearance = await prisma.siteAppearance.findUnique({
    where: { id: "main" },
  }).catch(() => null);

  const style = {
    "--site-primary": appearance?.primaryColor || "#111827",
    "--site-secondary": appearance?.secondaryColor || "#ffffff",
    "--site-accent": appearance?.accentColor || "#e11d48",
    "--site-font-family": appearance?.fontFamily || "Vazirmatn",
  } as CSSProperties;

  return (
    <html lang="fa" dir="rtl"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      style={style}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
