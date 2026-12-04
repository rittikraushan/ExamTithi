import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  daysUntilDeadline,
  formatReadableDate,
  getCategoryLabel,
  getStageLabel,
  getStageTone,
} from "@/lib/i18n";
import { getNoticeById } from "@/lib/notices";

export const dynamic = "force-dynamic";

interface NoticeDetailProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: NoticeDetailProps): Promise<Metadata> {
  const { id } = await params;
  const notice = await getNoticeById(Number(id));
  if (!notice) {
    return { title: "Notice Not Found" };
  }
  return {
    title: notice.title,
    description: `${notice.sourceName} (${getStageLabel(notice.stage)}) — Official notice details and verification link.`,
  };
}

function extractEvidenceSnippets(evidence: Record<string, unknown>): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  const extraction = evidence.extraction;
  if (extraction && typeof extraction === "object" && !Array.isArray(extraction)) {
    for (const [key, val] of Object.entries(extraction)) {
      if (typeof val === "string" && val.trim()) {
        out.push([key, val.trim()]);
      }
    }
  } else if (typeof evidence.title_snippet === "string" && evidence.title_snippet.trim()) {
    out.push(["title_snippet", evidence.title_snippet.trim()]);
  }
  return out;
}

export default async function NoticeDetailPage({ params }: NoticeDetailProps) {
  const { id } = await params;
  const notice = await getNoticeById(Number(id));
  if (!notice) {
    notFound();
  }

  const tone = getStageTone(notice.stage);
  const deadline = daysUntilDeadline(notice.applicationEndDate);
  const snippets = extractEvidenceSnippets(notice.evidence);

  return (
    <>
      <div className="breadcrumb">
        <Link href="/">All Notices</Link> &rsaquo;{" "}
        <Link href={`/exams/${notice.sourceKey}`}>{notice.sourceName}</Link> &rsaquo;{" "}
        Notice #{notice.id}
      </div>

      <article className="panel">
        <span className={`pill pill-${tone}`}>
          {notice.eventType === "updated" ? "Updated · " : ""}
          {getStageLabel(notice.stage)}
        </span>

        <h1 style={{ marginTop: 10 }}>{notice.title}</h1>
        <p className="notice-sub" style={{ marginBottom: 16 }}>
          Source: <strong>{notice.sourceName}</strong> (<code>{notice.allowedDomain}</code>)
          {" "}&middot; Category: {getCategoryLabel(notice.sourceCategory)} &middot;{" "}
          Confidence: {notice.confidence.toFixed(2)}
        </p>

        <table className="facts">
          <tbody>
            <tr>
              <th>Stage</th>
              <td>{getStageLabel(notice.stage)}</td>
            </tr>
            <tr>
              <th>Application Start Date</th>
              <td>{formatReadableDate(notice.applicationStartDate)}</td>
            </tr>
            <tr>
              <th>Last Date to Apply</th>
              <td>
                {formatReadableDate(notice.applicationEndDate)}
                {deadline ? ` (${deadline.label})` : ""}
              </td>
            </tr>
            <tr>
              <th>Exam Date</th>
              <td>{formatReadableDate(notice.examDate)}</td>
            </tr>
            {notice.vacanciesSummary ? (
              <tr>
                <th>Vacancies / Seats</th>
                <td>{notice.vacanciesSummary}</td>
              </tr>
            ) : null}
            {notice.eligibilitySummary ? (
              <tr>
                <th>Eligibility Summary</th>
                <td>{notice.eligibilitySummary}</td>
              </tr>
            ) : null}
            <tr>
              <th>Official Verification Link</th>
              <td>
                <a
                  href={notice.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {notice.officialUrl}
                </a>
              </td>
            </tr>
          </tbody>
        </table>

        {snippets.length > 0 ? (
          <div className="evidence-box">
            <strong>Extracted Evidence Snippets (verify against official PDF/page)</strong>
            <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
              {snippets.map(([field, text]) => (
                <li key={field}>
                  <code>{field}</code>: &ldquo;{text}&rdquo;
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="actions-row">
          <a
            className="btn-primary"
            href={notice.officialUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open Official Notice
          </a>
          {notice.applicationEndDate || notice.examDate ? (
            <a
              className="btn-secondary"
              href={`/api/notices/${notice.id}/calendar.ics`}
            >
              Add to Calendar (.ics)
            </a>
          ) : null}
          <Link className="btn-secondary" href={`/exams/${notice.sourceKey}`}>
            View {notice.sourceName} Timeline
          </Link>
          <Link className="btn-secondary" href="/">
            &larr; Back to Notice Board
          </Link>
        </div>
      </article>
    </>
  );
}
