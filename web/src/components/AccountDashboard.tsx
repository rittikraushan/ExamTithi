"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import type { AuthenticatedUser } from "@/lib/auth";
import { CATEGORY_LABELS } from "@/lib/i18n";

export interface ExamOption {
  id: number;
  slug: string;
  title: string;
  category: string;
}

interface AccountDashboardProps {
  user: AuthenticatedUser;
  exams: ExamOption[];
  selectedExamIds: number[];
  subscribeAllTelegram: boolean;
  telegramBotUsername?: string;
  vapidPublicKey?: string;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

const STATE_OPTIONS = [
  { value: "", label: "All India / Any State" },
  { value: "PB", label: "Punjab" },
  { value: "CH", label: "Chandigarh" },
  { value: "DL", label: "Delhi" },
  { value: "HR", label: "Haryana" },
  { value: "UP", label: "Uttar Pradesh" },
  { value: "BR", label: "Bihar" },
  { value: "RJ", label: "Rajasthan" },
  { value: "MH", label: "Maharashtra" },
  { value: "OTHER", label: "Other State" },
];

const QUALIFICATION_OPTIONS = [
  { value: "", label: "Any / Not specified" },
  { value: "10th", label: "Class 10 (Matric)" },
  { value: "12th", label: "Class 12 (Senior Secondary)" },
  { value: "graduate", label: "Graduate / Bachelor's" },
  { value: "postgraduate", label: "Postgraduate / Master's" },
];

export function AccountDashboard({
  user,
  exams,
  selectedExamIds: initialExamIds,
  subscribeAllTelegram: initialSubscribeAll,
  telegramBotUsername,
  vapidPublicKey,
}: AccountDashboardProps) {
  const router = useRouter();

  const [fullName, setFullName] = useState(user.fullName ?? "");
  const [stateCode, setStateCode] = useState(user.stateCode ?? "");
  const [categoryPref, setCategoryPref] = useState(user.categoryPref ?? "");
  const [qualificationPref, setQualificationPref] = useState(
    user.qualificationPref ?? "",
  );
  const [selectedExamIds, setSelectedExamIds] = useState<number[]>(initialExamIds);
  const [subscribeAllTelegram, setSubscribeAllTelegram] = useState(initialSubscribeAll);

  const [prefStatus, setPrefStatus] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const [telegramLinked, setTelegramLinked] = useState(Boolean(user.telegramChatId));
  const [linkCode, setLinkCode] = useState<string | null>(null);
  const [linkExpires, setLinkExpires] = useState<number | null>(null);
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkError, setLinkError] = useState("");

  const [webPushEnabled, setWebPushEnabled] = useState(Boolean(user.webPushEnabled));
  const [webPushBusy, setWebPushBusy] = useState(false);
  const [webPushMessage, setWebPushMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);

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

