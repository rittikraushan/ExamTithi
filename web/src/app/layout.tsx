import type { Metadata } from "next";
import {
  Noto_Sans,
  Noto_Sans_Devanagari,
  Noto_Sans_Gurmukhi,
  Source_Serif_4,
} from "next/font/google";
import Link from "next/link";

import { getSessionUser } from "@/lib/auth";
import { getMessages } from "@/lib/i18n";
import { getBoardStats } from "@/lib/notices";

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

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "ExamTithi — Official Indian Exam Notices & Deadlines",
    template: "%s | ExamTithi",
  },
  description:
    "Calm, verified Indian exam notice board covering official universities, NTA, boards, banking, and scholarships with direct source links.",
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
  const [stats, sessionUser] = await Promise.all([
    getBoardStats(),
    getSessionUser(),
  ]);
  const firstName = sessionUser?.fullName?.trim().split(/\s+/)[0] || null;

  return (
    <html
      lang="en"
      className={`${sourceSerif.variable} ${notoSans.variable} ${notoDevanagari.variable} ${notoGurmukhi.variable}`}
    >
      <body>
        <header className="masthead">
          <div className="container">
            <div className="masthead-top">
              <Link className="brand" href="/">
                {t.siteName}
              </Link>
              <span className="edition-meta">
                {stats.activeSources} official sources watched &middot;{" "}
                {stats.publishedNotices} verified notices &middot; {t.tagline}
              </span>
            </div>
            <nav className="top-nav" aria-label="Primary">
              <Link href="/">{t.navLatest}</Link>
              <Link href="/#closing-soon">{t.navClosing}</Link>
              <Link href="/exams">{t.navExams}</Link>
              <Link href="/about#telegram">{t.navTelegram}</Link>
              <Link href="/about">{t.navAbout}</Link>
              {sessionUser ? (
                <Link href="/account">
                  {firstName ? `Account (${firstName})` : "Account"}
                </Link>
              ) : (
                <>
                  <Link href="/login">Sign in</Link>
                  <Link href="/signup">Sign up</Link>
                </>
              )}
            </nav>
          </div>
        </header>

        <main className="page-main">{children}</main>

        <footer className="site-footer">
          <div className="container footer-inner">
            <div>{t.footerDisclaimer}</div>
            <div>
              <a href="/rss.xml">{t.rssLabel}</a> &middot;{" "}
              <a href="/sitemap.xml">{t.sitemapLabel}</a> &middot;{" "}
              <Link href="/about">{t.aboutLabel}</Link>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
