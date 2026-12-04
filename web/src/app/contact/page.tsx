import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Contact & Takedown Requests",
  description:
    "How to contact ExamTithi for notice corrections, official portal updates, or takedown requests.",
};

export default function ContactPage() {
  return (
    <article className="panel">
      <h1>Contact &amp; Takedown Requests</h1>
      <p className="notice-sub" style={{ marginBottom: 16 }}>
        <strong>Note:</strong> Information on this page is operational guidance and
        is <strong>not legal advice</strong>.
      </p>

      <h2>1. Corrections &amp; Takedown Policy</h2>
      <p>
        ExamTithi only indexes publicly accessible official exam notices and links
        directly back to the publishing institution&apos;s website or PDF. We do not
        re-host or mirror official PDFs.
      </p>
      <p>
        If an official institution, university, board, or authorized representative
        requests removal or correction of a notice link, we will review and act on
        verified requests promptly (typically within 24&ndash;48 hours).
      </p>

      <h2>2. How to Reach Us</h2>
      <ul>
        <li>
          <strong>Public Issue / Correction Request:</strong> Open an issue on{" "}
          <a
            href="https://github.com/rittikraushan/ExamTithi/issues"
            target="_blank"
            rel="noopener noreferrer"
          >
            github.com/rittikraushan/ExamTithi/issues
          </a>{" "}
          with the ExamTithi notice URL and the official source URL.
        </li>
        <li>
          <strong>Scraper Policy:</strong> ExamTithi identifies itself with a public
          User-Agent and respects <code>robots.txt</code> as well as{" "}
          <code>ai-train=no</code> / <code>Content-Signal</code> opt-out directives.
        </li>
      </ul>

      <p style={{ marginTop: 18 }}>
        See also our <Link href="/privacy">Privacy Policy &amp; Data Retention</Link>{" "}
        and <Link href="/terms">Terms &amp; Disclaimer</Link>.
      </p>
    </article>
  );
}
