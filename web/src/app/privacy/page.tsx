import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy & Data Retention",
  description:
    "ExamTithi privacy policy, minimal personal data practices, cookie usage, and data-retention rule.",
};

export default function PrivacyPage() {
  return (
    <article className="panel">
      <h1>Privacy Policy &amp; Data Retention Rule</h1>
      <p className="notice-sub" style={{ marginBottom: 16 }}>
        Last updated: December 2026 &middot;{" "}
        <strong>Note:</strong> This document explains ExamTithi&apos;s data
        practices in plain language and is <strong>not legal advice</strong>.
      </p>

      <h2>1. Minimum Personal Data Collected</h2>
      <p>
        You can browse all exam notices, RSS feeds, and <code>.ics</code> calendar
        exports on ExamTithi without creating an account. If you choose to create an
        account for personalized alerts, we store only:
      </p>
      <ul>
        <li>
          <strong>Account identity:</strong> Your full name, email address, and
          either a salted <code>scrypt</code> password hash or Google OAuth subject ID.
        </li>
        <li>
          <strong>Alert preferences:</strong> Selected exams, optional state,
          category, and qualification filters.
        </li>
        <li>
          <strong>Optional notification targets:</strong> Your Telegram chat ID (only
          if you link Telegram via a one-time code) or browser Web Push subscription
          endpoint (only if you enable browser notifications).
        </li>
      </ul>
      <p>
        We do not sell personal data, show third-party ads, or use third-party
        behavioral tracking cookies.
      </p>

      <h2>2. Cookies &amp; Security</h2>
      <p>
        Signed-in sessions use a single <code>httpOnly</code>,{" "}
        <code>SameSite=Lax</code>, HMAC-signed cookie (<code>examtithi_session</code>)
        over HTTPS in production. One-time Telegram link codes are stored only as
        SHA-256 hashes and expire automatically after 15 minutes.
      </p>

      <h2>3. Data Retention Rule</h2>
      <ul>
        <li>
          <strong>User accounts &amp; subscriptions:</strong> Kept only while your
          account remains active. Using <strong>Delete Account</strong> in{" "}
          <Link href="/account">/account</Link> immediately deletes your user record
          and cascades to your saved exam subscriptions and pending personal alerts.
        </li>
        <li>
          <strong>Operational logs:</strong> Scraper run logs (<code>scraper_runs</code>)
          and delivered or dead outbox records (<code>notification_outbox</code>) are
          retained for up to <strong>90 days</strong> for reliability diagnostics and
          then pruned.
        </li>
        <li>
          <strong>Historical exam notices:</strong> Expired application deadlines drop
          off the &ldquo;Closing Soon&rdquo; list automatically after their closing
          date passes. Published notices older than <strong>365 days</strong> may be
          marked <code>archived</code>. Full PDF binaries and raw HTML pages are not
          stored in the database — only metadata, hashes, and links to official
          portals.
        </li>
      </ul>

      <h2>4. Your Choices &amp; Contact</h2>
      <p>
        You can update preferences, unlink Telegram, disable Web Push, or permanently
        delete your account anytime on <Link href="/account">/account</Link>. For
        privacy or removal questions, see <Link href="/contact">/contact</Link>.
      </p>
    </article>
  );
}
