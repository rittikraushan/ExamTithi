import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

import {
  GOOGLE_OAUTH_STATE_COOKIE,
  isAuthConfigured,
  isGoogleOAuthConfigured,
} from "@/lib/auth";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const origin = process.env.NEXT_PUBLIC_SITE_URL?.trim() || request.nextUrl.origin;

  if (!isAuthConfigured() || !isGoogleOAuthConfigured()) {
    return NextResponse.redirect(`${origin}/login?error=google_not_configured`);
  }

  const clientId = process.env.GOOGLE_CLIENT_ID!.trim();
  const state = crypto.randomBytes(24).toString("hex");
  const redirectUri = `${origin.replace(/\/$/, "")}/api/auth/google/callback`;

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("prompt", "select_account");

  const response = NextResponse.redirect(authUrl.toString());
  response.cookies.set(GOOGLE_OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  return response;
}
