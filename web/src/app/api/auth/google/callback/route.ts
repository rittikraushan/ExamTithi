import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

import {
  GOOGLE_OAUTH_STATE_COOKIE,
  isAuthConfigured,
  isGoogleOAuthConfigured,
  normalizeEmail,
  setSessionCookie,
} from "@/lib/auth";
import { dbQuery } from "@/lib/db";

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
}

interface GoogleUserInfo {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const origin = (
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || request.nextUrl.origin
  ).replace(/\/$/, "");

  const failRedirect = (reason: string) => {
    const res = NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(reason)}`);
    res.cookies.set(GOOGLE_OAUTH_STATE_COOKIE, "", { path: "/", maxAge: 0 });
    return res;
  };

  if (!isAuthConfigured() || !isGoogleOAuthConfigured()) {
    return failRedirect("google_not_configured");
  }

  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const expectedState = request.cookies.get(GOOGLE_OAUTH_STATE_COOKIE)?.value;

  if (!code || !state || !expectedState) {
    return failRedirect("google_state_mismatch");
  }

  const actualBuf = Buffer.from(state, "utf8");
  const expectedBuf = Buffer.from(expectedState, "utf8");
  if (
    actualBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(actualBuf, expectedBuf)
  ) {
    return failRedirect("google_state_mismatch");
  }

  const redirectUri = `${origin}/api/auth/google/callback`;
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
      client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });

  if (!tokenRes.ok) {
    return failRedirect("google_token_failed");
  }
  const tokenJson = (await tokenRes.json()) as GoogleTokenResponse;
  if (!tokenJson.access_token) {
    return failRedirect("google_token_failed");
  }

  const userRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
  });
  if (!userRes.ok) {
    return failRedirect("google_profile_failed");
  }

  const profile = (await userRes.json()) as GoogleUserInfo;
  if (!profile.sub || !profile.email || profile.email_verified === false) {
    return failRedirect("google_unverified_email");
  }

  const email = normalizeEmail(profile.email);
  const fullName = (profile.name ?? email.split("@")[0]).trim().slice(0, 100);

  const existing = await dbQuery<{ id: string }>(
    `
    SELECT id::text AS id
    FROM users
    WHERE google_sub = $1 OR email = $2
    LIMIT 1
    `,
    [profile.sub, email],
  );

  let userId: string;
  if (existing.length > 0) {
    userId = existing[0].id;
    await dbQuery(
      `
      UPDATE users
      SET
        google_sub = COALESCE(google_sub, $2),
        full_name = COALESCE(NULLIF(full_name, ''), $3),
        is_active = TRUE,
        updated_at = NOW()
      WHERE id = $1::uuid
      `,
      [userId, profile.sub, fullName],
    );
  } else {
    const inserted = await dbQuery<{ id: string }>(
      `
      INSERT INTO users (auth_provider, google_sub, email, full_name, is_active)
      VALUES ('google', $1, $2, $3, TRUE)
      RETURNING id::text AS id
      `,
      [profile.sub, email, fullName],
    );
    userId = inserted[0].id;
  }

  const response = NextResponse.redirect(`${origin}/account`);
  response.cookies.set(GOOGLE_OAUTH_STATE_COOKIE, "", { path: "/", maxAge: 0 });
  setSessionCookie(response, userId);
  return response;
}
