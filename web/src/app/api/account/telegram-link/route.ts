import { NextResponse } from "next/server";

import {
  generateTelegramLinkCode,
  getSessionUser,
  LINK_CODE_TTL_MINUTES,
} from "@/lib/auth";
import { dbQuery } from "@/lib/db";

export async function POST(): Promise<NextResponse> {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { code, hash } = generateTelegramLinkCode();
  await dbQuery(
    `
    UPDATE users
    SET
      telegram_link_code_hash = $2,
      telegram_link_expires_at = NOW() + ($3 || ' minutes')::interval,
      updated_at = NOW()
    WHERE id = $1::uuid
    `,
    [user.id, hash, String(LINK_CODE_TTL_MINUTES)],
  );

  return NextResponse.json({
    ok: true,
    code,
    expiresMinutes: LINK_CODE_TTL_MINUTES,
  });
}

export async function DELETE(): Promise<NextResponse> {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  await dbQuery(
    `
    UPDATE users
    SET
      telegram_chat_id = NULL,
      telegram_link_code_hash = NULL,
      telegram_link_expires_at = NULL,
      updated_at = NOW()
    WHERE id = $1::uuid
    `,
    [user.id],
  );

  return NextResponse.json({ ok: true });
}
