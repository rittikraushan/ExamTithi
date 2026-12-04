import { NextRequest, NextResponse } from "next/server";

import {
  hashPassword,
  isAuthConfigured,
  isValidEmail,
  normalizeEmail,
  setSessionCookie,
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
  const rl = checkRateLimit(`signup:${extractClientIp(request.headers)}`, 5, 15 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many signup attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }
  if (!isAuthConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Authentication is not configured on this server." },
      { status: 503 },
    );
  }

  let body: { fullName?: string; email?: string; password?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 },
    );
  }

  const fullName = (body.fullName ?? "").trim();
  const email = normalizeEmail(body.email ?? "");
  const password = body.password ?? "";

  if (fullName.length < 2 || fullName.length > 100) {
    return NextResponse.json(
      { ok: false, error: "Please enter your full name (2 to 100 characters)." },
      { status: 400 },
    );
  }
  if (!isValidEmail(email)) {
    return NextResponse.json(
      { ok: false, error: "Please enter a valid email address." },
      { status: 400 },
    );
  }
  if (password.length < 8 || password.length > 128) {
    return NextResponse.json(
      { ok: false, error: "Password must be between 8 and 128 characters." },
      { status: 400 },
    );
  }

  const existing = await dbQuery<{ id: string }>(
    "SELECT id::text AS id FROM users WHERE email = $1 LIMIT 1",
    [email],
  );
  if (existing.length > 0) {
    return NextResponse.json(
      { ok: false, error: "An account with this email already exists. Please sign in." },
      { status: 409 },
    );
  }

  const passwordHash = hashPassword(password);
  const created = await dbQuery<{ id: string }>(
    `
    INSERT INTO users (auth_provider, full_name, email, password_hash, is_active)
    VALUES ('email', $1, $2, $3, TRUE)
    RETURNING id::text AS id
    `,
    [fullName, email, passwordHash],
  );

  const response = NextResponse.json(
    { ok: true, user: { id: created[0].id, fullName, email } },
    { status: 201 },
  );
  setSessionCookie(response, created[0].id);
  return response;
}
