"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import {
  evaluateNoticeEligibility,
  type EligibilityNoticeInput,
  type EligibilityVerdict,
  type QualificationLevel,
} from "@/lib/eligibility";
import { CATEGORY_LABELS, formatReadableDate, getCategoryLabel } from "@/lib/i18n";

interface EligibilityCheckerProps {
  notices: EligibilityNoticeInput[];
  initialQualification?: string | null;
  initialCategory?: string | null;
  initialStateCode?: string | null;
}

const VERDICT_ORDER: Record<EligibilityVerdict, number> = {
  likely_eligible: 0,
  check_official: 1,
  not_eligible: 2,
};

const STATE_OPTIONS = [
  { value: "", label: "All India / Any State" },
  { value: "BR", label: "Bihar" },
  { value: "CH", label: "Chandigarh" },
  { value: "HR", label: "Haryana" },
  { value: "PB", label: "Punjab" },
  { value: "RJ", label: "Rajasthan" },
  { value: "DL", label: "Delhi" },
  { value: "UP", label: "Uttar Pradesh" },
  { value: "MH", label: "Maharashtra" },
];

export function EligibilityChecker({
  notices,
  initialQualification,
  initialCategory,
  initialStateCode,
}: EligibilityCheckerProps) {
  const validQual: QualificationLevel =
    initialQualification === "10th" ||
    initialQualification === "12th" ||
    initialQualification === "graduate" ||
    initialQualification === "postgraduate"
      ? initialQualification
      : "";

  const [qualification, setQualification] = useState<QualificationLevel>(validQual);
  const [ageRaw, setAgeRaw] = useState("");
  const [category, setCategory] = useState(initialCategory ?? "");
  const [stateCode, setStateCode] = useState(initialStateCode ?? "");
  const [onlyOpenDeadlines, setOnlyOpenDeadlines] = useState(false);
  const [hideMismatch, setHideMismatch] = useState(false);

  const results = useMemo(() => {
    const parsedAge = ageRaw.trim() ? Number(ageRaw.trim()) : null;
    const age =
      parsedAge !== null && Number.isFinite(parsedAge) && parsedAge >= 10 && parsedAge <= 80
        ? parsedAge
        : null;

    const evaluated = notices
      .map((n) =>
        evaluateNoticeEligibility(n, {
          qualification,
          age,
          category,
          stateCode,
          onlyOpenDeadlines,
        }),
      )
      .filter((r): r is NonNullable<typeof r> => r !== null)
      .filter((r) => (hideMismatch ? r.verdict !== "not_eligible" : true));

    evaluated.sort(
      (a, b) => VERDICT_ORDER[a.verdict] - VERDICT_ORDER[b.verdict],
    );
    return evaluated;
  }, [notices, qualification, ageRaw, category, stateCode, onlyOpenDeadlines, hideMismatch]);

  const eligibleCount = results.filter((r) => r.verdict === "likely_eligible").length;
  const checkCount = results.filter((r) => r.verdict === "check_official").length;

  return (
    <div className="account-grid">
      <section className="account-card">
        <h1 style={{ fontSize: 26 }}>Exam Eligibility Checker</h1>
        <p className="auth-sub">
          Filter live verified ExamTithi notices by your qualification, age, state,
          and exam stream. Always confirm category relaxations and exact rules on
          the linked official PDF.
        </p>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
            gap: 12,
          }}
        >
          <div className="form-field">
            <label htmlFor="elig-qual">Your Qualification</label>
            <select
              id="elig-qual"
              value={qualification}
              onChange={(e) => setQualification(e.target.value as QualificationLevel)}
            >
              <option value="">Any / Not selected</option>
              <option value="10th">Class 10 (Matric)</option>
              <option value="12th">Class 12 (10+2 / Intermediate)</option>
              <option value="graduate">Graduate / Bachelor&apos;s</option>
              <option value="postgraduate">Postgraduate / Master&apos;s</option>
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="elig-age">Your Age (Optional)</label>
            <input
              id="elig-age"
              type="number"
              min={14}
              max={65}
              placeholder="e.g. 22"
              value={ageRaw}
              onChange={(e) => setAgeRaw(e.target.value)}
            />
          </div>

          <div className="form-field">
            <label htmlFor="elig-cat">Exam Category</label>
            <select
              id="elig-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">All Categories</option>
              {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="elig-state">Home State / Region</label>
            <select
              id="elig-state"
              value={stateCode}
              onChange={(e) => setStateCode(e.target.value)}
            >
              {STATE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 16,
            marginTop: 14,
            fontSize: 13,
          }}
        >
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={onlyOpenDeadlines}
              onChange={(e) => setOnlyOpenDeadlines(e.target.checked)}
            />
            <span>Only active deadlines</span>
          </label>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={hideMismatch}
              onChange={(e) => setHideMismatch(e.target.checked)}
            />
            <span>Hide clear mismatches</span>
          </label>
        </div>
      </section>

      <section className="account-card">
        <div className="account-card-head">
          <h2 style={{ margin: 0 }}>
            Matching Notices ({results.length})
          </h2>
          <span style={{ fontSize: 13, color: "var(--ink-muted)" }}>
            {eligibleCount} likely eligible &middot; {checkCount} verify PDF
          </span>
        </div>

        {results.length === 0 ? (
          <div className="panel">
            No notices match your current filters. Try clearing &ldquo;Only active
            deadlines&rdquo; or switching category.
          </div>
        ) : (
          <div className="form-stack">
            {results.map(({ notice, verdict, reasons }) => {
              const badgeClass =
                verdict === "likely_eligible"
                  ? "pill-open"
                  : verdict === "check_official"
                    ? "pill-soon"
                    : "pill-closed";
              const badgeText =
                verdict === "likely_eligible"
                  ? "Likely Eligible"
                  : verdict === "check_official"
                    ? "Check Official PDF"
                    : "Not Eligible";

              return (
                <article className="review-card" key={notice.id}>
                  <div className="account-card-head" style={{ marginBottom: 6 }}>
                    <span className={`pill ${badgeClass}`}>{badgeText}</span>
                    <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                      {notice.sourceName} &middot; {getCategoryLabel(notice.sourceCategory)}
                      {notice.applicationEndDate
                        ? ` · Last Date: ${formatReadableDate(notice.applicationEndDate)}`
                        : ""}
                    </span>
                  </div>
                  <h3 style={{ fontSize: 16, marginBottom: 6 }}>
                    <Link href={`/notices/${notice.id}`}>{notice.title}</Link>
                  </h3>
                  <div style={{ fontSize: 13, color: "var(--ink-muted)" }}>
                    {reasons.join(" · ")}
                  </div>
                  <div className="actions-row" style={{ marginTop: 10 }}>
                    <Link className="btn-secondary" href={`/notices/${notice.id}`}>
                      View Notice Details
                    </Link>
                    <a
                      className="btn-ghost"
                      href={notice.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Verify Official PDF &rarr;
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
