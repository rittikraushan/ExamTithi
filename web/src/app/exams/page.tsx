import type { Metadata } from "next";
import Link from "next/link";

import { formatReadableDate, getCategoryLabel } from "@/lib/i18n";
import { listExamsAndSources } from "@/lib/notices";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Exams & Official Sources",
  description:
    "All official Indian exam portals, boards, universities, and scholarship boards tracked by ExamTithi.",
};

export default async function ExamsIndexPage() {
  const sources = await listExamsAndSources();

  return (
    <>
      <div className="section-head">
        <h1>Exams &amp; Official Notice Boards</h1>
        <span>{sources.length} active sources</span>
      </div>

      {sources.length === 0 ? (
        <div className="panel">
          No active sources returned from database. Check <code>DATABASE_URL</code> configuration.
        </div>
      ) : (
        <div className="notice-board">
          {sources.map((src) => (
            <article className="notice-row" key={src.slug}>
              <div className="date-chip">
                <span className="day">{src.publishedCount}</span>
                <span className="mon">Live</span>
              </div>
              <div>
                <Link className="notice-title" href={`/exams/${src.slug}`}>
                  {src.name}
                </Link>
                <div className="notice-sub">
                  {getCategoryLabel(src.category)} &middot;{" "}
                  <a href={src.officialUrl} target="_blank" rel="noopener noreferrer">
                    {src.officialUrl}
                  </a>
                </div>
              </div>
              <div>
                <span className="pill pill-open">{getCategoryLabel(src.category)}</span>
              </div>
              <div className="deadline-col">
                {src.latestFetchedAt
                  ? `Updated ${formatReadableDate(src.latestFetchedAt)}`
                  : "Awaiting publish"}
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
