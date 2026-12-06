import type { Metadata, Viewport } from "next";
import {
  Noto_Sans,
  Noto_Sans_Devanagari,
  Noto_Sans_Gurmukhi,
  Source_Serif_4,
} from "next/font/google";
import Link from "next/link";

import { Navbar } from "@/components/Navbar";
import { PwaInstallPrompt } from "@/components/PwaInstallPrompt";
import { getSessionUser, isAdminUser } from "@/lib/auth";
import { getMessages } from "@/lib/i18n";

import "./globals.css";

const sourceSerif = Source_Serif_4({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-serif",
  display: "swap",
});

const notoSans = Noto_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "600"],
  variable: "--font-devanagari",
  display: "swap",
});

const notoGurmukhi = Noto_Sans_Gurmukhi({
  subsets: ["gurmukhi"],
  weight: ["400", "600"],
  variable: "--font-gurmukhi",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://examtithi.vercel.app";

export const viewport: Viewport = {
  themeColor: "#1F5C3A",
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "ExamTithi — Official Indian Exam Notices & Deadlines",
    template: "%s | ExamTithi",
  },
  description:
    "Calm, verified Indian exam notice board covering official universities, NTA, boards, banking, and scholarships with direct source links.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "ExamTithi",
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  alternates: {
    types: {
      "application/rss+xml": "/rss.xml",
    },
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const t = getMessages("en");
  const sessionUser = await getSessionUser();

  return (
    <html
      lang="en"
      className={`${sourceSerif.variable} ${notoSans.variable} ${notoDevanagari.variable} ${notoGurmukhi.variable}`}
    >
      <body>
        <Navbar
          user={
            sessionUser
              ? {
                  fullName: sessionUser.fullName,
                  email: sessionUser.email,
                  isAdmin: isAdminUser(sessionUser),
                }
              : null
          }
        />

        <main className="page-main">{children}</main>

        <footer className="site-footer">
          <div className="container footer-inner">
            <div>{t.footerDisclaimer}</div>
            <div>
              <Link href="/privacy">Privacy &amp; Retention</Link> &middot;{" "}
              <Link href="/terms">Terms &amp; Disclaimer</Link> &middot;{" "}
              <Link href="/contact">Contact &amp; Takedown</Link> &middot;{" "}
              <Link href="/about">{t.aboutLabel}</Link>
            </div>
          </div>
        </footer>

        <PwaInstallPrompt />
      </body>
    </html>
  );
}
