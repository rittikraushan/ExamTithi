"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

interface TelegramLinkCardProps {
  initiallyLinked: boolean;
  telegramBotUsername?: string;
}

export function TelegramLinkCard({
  initiallyLinked,
  telegramBotUsername,
}: TelegramLinkCardProps) {
  const router = useRouter();
  const [telegramLinked, setTelegramLinked] = useState(initiallyLinked);
  const [linkCode, setLinkCode] = useState<string | null>(null);
  const [linkExpires, setLinkExpires] = useState<number | null>(null);
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkError, setLinkError] = useState("");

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
      const res = await fetch("/api/account/telegram-link", {
        method: "DELETE",
      });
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

  return (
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
  );
}
