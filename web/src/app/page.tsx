import Link from "next/link";

import { getSessionUser } from "@/lib/auth";
import {
  CATEGORY_LABELS,
  STAGE_LABELS,
  daysUntilDeadline,
  formatDateChip,
  formatReadableDate,
  getCategoryLabel,
  getMessages,
  getStageLabel,
  getStageTone,
} from "@/lib/i18n";
import {
  getBoardStats,
  getClosingSoonNotices,
  searchPublishedNotices,
} from "@/lib/notices";

export const dynamic = "force-dynamic";

interface HomeProps {
  searchParams: Promise<{
    q?: string;
    category?: string;
    stage?: string;
  }>;
}

export default async function HomePage({ searchParams }: HomeProps) {
  const t = getMessages("en");
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const category = params.category?.trim() ?? "";
  const stage = params.stage?.trim() ?? "";
  const hasFilters = Boolean(q || category || stage);

  const [closingSoon, notices, stats, sessionUser] = await Promise.all([
    hasFilters ? Promise.resolve([]) : getClosingSoonNotices(6),
    searchPublishedNotices({ q, category, stage, limit: 60 }),
    getBoardStats(),
    getSessionUser(),
  ]);

  return (
    <>
      {!hasFilters ? (
        <section className="hero-section" aria-labelledby="hero-heading">
          <div className="hero-pill">
            <span className="hero-dot" aria-hidden="true" />
            <span>
              {stats.activeSources} official sources watched &middot;{" "}
              {stats.publishedNotices} verified notices
            </span>
          </div>
          <h1 id="hero-heading" className="hero-title">
            Never miss an official Indian exam date or deadline.
          </h1>
          <p className="hero-subtitle">
            Verified notices, admit cards, results, and closing deadlines from
            NTA, IBPS, JoSAA, PSEB, PU, NSP and more — with direct official
            links and personal Telegram alerts.
          </p>
          <div className="hero-actions">
            {sessionUser ? (
              <Link className="btn-primary hero-cta" href="/account">
                Manage My Alerts
              </Link>
            ) : (
              <>
                <Link className="btn-primary hero-cta" href="/signup">
                  Get Started — Free
                </Link>
                <Link className="btn-secondary" href="/login">
                  Sign in
                </Link>
              </>
            )}
            <a className="btn-ghost" href="#latest-notices">
              Browse Latest Notices &darr;
            </a>
          </div>
          <div className="hero-highlights">
            <span>Official portal links only</span>
            <span>&middot;</span>
            <span>Verified PDF &amp; date extraction</span>
            <span>&middot;</span>
            <span>Free Telegram alerts</span>
          </div>
        </section>
      ) : null}

      <form className="filter-strip" method="GET" action="/" role="search">
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder={t.searchPlaceholder}
          aria-label="Search notices"
        />
        <select name="category" defaultValue={category} aria-label="Filter by category">
          <option value="">{t.allCategories}</option>
          {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <select name="stage" defaultValue={stage} aria-label="Filter by stage">
          <option value="">{t.allStages}</option>
          {Object.entries(STAGE_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <button type="submit" className="btn-primary">
          {t.filterButton}
        </button>
      </form>

      {hasFilters ? (
        <p className="breadcrumb">
          Showing {notices.length} filtered notice{notices.length === 1 ? "" : "s"} &middot;{" "}
          <Link href="/">{t.clearFilters}</Link>
        </p>
      ) : null}

      {!hasFilters ? (
        <section id="closing-soon" aria-labelledby="closing-heading">
          <div className="section-head">
            <h2 id="closing-heading">{t.closingSoonTitle}</h2>
            <span>{t.closingSoonSubtitle}</span>
          </div>
          {closingSoon.length === 0 ? (
            <div className="panel">{t.closingEmpty}</div>
          ) : (
            <div className="closing-grid">
              {closingSoon.map((item) => {
                const cd = daysUntilDeadline(item.applicationEndDate);
                return (
                  <article className="closing-item" key={item.id}>
                    <div className="countdown">
                      {cd?.label ?? "Deadline"} &middot;{" "}
                      {formatReadableDate(item.applicationEndDate)}
                    </div>
                    <h3>
                      <Link href={`/notices/${item.id}`}>{item.title}</Link>
                    </h3>
                    <div className="meta">
                      {item.sourceName} &middot; {getStageLabel(item.stage)}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      <section id="latest-notices" aria-labelledby="latest-heading">
        <div className="section-head">
          {hasFilters ? (
            <h1 id="latest-heading">{t.latestTitle}</h1>
          ) : (
            <h2 id="latest-heading">{t.latestTitle}</h2>
          )}
          <span>{t.latestSubtitle}</span>
        </div>

        {notices.length === 0 ? (
          <div className="panel">
            {t.latestEmpty}{" "}
            {hasFilters ? <Link href="/">{t.clearFilters}</Link> : null}
          </div>
        ) : (
          <div className="notice-board">
            {notices.map((item) => {
              const chip = formatDateChip(item.publishedAt ?? item.fetchedAt);
              const tone = getStageTone(item.stage);
              const deadline = daysUntilDeadline(item.applicationEndDate);
              return (
                <article className="notice-row" key={item.id}>
                  <div className="date-chip" aria-label={`Fetched ${chip.day} ${chip.month}`}>
                    <span className="day">{chip.day}</span>
                    <span className="mon">{chip.month}</span>
                  </div>
                  <div>
                    <Link className="notice-title" href={`/notices/${item.id}`}>
                      {item.title}
                    </Link>
                    <div className="notice-sub">
                      <Link href={`/exams/${item.sourceKey}`}>{item.sourceName}</Link>{" "}
                      &middot; {getCategoryLabel(item.sourceCategory)} &middot;{" "}
                      <a
                        href={item.officialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Official Link
                      </a>
                    </div>
                  </div>
                  <div>
                    <span className={`pill pill-${tone}`}>
                      {getStageLabel(item.stage)}
                    </span>
                  </div>
                  <div className="deadline-col">
                    {deadline
                      ? deadline.label
                      : item.examDate
                        ? `Exam: ${formatReadableDate(item.examDate)}`
                        : `Fetched ${chip.day} ${chip.month}`}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
