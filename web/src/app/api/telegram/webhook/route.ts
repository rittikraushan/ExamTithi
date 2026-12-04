import { NextRequest, NextResponse } from "next/server";

import { dbQuery, getDbPool } from "@/lib/db";
import {
  handleTelegramUpdate,
  sendTelegramReply,
  type TelegramDb,
  type TelegramUpdate,
  verifySecretToken,
} from "@/lib/telegram";

const pgTelegramDb: TelegramDb = {
  async upsertTelegramUser(chatId: number): Promise<string> {
    const rows = await dbQuery<{ id: string }>(
      `
      INSERT INTO users (auth_provider, telegram_chat_id, is_active)
      VALUES ('telegram', $1, TRUE)
      ON CONFLICT (telegram_chat_id) DO UPDATE SET
        is_active = TRUE,
        updated_at = NOW()
      RETURNING id::text AS id
      `,
      [chatId],
    );
    return rows[0].id;
  },

  async linkTelegramAccount(
    chatId: number,
    codeHash: string,
  ): Promise<{ linked: boolean; displayName?: string }> {
    const client = await getDbPool().connect();
    try {
      await client.query("BEGIN");
      const targetRes = await client.query<{
        id: string;
        full_name: string | null;
        email: string | null;
      }>(
        `
        SELECT id::text AS id, full_name, email
        FROM users
        WHERE telegram_link_code_hash = $1
          AND telegram_link_expires_at > NOW()
          AND is_active = TRUE
        LIMIT 1
        FOR UPDATE
        `,
        [codeHash],
      );
      const target = targetRes.rows[0];
      if (!target) {
        await client.query("ROLLBACK");
        return { linked: false };
      }

      // If this chatId was previously registered as an unlinked Telegram-only stub,
      // move its subscriptions and release telegram_chat_id so linking never conflicts.
      const existingStubRes = await client.query<{ id: string }>(
        `
        SELECT id::text AS id
        FROM users
        WHERE telegram_chat_id = $1
          AND id <> $2::uuid
        LIMIT 1
        FOR UPDATE
        `,
        [chatId, target.id],
      );
      const stub = existingStubRes.rows[0];
      if (stub) {
        await client.query(
          `
          UPDATE users
          SET telegram_chat_id = NULL, is_active = FALSE, updated_at = NOW()
          WHERE id = $1::uuid
          `,
          [stub.id],
        );
      }

      await client.query(
        `
        UPDATE users
        SET
          telegram_chat_id = $2,
          telegram_link_code_hash = NULL,
          telegram_link_expires_at = NULL,
          updated_at = NOW()
        WHERE id = $1::uuid
        `,
        [target.id, chatId],
      );

      await client.query("COMMIT");
      return {
        linked: true,
        displayName: target.full_name || target.email || undefined,
      };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  async listCategoryCounts(): Promise<Array<{ category: string; count: number }>> {
    const rows = await dbQuery<{ category: string; count: string }>(
      `
      SELECT category, COUNT(*)::text AS count
      FROM sources
      WHERE is_active = TRUE
      GROUP BY category
      `,
    );
    return rows.map((r) => ({ category: r.category, count: Number(r.count) }));
  },

  async subscribeTelegram(userId: string, category: string | null): Promise<void> {
    await dbQuery(
      `
      INSERT INTO subscriptions (user_id, exam_id, category, state_code, channel, is_enabled)
      VALUES ($1::uuid, NULL, $2, NULL, 'telegram', TRUE)
      ON CONFLICT (
        user_id,
        COALESCE(exam_id, -1),
        COALESCE(category, ''),
        COALESCE(state_code, ''),
        channel
      )
      DO UPDATE SET is_enabled = TRUE, updated_at = NOW()
      `,
      [userId, category],
    );
  },

  async stopTelegram(userId: string): Promise<number> {
    const rows = await dbQuery<{ id: string }>(
      `
      UPDATE subscriptions
      SET is_enabled = FALSE, updated_at = NOW()
      WHERE user_id = $1::uuid AND channel = 'telegram' AND is_enabled = TRUE
      RETURNING id::text AS id
      `,
      [userId],
    );
    return rows.length;
  },
};

export async function POST(request: NextRequest): Promise<NextResponse> {
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!expectedSecret) {
    return NextResponse.json(
      { ok: false, error: "Webhook secret is not configured" },
      { status: 503 },
    );
  }

  const headerToken = request.headers.get("x-telegram-bot-api-secret-token");
  if (!verifySecretToken(headerToken, expectedSecret)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  let update: TelegramUpdate;
  try {
    update = (await request.json()) as TelegramUpdate;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  const outcome = await handleTelegramUpdate(update, pgTelegramDb);
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (
    outcome &&
    botToken &&
    botToken !== "123456789:your-telegram-bot-token-here"
  ) {
    await sendTelegramReply(botToken, outcome.chatId, outcome.reply);
  }

  return NextResponse.json({ ok: true });
}
