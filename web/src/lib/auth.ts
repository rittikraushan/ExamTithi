import { cookies } from "next/headers";
import type { NextResponse } from "next/server";

import {
  type AuthenticatedUser,
  createSessionToken,
  getAuthSecret,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  verifySessionToken,
} from "@/lib/auth-core";
import { dbQuery } from "@/lib/db";

export * from "@/lib/auth-core";

export function setSessionCookie(response: NextResponse, userId: string): void {
  const token = createSessionToken(userId, getAuthSecret());
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function getSessionUser(): Promise<AuthenticatedUser | null> {
  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret || !process.env.DATABASE_URL?.trim()) {
    return null;
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(token, secret);
  if (!session) {
    return null;
  }

  try {
    const rows = await dbQuery<{
      id: string;
      full_name: string | null;
      email: string | null;
      auth_provider: "email" | "google" | "telegram";
      role: "subscriber" | "admin";
      telegram_chat_id: string | null;
      has_web_push: boolean;
      state_code: string | null;
      category_pref: string | null;
      qualification_pref: string | null;
    }>(
      `
      SELECT
        id::text AS id,
        full_name,
        email,
        auth_provider,
        role,
        telegram_chat_id::text AS telegram_chat_id,
        (web_push_subscription IS NOT NULL) AS has_web_push,
        state_code,
        category_pref,
        qualification_pref
      FROM users
      WHERE id = $1::uuid
        AND is_active = TRUE
      LIMIT 1
      `,
      [session.userId],
    );
    const row = rows[0];
    if (!row) {
      return null;
    }
    return {
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      authProvider: row.auth_provider,
      role: row.role,
      telegramChatId: row.telegram_chat_id,
      webPushEnabled: Boolean(row.has_web_push),
      stateCode: row.state_code,
      categoryPref: row.category_pref,
      qualificationPref: row.qualification_pref,
    };
  } catch {
    return null;
  }
}
