"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import type { ReviewQueueItem } from "@/lib/admin";
import { STAGE_LABELS } from "@/lib/i18n";

interface ReviewDraft {
  title: string;
  stage: string;
  applicationStartDate: string;
  applicationEndDate: string;
  examDate: string;
  vacanciesSummary: string;
  eligibilitySummary: string;
  reviewNotes: string;
}

function buildInitialDraft(item: ReviewQueueItem): ReviewDraft {
  const p = item.proposedPayload ?? {};
  return {
    title:
      (typeof p.title === "string" && p.title.trim()) ||
      item.titleRaw ||
      "Official Notice",
    stage: typeof p.stage === "string" ? p.stage : "other",
    applicationStartDate:
      typeof p.application_start_date === "string"
        ? p.application_start_date
        : "",
    applicationEndDate:
      typeof p.application_end_date === "string" ? p.application_end_date : "",
    examDate: typeof p.exam_date === "string" ? p.exam_date : "",
    vacanciesSummary:
      typeof p.vacancies_summary === "string" ? p.vacancies_summary : "",
    eligibilitySummary:
      typeof p.eligibility_summary === "string" ? p.eligibility_summary : "",
    reviewNotes: "",
  };
}

interface ReviewQueueSectionProps {
  queue: ReviewQueueItem[];
  onItemRemoved: (id: number) => void;
}

export function ReviewQueueSection({
  queue,
  onItemRemoved,
}: ReviewQueueSectionProps) {
  const router = useRouter();
  const [drafts, setDrafts] = useState<Record<number, ReviewDraft>>(() =>
    Object.fromEntries(queue.map((item) => [item.id, buildInitialDraft(item)])),
  );
  const [busyId, setBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  function updateDraft(id: number, patch: Partial<ReviewDraft>) {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...prev[id], ...patch },
    }));
  }

  async function handleReviewAction(
    id: number,
    action: "approve" | "edit" | "reject",
  ) {
    const draft = drafts[id];
    setFeedback(null);
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/review/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          reviewNotes: draft?.reviewNotes,
          fields:
            action === "edit" && draft
              ? {
                  title: draft.title,
                  stage: draft.stage,
                  applicationStartDate: draft.applicationStartDate || null,
                  applicationEndDate: draft.applicationEndDate || null,
                  examDate: draft.examDate || null,
                  vacanciesSummary: draft.vacanciesSummary || null,
                  eligibilitySummary: draft.eligibilitySummary || null,
                }
              : undefined,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        queueStatus?: string;
      };
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "err",
          text: json.error || "Could not process review action.",
        });
        return;
      }
      onItemRemoved(id);
      setFeedback({
        type: "ok",
        text: `Queue item #${id} marked as ${json.queueStatus}.`,
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "err",
        text: "Network error while submitting review action.",
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="account-card" aria-labelledby="review-heading">
      <h2 id="review-heading">Review Queue ({queue.length} open)</h2>
      <p className="auth-sub">
        Compare extracted fields against the evidence snippet and approve, edit,
        or reject.
      </p>

      {feedback ? (
        <div
          className={feedback.type === "ok" ? "alert-success" : "alert-error"}
          role="status"
        >
          {feedback.text}
        </div>
      ) : null}

      {queue.length === 0 ? (
        <div className="alert-success">
          Review queue is clear. All flagged notices have been processed.
        </div>
      ) : (
        <div className="form-stack">
          {queue.map((item) => {
            const draft = drafts[item.id];
            const busy = busyId === item.id;
            return (
              <article className="review-card" key={item.id}>
                <div className="account-card-head">
                  <div>
                    <strong>
                      #{item.id} &middot; {item.sourceName}
                    </strong>{" "}
                    <span className="pill pill-soon">{item.reason}</span>
                  </div>
                  <a
                    href={item.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open Official PDF / Page &rarr;
                  </a>
                </div>

                <div className="review-split">
                  <div className="form-stack">
                    <div className="form-field">
                      <label htmlFor={`rq-title-${item.id}`}>Title</label>
                      <input
                        id={`rq-title-${item.id}`}
                        type="text"
                        value={draft?.title ?? ""}
                        onChange={(e) =>
                          updateDraft(item.id, { title: e.target.value })
                        }
                      />
                    </div>

                    <div className="form-field">
                      <label htmlFor={`rq-stage-${item.id}`}>Stage</label>
                      <select
                        id={`rq-stage-${item.id}`}
                        value={draft?.stage ?? "other"}
                        onChange={(e) =>
                          updateDraft(item.id, { stage: e.target.value })
                        }
                      >
                        {Object.entries(STAGE_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns:
                          "repeat(auto-fit, minmax(140px, 1fr))",
                        gap: 10,
                      }}
                    >
                      <div className="form-field">
                        <label htmlFor={`rq-start-${item.id}`}>
                          Start Date (YYYY-MM-DD)
                        </label>
                        <input
                          id={`rq-start-${item.id}`}
                          type="text"
                          placeholder="YYYY-MM-DD"
                          value={draft?.applicationStartDate ?? ""}
                          onChange={(e) =>
                            updateDraft(item.id, {
                              applicationStartDate: e.target.value,
                            })
                          }
                        />
                      </div>
                      <div className="form-field">
                        <label htmlFor={`rq-end-${item.id}`}>
                          Last Date (YYYY-MM-DD)
                        </label>
                        <input
                          id={`rq-end-${item.id}`}
                          type="text"
                          placeholder="YYYY-MM-DD"
                          value={draft?.applicationEndDate ?? ""}
                          onChange={(e) =>
                            updateDraft(item.id, {
                              applicationEndDate: e.target.value,
                            })
                          }
                        />
                      </div>
                      <div className="form-field">
                        <label htmlFor={`rq-exam-${item.id}`}>
                          Exam Date (YYYY-MM-DD)
                        </label>
                        <input
                          id={`rq-exam-${item.id}`}
                          type="text"
                          placeholder="YYYY-MM-DD"
                          value={draft?.examDate ?? ""}
                          onChange={(e) =>
                            updateDraft(item.id, { examDate: e.target.value })
                          }
                        />
                      </div>
                    </div>

                    <div className="form-field">
                      <label htmlFor={`rq-notes-${item.id}`}>Review Notes</label>
                      <input
                        id={`rq-notes-${item.id}`}
                        type="text"
                        placeholder="Optional audit note"
                        value={draft?.reviewNotes ?? ""}
                        onChange={(e) =>
                          updateDraft(item.id, { reviewNotes: e.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div>
                    <div className="evidence-box" style={{ marginTop: 0 }}>
                      <strong>Evidence Snippet</strong>
                      <p style={{ margin: "6px 0 0", whiteSpace: "pre-wrap" }}>
                        {item.evidenceSnippet ||
                          item.titleRaw ||
                          "No snippet extracted."}
                      </p>
                    </div>
                    <div className="actions-row">
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={busy}
                        onClick={() => handleReviewAction(item.id, "approve")}
                      >
                        {busy ? "Saving..." : "Approve & Publish"}
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={busy}
                        onClick={() => handleReviewAction(item.id, "edit")}
                      >
                        Save Edits &amp; Publish
                      </button>
                      <button
                        type="button"
                        className="btn-danger"
                        disabled={busy}
                        onClick={() => handleReviewAction(item.id, "reject")}
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
