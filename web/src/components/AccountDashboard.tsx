"use client";

import { useRouter } from "next/navigation";

import type { AuthenticatedUser } from "@/lib/auth";
import { DeleteAccountCard } from "@/components/account/DeleteAccountCard";
import {
  PreferencesCard,
  type ExamOption,
} from "@/components/account/PreferencesCard";
import { TelegramLinkCard } from "@/components/account/TelegramLinkCard";
import { WebPushCard } from "@/components/account/WebPushCard";

export type { ExamOption };

interface AccountDashboardProps {
  user: AuthenticatedUser;
  exams: ExamOption[];
  selectedExamIds: number[];
  subscribeAllTelegram: boolean;
  telegramBotUsername?: string;
  vapidPublicKey?: string;
}

export function AccountDashboard({
  user,
  exams,
  selectedExamIds,
  subscribeAllTelegram,
  telegramBotUsername,
  vapidPublicKey,
}: AccountDashboardProps) {
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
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

      <PreferencesCard
        initialFullName={user.fullName}
        initialStateCode={user.stateCode}
        initialCategoryPref={user.categoryPref}
        initialQualificationPref={user.qualificationPref}
        exams={exams}
        initialSelectedExamIds={selectedExamIds}
        initialSubscribeAllTelegram={subscribeAllTelegram}
      />

      <TelegramLinkCard
        initiallyLinked={Boolean(user.telegramChatId)}
        telegramBotUsername={telegramBotUsername}
      />

      <WebPushCard
        initiallyEnabled={Boolean(user.webPushEnabled)}
        vapidPublicKey={vapidPublicKey}
      />

      <DeleteAccountCard />
    </div>
  );
}
