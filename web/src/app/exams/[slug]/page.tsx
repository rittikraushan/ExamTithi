import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  STAGE_ORDER,
  formatReadableDate,
  getCategoryLabel,
  getStageLabel,
  getStageTone,
} from "@/lib/i18n";
import { getExamTimelineBySlug } from "@/lib/notices";

export const dynamic = "force-dynamic";

interface ExamDetailProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: ExamDetailProps): Promise<Metadata> {
  const { slug } = await params;
  const data = await getExamTimelineBySlug(slug);
  if (!data) {
    return { title: "Exam Not Found" };
  }
  return {
    title: `${data.source.name} — Stage Timeline & Notices`,
    description: `Verified notices and stage timeline for ${data.source.name}.`,
  };
}

export default async function ExamTimelinePage({ params }: ExamDetailProps) {
  const { slug } = await params;
  const data = await getExamTimelineBySlug(slug);
  if (!data) {
    notFound();
  }

  const stageCounts = new Map<string, number>();
  for (const n of data.notices) {
    stageCounts.set(n.stage, (stageCounts.get(n.stage) ?? 0) + 1);
  }

  return (
    <>
      <div className="breadcrumb">
        <Link href="/">All Notices</Link> &rsaquo;{" "}
        <Link href="/exams">Exams &amp; Boards</Link> &rsaquo; {data.source.name}
      </div>

      <section className="panel" style={{ marginBottom: 20 }}>
        <h1>{data.source.name}</h1>
        <p className="notice-sub" style={{ marginBottom: 12 }}>
          Category: <strong>{getCategoryLabel(data.source.category)}</strong> &middot;{" "}
          Official Portal:{" "}
          <a href={data.source.officialUrl} target="_blank" rel="noopener noreferrer">
            {data.source.officialUrl}
          </a>
        </p>

        <h2 style={{ fontSize: 16, marginTop: 14 }}>Stage Overview</h2>
        <div className="actions-row" style={{ marginTop: 8 }}>
          {STAGE_ORDER.map((st) => {
            const count = stageCounts.get(st) ?? 0;
            return (
              <span
                key={st}
                className={`pill ${count > 0 ? "pill-open" : "pill-closed"}`}
              >
                {getStageLabel(st)}: {count}
              </span>
            );
          })}
        </div>
      </section>

      <div className="section-head">
        <h2>Chronological Notice Timeline</h2>
        <span>{data.notices.length} published notices</span>
      </div>

      {data.notices.length === 0 ? (
        <div className="panel">
          No published notices yet for this source. Visit the{" "}
          <a href={data.source.officialUrl} target="_blank" rel="noopener noreferrer">
            official portal
          </a>{" "}
          directly.
        </div>
      ) : (
        <div className="panel">
          <ol className="timeline-list">
            {data.notices.map((n) => (
              <li className="timeline-item" key={n.id}>
                <div style={{ marginBottom: 4 }}>
                  <span className={`pill pill-${getStageTone(n.stage)}`}>
                    {getStageLabel(n.stage)}
                  </span>{" "}
                  <span className="edition-meta">
                    {formatReadableDate(n.publishedAt ?? n.fetchedAt)}
                  </span>
                </div>
                <Link className="notice-title" href={`/notices/${n.id}`}>
                  {n.title}
                </Link>
                <div className="notice-sub">
                  {n.applicationEndDate
                    ? `Last Date: ${formatReadableDate(n.applicationEndDate)} · `
                    : ""}
                  {n.examDate ? `Exam: ${formatReadableDate(n.examDate)} · ` : ""}
                  <a href={n.officialUrl} target="_blank" rel="noopener noreferrer">
                    Official Link
                  </a>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </>
  );
}
