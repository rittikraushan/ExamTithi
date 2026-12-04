import { NextRequest, NextResponse } from "next/server";

import { getSessionUser } from "@/lib/auth";
import { getDbPool } from "@/lib/db";

interface PushSubscriptionPayload {
  endpoint?: string;
  keys?: {
    p256dh?: string;
    auth?: string;
  };
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  let body: PushSubscriptionPayload;
  try {
    body = (await request.json()) as PushSubscriptionPayload;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid push subscription payload." },
      { status: 400 },
    );
  }

  const endpoint = body.endpoint?.trim() ?? "";
  const p256dh = body.keys?.p256dh?.trim() ?? "";
  const auth = body.keys?.auth?.trim() ?? "";

  if (!endpoint.startsWith("https://") || !p256dh || !auth) {
    return NextResponse.json(
      { ok: false, error: "Valid HTTPS push endpoint and keys are required." },
      { status: 400 },
    );
  }

  const subscriptionJson = JSON.stringify({
    endpoint,
    keys: { p256dh, auth },
  });

  const client = await getDbPool().connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `
      UPDATE users
      SET web_push_subscription = $2::jsonb, updated_at = NOW()
      WHERE id = $1::uuid
      `,
      [user.id, subscriptionJson],
    );

    // Mirror existing enabled telegram exam selections, or create a default
    // category/state subscription for web_push if none exist yet.
    const existingTg = await client.query<{
      exam_id: string | null;
      category: string | null;
      state_code: string | null;
    }>(
      `
      SELECT exam_id::text AS exam_id, category, state_code
      FROM subscriptions
      WHERE user_id = $1::uuid
        AND channel = 'telegram'
        AND is_enabled = TRUE
      `,
      [user.id],
    );

    await client.query(
      `
      DELETE FROM subscriptions
      WHERE user_id = $1::uuid
        AND channel = 'web_push'
      `,
      [user.id],
    );

    if (existingTg.rows.length > 0) {
      for (const row of existingTg.rows) {
        await client.query(
          `
          INSERT INTO subscriptions (
            user_id, exam_id, category, state_code, channel, is_enabled
          )
          VALUES ($1::uuid, $2, $3, $4, 'web_push', TRUE)
          ON CONFLICT (
            user_id,
            COALESCE(exam_id, -1),
            COALESCE(category, ''),
            COALESCE(state_code, ''),
            channel
          )
          DO UPDATE SET is_enabled = TRUE, updated_at = NOW()
          `,
          [
            user.id,
            row.exam_id ? Number(row.exam_id) : null,
            row.category,
            row.state_code,
          ],
        );
      }
    } else {
      await client.query(
        `
        INSERT INTO subscriptions (
          user_id, exam_id, category, state_code, channel, is_enabled
        )
        VALUES ($1::uuid, NULL, $2, $3, 'web_push', TRUE)
        `,
        [user.id, user.categoryPref, user.stateCode],
      );
    }

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(): Promise<NextResponse> {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const client = await getDbPool().connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `
      UPDATE users
      SET web_push_subscription = NULL, updated_at = NOW()
      WHERE id = $1::uuid
      `,
      [user.id],
    );
    await client.query(
      `
      UPDATE subscriptions
      SET is_enabled = FALSE, updated_at = NOW()
      WHERE user_id = $1::uuid
        AND channel = 'web_push'
      `,
      [user.id],
    );
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  return NextResponse.json({ ok: true });
}
