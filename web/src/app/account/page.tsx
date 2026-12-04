import type { Metadata } from "next";
import { redirect } from "next/navigation";

import {
  AccountDashboard,
  type ExamOption,
} from "@/components/AccountDashboard";
import { getSessionUser } from "@/lib/auth";
import { dbQuery } from "@/lib/db";

export const metadata: Metadata = {
  title: "Account & Preferences",
};

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  const [examRows, subRows] = await Promise.all([
    dbQuery<{
      id: string;
      slug: string;
      title: string;
      category: string;
    }>(
      `
      SELECT id::text AS id, slug, title, category
      FROM exams
      ORDER BY title ASC
      `,
    ),
    dbQuery<{
      exam_id: string | null;
      is_enabled: boolean;
    }>(
      `
      SELECT exam_id::text AS exam_id, is_enabled
      FROM subscriptions
      WHERE user_id = $1::uuid
        AND channel = 'telegram'
        AND is_enabled = TRUE
      `,
      [user.id],
    ),
  ]);

  const exams: ExamOption[] = examRows.map((row) => ({
    id: Number(row.id),
    slug: row.slug,
    title: row.title,
    category: row.category,
  }));

  const subscribeAllTelegram = subRows.some((s) => s.exam_id === null);
  const selectedExamIds = subRows
    .map((s) => (s.exam_id ? Number(s.exam_id) : null))
    .filter((id): id is number => id !== null);

  return (
    <AccountDashboard
      user={user}
      exams={exams}
      selectedExamIds={selectedExamIds}
      subscribeAllTelegram={subscribeAllTelegram}
      telegramBotUsername={process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME?.trim()}
      vapidPublicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim()}
    />
  );
}