  async function handleGenerateLinkCode() {
    setLinkError("");
    setLinkBusy(true);
    try {
      const res = await fetch("/api/account/telegram-link", { method: "POST" });
      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        expiresMinutes?: number;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.code) {
        setLinkError(data.error || "Could not generate link code.");
        return;
      }
      setLinkCode(data.code);
      setLinkExpires(data.expiresMinutes ?? 15);
    } catch {
      setLinkError("Network error while generating code.");
    } finally {
      setLinkBusy(false);
    }
  }

  async function handleUnlinkTelegram() {
    setLinkError("");
    setLinkBusy(true);
    try {
      const res = await fetch("/api/account/telegram-link", { method: "DELETE" });
      if (!res.ok) {
        setLinkError("Could not unlink Telegram right now.");
        return;
      }
      setTelegramLinked(false);
      setLinkCode(null);
      router.refresh();
    } catch {
      setLinkError("Network error while unlinking.");
    } finally {
      setLinkBusy(false);
    }
  }

  async function handleEnableWebPush() {
    setWebPushMessage(null);
    if (!vapidPublicKey) {
      setWebPushMessage({
        type: "err",
        text: "Web Push VAPID public key is not configured on the server yet.",
      });
      return;
    }
    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      !("Notification" in window)
    ) {
      setWebPushMessage({
        type: "err",
        text: "Your browser does not support Web Push notifications.",
      });
      return;
    }

    setWebPushBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setWebPushMessage({
          type: "err",
          text: "Browser notification permission was denied.",
        });
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      const sub =
        existing ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        }));
      const res = await fetch("/api/account/web-push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setWebPushMessage({
          type: "err",
          text: data.error || "Could not save browser push subscription.",
        });
        return;
      }
      setWebPushEnabled(true);
      setWebPushMessage({
        type: "ok",
        text: "Browser Web Push alerts enabled for your saved exam preferences.",
      });
      router.refresh();
    } catch {
      setWebPushMessage({
        type: "err",
        text: "Could not enable Web Push right now.",
      });
    } finally {
      setWebPushBusy(false);
    }
  }

  async function handleDisableWebPush() {
    setWebPushMessage(null);
    setWebPushBusy(true);
    try {
      if (typeof window !== "undefined" && "serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration("/sw.js");
        const existing = await reg?.pushManager.getSubscription();
        if (existing) {
          await existing.unsubscribe();
        }
      }
      await fetch("/api/account/web-push", { method: "DELETE" });
      setWebPushEnabled(false);
      setWebPushMessage({
        type: "ok",
        text: "Browser Web Push alerts disabled.",
      });
      router.refresh();
    } catch {
      setWebPushMessage({
        type: "err",
        text: "Could not disable Web Push right now.",
      });
    } finally {
      setWebPushBusy(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  async function handleDeleteAccount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setDeleteError("");
    if (deleteConfirm !== "DELETE") {
      setDeleteError("Please type DELETE in capital letters to confirm.");
      return;
    }
    setDeleting(true);
    try {
      const res = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: deleteConfirm }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setDeleteError(data.error || "Could not delete account.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setDeleteError("Network error while deleting account.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="account-grid">
      <section className="account-card">
        <div className="account-card-head">
          <div>
            <h1 style={{ fontSize: 24 }}>{user.fullName || "Your Account"}</h1>
            <p className="auth-sub" style={{ marginBottom: 0 }}>
              {user.email || "Telegram account"} &middot; Signed in via{" "}
              <strong>{user.authProvider}</strong>
            </p>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={handleLogout}
          >
            Sign out
          </button>
        </div>
      </section>

      <section className="account-card">
        <h2>Alert Preferences &amp; Exams</h2>
        <p className="auth-sub">
          Choose your state, category, qualification, and the exams you want alerts for.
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

      <section className="account-card" id="telegram">
        <h2>Link Telegram (One-Time Code)</h2>
        <p className="auth-sub">
          Connect your Telegram account so ExamTithi can send personal DM alerts for
          your saved exams.
        </p>

        {linkError ? (
          <div className="alert-error" role="alert">
            {linkError}
          </div>
        ) : null}

        {telegramLinked ? (
          <div>
            <div className="alert-success">
              Telegram is linked to your account. Personal alerts for your saved
              preferences will be delivered directly.
            </div>
            <button
              type="button"
              className="btn-secondary"
              disabled={linkBusy}
              onClick={handleUnlinkTelegram}
            >
              {linkBusy ? "Unlinking..." : "Unlink Telegram"}
            </button>
          </div>
        ) : (
          <div>
            <button
              type="button"
              className="btn-primary"
              disabled={linkBusy}
              onClick={handleGenerateLinkCode}
            >
              {linkBusy ? "Generating..." : "Generate one-time link code"}
            </button>

            {linkCode ? (
              <div className="code-box">
                <div>
                  Your one-time code (expires in {linkExpires} min):{" "}
                  <strong>{linkCode}</strong>
                </div>
                <div style={{ marginTop: 8, fontSize: 13 }}>
                  Send this message to your ExamTithi Telegram bot:
                  <br />
                  <code>/link {linkCode}</code>
                </div>
                {telegramBotUsername ? (
                  <div style={{ marginTop: 10 }}>
                    <a
                      className="btn-secondary"
                      href={`https://t.me/${telegramBotUsername}?start=${linkCode}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open in Telegram (@{telegramBotUsername})
                    </a>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        )}
      </section>

      <section className="account-card" id="web-push">
        <h2>Browser Web Push Alerts</h2>
        <p className="auth-sub">
          Receive instant notices and 7, 3, and 1-day deadline reminders directly in your
          browser — no app install required.
        </p>

        {webPushMessage ? (
          <div
            className={webPushMessage.type === "ok" ? "alert-success" : "alert-error"}
            role="status"
          >
            {webPushMessage.text}
          </div>
        ) : null}

        {webPushEnabled ? (
          <div>
            <div className="alert-success">
              Browser Web Push is enabled for this account.
            </div>
            <button
              type="button"
              className="btn-secondary"
              disabled={webPushBusy}
              onClick={handleDisableWebPush}
            >
              {webPushBusy ? "Disabling..." : "Disable Browser Notifications"}
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="btn-primary"
            disabled={webPushBusy || !vapidPublicKey}
            onClick={handleEnableWebPush}
          >
            {webPushBusy
              ? "Enabling..."
              : vapidPublicKey
                ? "Enable Browser Notifications"
                : "Web Push unavailable (VAPID key not set)"}
          </button>
        )}
      </section>

      <section className="account-card">
        <h2>Delete Account</h2>
        <p className="auth-sub">
          Permanently deletes your ExamTithi account, saved exam subscriptions, and
          pending personal alerts. This cannot be undone.
        </p>

        {deleteError ? (
          <div className="alert-error" role="alert">
            {deleteError}
          </div>
        ) : null}

        <form className="form-stack" onSubmit={handleDeleteAccount}>
          <div className="form-field" style={{ maxWidth: 320 }}>
            <label htmlFor="delete-confirm">Type DELETE to confirm</label>
            <input
              id="delete-confirm"
              type="text"
              placeholder="DELETE"
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
            />
          </div>
          <div>
            <button className="btn-danger" type="submit" disabled={deleting}>
              {deleting ? "Deleting..." : "Delete account permanently"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
