import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "About, Telegram Alerts & Disclaimer",
  description:
    "How ExamTithi indexes official Indian exam notices at zero cost, Telegram bot commands, and verification disclaimer.",
};

export default function AboutPage() {
  return (
    <div style={{ display: "grid", gap: 20 }}>
      <section className="panel">
        <h1>About ExamTithi</h1>
        <p>
          ExamTithi is a zero-cost, open-source Indian exam notice watcher. It monitors
          official university, entrance board, banking, and scholarship announcement
          pages and links you straight to the original PDF or official circular.
        </p>
        <p>
          Every extracted date and deadline carries a confidence check and verbatim
          evidence snippet from the official notice. Low-confidence or scanned PDFs
          are held for review rather than guessed.
        </p>
      </section>

      <section id="telegram" className="panel">
        <h2>Telegram Alerts &amp; Bot Commands</h2>
        <p>
          You can subscribe to category alerts or follow our public updates channel
          without creating an account:
        </p>
        <table className="facts">
          <tbody>
            <tr>
              <th>/start</th>
              <td>Register your Telegram chat and see help instructions.</td>
            </tr>
            <tr>
              <th>/exams</th>
              <td>List active exam categories tracked on ExamTithi.</td>
            </tr>
            <tr>
              <th>/subscribe all</th>
              <td>Receive alerts for all verified notices across every category.</td>
            </tr>
            <tr>
              <th>/subscribe &lt;category&gt;</th>
              <td>Subscribe to one category (e.g. <code>/subscribe nta</code>).</td>
            </tr>
            <tr>
              <th>/stop</th>
              <td>Pause Telegram DM notifications immediately.</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section id="disclaimer" className="panel">
        <h2>Important Disclaimer</h2>
        <p>
          ExamTithi is an <strong>unofficial public notice index</strong> and is not
          affiliated with, endorsed by, or connected to any government agency, board,
          or university. Automated extraction can occasionally miss corrigenda or
          page changes.
        </p>
        <p>
          Always click the linked official PDF or official portal URL and verify dates,
          fees, and eligibility criteria on the source authority&apos;s website before
          submitting an application.
        </p>
        <div className="actions-row">
          <Link className="btn-primary" href="/">
            &larr; Back to Latest Notices
          </Link>
          <a className="btn-secondary" href="/rss.xml">
            Subscribe via RSS
          </a>
        </div>
      </section>
    </div>
  );
}
