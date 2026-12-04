import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Use & Disclaimer",
  description:
    "ExamTithi terms of use, unofficial aggregator disclaimer, and official source verification policy.",
};

export default function TermsPage() {
  return (
    <article className="panel">
      <h1>Terms of Use &amp; Disclaimer</h1>
      <p className="notice-sub" style={{ marginBottom: 16 }}>
        Last updated: December 2026 &middot;{" "}
        <strong>Note:</strong> This page describes site terms in plain language and
        is <strong>not legal advice</strong>.
      </p>

      <h2>1. Unofficial Notice Aggregator</h2>
      <p>
        ExamTithi is an independent, non-commercial public notice index. It is{" "}
        <strong>not affiliated with, endorsed by, or operated by</strong> NTA, UPSC,
        SSC, IBPS, JoSAA, PSEB, Panjab University, NSP, BFUHS, PEC, or any
        government ministry, board, or university.
      </p>

      <h2>2. Always Verify on the Official Portal</h2>
      <p>
        Every notice card on ExamTithi links directly to the original official
        government or university page/PDF. Automated date and field extraction can
        occasionally miss corrigenda, extensions, or category-specific rules. You must
        always verify dates, fees, eligibility, and instructions on the linked
        official website before applying or paying any fee.
      </p>

      <h2>3. No Warranty &amp; Acceptable Use</h2>
      <p>
        ExamTithi is provided &ldquo;as is&rdquo; on a zero-cost, best-effort basis
        without guarantees of uninterrupted uptime or alert delivery. Automated
        scraping, abuse of authentication endpoints, or attempting to bypass rate
        limits is prohibited.
      </p>

      <h2>4. Takedown &amp; Corrections</h2>
      <p>
        If you represent an official exam authority or rights holder and want a link
        corrected or removed, please reach out via{" "}
        <Link href="/contact">/contact</Link>.
      </p>
    </article>
  );
}
