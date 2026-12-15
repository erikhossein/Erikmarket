import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";
import { connection } from "next/server";
import { Geist_Mono, Vazirmatn } from "next/font/google";
import { prisma } from "@/lib/prisma";
import "./globals.css";

const vazirmatn = Vazirmatn({ variable: "--font-vazirmatn", subsets: ["arabic", "latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  await connection();

  const appearance = await prisma.siteAppearance.findUnique({
    where: { id: "main" },
  }).catch(() => null);

  const siteName = appearance?.siteName || "Eriksport";
  const description =
    "خرید آنلاین محصولات آرایشی و بهداشتی، کفش و پوشاک از فروشگاه Eriksport.";

  return {
    metadataBase: new URL("https://erikmarket.ir"),
    title: {
      default: siteName,
      template: `%s | ${siteName}`,
    },
    description,
    applicationName: siteName,
    openGraph: {
      type: "website",
      locale: "fa_IR",
      url: "https://erikmarket.ir",
      siteName,
      title: siteName,
      description,
    },
    twitter: {
      card: "summary_large_image",
      title: siteName,
      description,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
    icons: { icon: appearance?.faviconUrl || "/icon.svg" },
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection();

  const appearance = await prisma.siteAppearance.findUnique({
    where: { id: "main" },
  }).catch(() => null);

  const style = {
    "--site-primary": appearance?.primaryColor || "#111827",
    "--site-secondary": appearance?.secondaryColor || "#ffffff",
    "--site-accent": appearance?.accentColor || "#e11d48",
    "--site-font-family": !appearance?.fontFamily || appearance.fontFamily === "Vazirmatn" ? "var(--font-vazirmatn)" : appearance.fontFamily,
  } as CSSProperties;

  return (
    <html lang="fa" dir="rtl"
      className={`${vazirmatn.variable} ${geistMono.variable} h-full antialiased`}
      style={style}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
