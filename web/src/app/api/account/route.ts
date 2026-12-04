import { NextRequest, NextResponse } from "next/server";

import { clearSessionCookie, getSessionUser } from "@/lib/auth";
import { dbQuery, getDbPool } from "@/lib/db";
import { isSameOriginRequest } from "@/lib/security";

export async function GET(): Promise<NextResponse> {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const subs = await dbQuery<{
    id: string;
    exam_id: string | null;
    category: string | null;
    state_code: string | null;
    channel: string;
    is_enabled: boolean;
  }>(
    `
    SELECT
      id::text AS id,
      exam_id::text AS exam_id,
      category,
      state_code,
      channel,
      is_enabled
    FROM subscriptions
    WHERE user_id = $1::uuid
    ORDER BY id ASC
    `,
    [user.id],
  );

  return NextResponse.json({
    ok: true,
    user,
    subscriptions: subs.map((s) => ({
      id: Number(s.id),
      examId: s.exam_id ? Number(s.exam_id) : null,
      category: s.category,
      stateCode: s.state_code,
      channel: s.channel,
      isEnabled: s.is_enabled,
    })),
  });
}

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  if (!isSameOriginRequest(request.headers)) {
    return NextResponse.json({ ok: false, error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    fullName?: string;
    stateCode?: string | null;
    categoryPref?: string | null;
    qualificationPref?: string | null;
    examIds?: number[];
    subscribeAllTelegram?: boolean;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 },
    );
  }

  const fullName =
    body.fullName !== undefined ? body.fullName.trim() : (user.fullName ?? "");
  if (fullName.length < 2 || fullName.length > 100) {
    return NextResponse.json(
      { ok: false, error: "Full name must be 2 to 100 characters." },
      { status: 400 },
    );
  }

  const stateCode = body.stateCode ? body.stateCode.trim().slice(0, 32) : null;
  const categoryPref = body.categoryPref
    ? body.categoryPref.trim().slice(0, 32)
    : null;
  const qualificationPref = body.qualificationPref
    ? body.qualificationPref.trim().slice(0, 64)
    : null;
  const examIds = Array.isArray(body.examIds)
    ? Array.from(
        new Set(
          body.examIds
            .map((id) => Number(id))
            .filter((id) => Number.isInteger(id) && id > 0),
        ),
      )
    : [];
  const subscribeAllTelegram = Boolean(body.subscribeAllTelegram);

  const client = await getDbPool().connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `
      UPDATE users
      SET
        full_name = $2,
        state_code = $3,
        category_pref = $4,
        qualification_pref = $5,
        updated_at = NOW()
      WHERE id = $1::uuid
      `,
      [user.id, fullName, stateCode, categoryPref, qualificationPref],
    );

    await client.query(
      `
      DELETE FROM subscriptions
      WHERE user_id = $1::uuid
        AND channel IN ('telegram', 'web_push')
      `,
      [user.id],
    );

    const channels = user.webPushEnabled ? ["telegram", "web_push"] : ["telegram"];

    for (const channel of channels) {
      if (subscribeAllTelegram) {
        await client.query(
          `
          INSERT INTO subscriptions (
            user_id, exam_id, category, state_code, channel, is_enabled
          )
          VALUES ($1::uuid, NULL, $2, $3, $4, TRUE)
          `,
          [user.id, categoryPref, stateCode, channel],
        );
      } else {
        for (const examId of examIds) {
          await client.query(
            `
            INSERT INTO subscriptions (
              user_id, exam_id, category, state_code, channel, is_enabled
            )
            VALUES ($1::uuid, $2, NULL, $3, $4, TRUE)
            ON CONFLICT (
              user_id,
              COALESCE(exam_id, -1),
              COALESCE(category, ''),
              COALESCE(state_code, ''),
              channel
            )
            DO UPDATE SET is_enabled = TRUE, updated_at = NOW()
            `,
            [user.id, examId, stateCode, channel],
          );
        }
      }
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

export async function DELETE(request: NextRequest): Promise<NextResponse> {
  if (!isSameOriginRequest(request.headers)) {
    return NextResponse.json({ ok: false, error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  let body: { confirm?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    body = {};
  }

  if (body.confirm !== "DELETE") {
    return NextResponse.json(
      { ok: false, error: "Type DELETE to confirm permanent account deletion." },
      { status: 400 },
    );
  }

  await dbQuery("DELETE FROM users WHERE id = $1::uuid", [user.id]);

  const response = NextResponse.json({ ok: true });
  clearSessionCookie(response);
  return response;
}
