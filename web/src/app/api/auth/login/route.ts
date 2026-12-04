import { NextRequest, NextResponse } from "next/server";

import {
  isAuthConfigured,
  isValidEmail,
  normalizeEmail,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { checkRateLimit, extractClientIp, isSameOriginRequest } from "@/lib/security";

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!isSameOriginRequest(request.headers)) {
    return NextResponse.json(
      { ok: false, error: "Invalid request origin." },
      { status: 403 },
    );
  }
  const rl = checkRateLimit(`login:${extractClientIp(request.headers)}`, 10, 15 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many login attempts. Please wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }
  if (!isAuthConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Authentication is not configured on this server." },
      { status: 503 },
    );
  }

  let body: { email?: string; password?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 },
    );
  }

  const email = normalizeEmail(body.email ?? "");
  const password = body.password ?? "";

  if (!isValidEmail(email) || !password) {
    return NextResponse.json(
      { ok: false, error: "Please enter a valid email and password." },
      { status: 400 },
    );
  }

  const rows = await dbQuery<{
    id: string;
    auth_provider: string;
    password_hash: string | null;
    is_active: boolean;
  }>(
    `
    SELECT id::text AS id, auth_provider, password_hash, is_active
    FROM users
    WHERE email = $1
    LIMIT 1
    `,
    [email],
  );

  const user = rows[0];
  if (!user || !user.is_active) {
    return NextResponse.json(
      { ok: false, error: "Invalid email or password." },
      { status: 401 },
    );
  }

  if (!user.password_hash) {
    if (user.auth_provider === "google") {
      return NextResponse.json(
        {
          ok: false,
          error: "This account uses Google Sign-In. Please click Continue with Google.",
        },
        { status: 400 },
      );
    }
    return NextResponse.json(
      { ok: false, error: "Invalid email or password." },
      { status: 401 },
    );
  }

  if (!verifyPassword(password, user.password_hash)) {
    return NextResponse.json(
      { ok: false, error: "Invalid email or password." },
      { status: 401 },
    );
  }

  const response = NextResponse.json({ ok: true });
  setSessionCookie(response, user.id);
  return response;
}
