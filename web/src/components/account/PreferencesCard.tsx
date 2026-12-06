"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import {
  CATEGORY_LABELS,
  QUALIFICATION_OPTIONS,
  STATE_OPTIONS,
} from "@/lib/i18n";

export interface ExamOption {
  id: number;
  slug: string;
  title: string;
  category: string;
}

interface PreferencesCardProps {
  initialFullName: string | null;
  initialStateCode: string | null;
  initialCategoryPref: string | null;
  initialQualificationPref: string | null;
  exams: ExamOption[];
  initialSelectedExamIds: number[];
  initialSubscribeAllTelegram: boolean;
}

export function PreferencesCard({
  initialFullName,
  initialStateCode,
  initialCategoryPref,
  initialQualificationPref,
  exams,
  initialSelectedExamIds,
  initialSubscribeAllTelegram,
}: PreferencesCardProps) {
  const router = useRouter();
  const [fullName, setFullName] = useState(initialFullName ?? "");
  const [stateCode, setStateCode] = useState(initialStateCode ?? "");
  const [categoryPref, setCategoryPref] = useState(initialCategoryPref ?? "");
  const [qualificationPref, setQualificationPref] = useState(
    initialQualificationPref ?? "",
  );
  const [selectedExamIds, setSelectedExamIds] = useState<number[]>(
    initialSelectedExamIds,
  );
  const [subscribeAllTelegram, setSubscribeAllTelegram] = useState(
    initialSubscribeAllTelegram,
  );
  const [prefStatus, setPrefStatus] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);

  function toggleExam(examId: number) {
    setSelectedExamIds((prev) =>
      prev.includes(examId)
        ? prev.filter((id) => id !== examId)
        : [...prev, examId],
    );
  }

  async function handleSavePreferences(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPrefStatus(null);
    setSavingPrefs(true);
    try {
      const res = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          stateCode: stateCode || null,
          categoryPref: categoryPref || null,
          qualificationPref: qualificationPref || null,
          examIds: selectedExamIds,
          subscribeAllTelegram,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setPrefStatus({
          type: "err",
          text: data.error || "Could not save preferences.",
        });
        return;
      }
      setPrefStatus({ type: "ok", text: "Preferences and exam alerts saved." });
      router.refresh();
    } catch {
      setPrefStatus({ type: "err", text: "Network error while saving." });
    } finally {
      setSavingPrefs(false);
    }
  }

  return (
    <section className="account-card">
      <h2>Alert Preferences &amp; Exams</h2>
      <p className="auth-sub">
        Choose your state, category, qualification, and the exams you want alerts
        for.
      </p>

      {prefStatus ? (
        <div
          className={prefStatus.type === "ok" ? "alert-success" : "alert-error"}
          role="status"
        >
          {prefStatus.text}
        </div>
      ) : null}

      <form className="form-stack" onSubmit={handleSavePreferences}>
        <div className="form-field">
          <label htmlFor="pref-fullName">Full Name</label>
          <input
            id="pref-fullName"
            type="text"
            required
            minLength={2}
            maxLength={100}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
        </div>

        <div className="form-field">
          <label htmlFor="pref-state">State / Region</label>
          <select
            id="pref-state"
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

        <div className="form-field">
          <label htmlFor="pref-category">Preferred Exam Category</label>
          <select
            id="pref-category"
            value={categoryPref}
            onChange={(e) => setCategoryPref(e.target.value)}
          >
            <option value="">All Categories</option>
            {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="form-field">
          <label htmlFor="pref-qual">Qualification</label>
          <select
            id="pref-qual"
            value={qualificationPref}
            onChange={(e) => setQualificationPref(e.target.value)}
          >
            {QUALIFICATION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="form-field">
          <label>Telegram Alert Subscriptions</label>
          <label className="checkbox-item">
            <input
              type="checkbox"
              checked={subscribeAllTelegram}
              onChange={(e) => setSubscribeAllTelegram(e.target.checked)}
            />
            <span>
              <strong>All notices</strong> matching my category &amp; state above
            </span>
          </label>

          {!subscribeAllTelegram && exams.length > 0 ? (
            <div className="checkbox-grid">
              {exams.map((exam) => (
                <label key={exam.id} className="checkbox-item">
                  <input
                    type="checkbox"
                    checked={selectedExamIds.includes(exam.id)}
                    onChange={() => toggleExam(exam.id)}
                  />
                  <span>
                    {exam.title}{" "}
                    <small style={{ color: "var(--ink-muted)" }}>
                      ({CATEGORY_LABELS[exam.category] ?? exam.category})
                    </small>
                  </span>
                </label>
              ))}
            </div>
          ) : null}
        </div>

        <div>
          <button
            className="btn-primary"
            type="submit"
            disabled={savingPrefs}
          >
            {savingPrefs ? "Saving..." : "Save preferences"}
          </button>
        </div>
      </form>
    </section>
  );
}
