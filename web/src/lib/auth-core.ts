import crypto from "node:crypto";

export const SESSION_COOKIE_NAME = "examtithi_session";
export const GOOGLE_OAUTH_STATE_COOKIE = "examtithi_google_state";
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
export const LINK_CODE_TTL_MINUTES = 15;

const LINK_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export interface SessionPayload {
  userId: string;
  exp: number;
}

export interface AuthenticatedUser {
  id: string;
  fullName: string | null;
  email: string | null;
  authProvider: "email" | "google" | "telegram";
  role: "subscriber" | "admin";
  telegramChatId: string | null;
  webPushEnabled?: boolean;
  stateCode: string | null;
  categoryPref: string | null;
  qualificationPref: string | null;
}

export function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret) {
    throw new Error("AUTH_SECRET is not configured");
  }
  return secret;
}

export function isAuthConfigured(): boolean {
  return Boolean(process.env.AUTH_SECRET?.trim());
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim(),
  );
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) {
    return false;
  }
  const expectedBuf = Buffer.from(expectedHex, "hex");
  const actualBuf = crypto.scryptSync(password, salt, 64);
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

function signHmac(data: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(data).digest("base64url");
}

export function createSessionToken(
  userId: string,
  secret: string,
  nowMs: number = Date.now(),
): string {
  const payload: SessionPayload = {
    userId,
    exp: nowMs + SESSION_TTL_SECONDS * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const sig = signHmac(encoded, secret);
  return `${encoded}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined,
  secret: string,
  nowMs: number = Date.now(),
): SessionPayload | null {
  if (!token) {
    return null;
  }
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) {
    return null;
  }
  const encoded = token.slice(0, dotIdx);
  const actualSig = token.slice(dotIdx + 1);
  if (!encoded || !actualSig) {
    return null;
  }
  const expectedSig = signHmac(encoded, secret);
  const actualBuf = Buffer.from(actualSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (actualBuf.length !== expectedBuf.length) {
    return null;
  }
  if (!crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as Partial<SessionPayload>;
    if (
      typeof parsed.userId !== "string" ||
      typeof parsed.exp !== "number" ||
      parsed.exp <= nowMs
    ) {
      return null;
    }
    return { userId: parsed.userId, exp: parsed.exp };
  } catch {
    return null;
  }
}

export function hashTelegramLinkCode(rawCode: string): string {
  const normalized = rawCode
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  return crypto.createHash("sha256").update(normalized).digest("hex");
}

export function generateTelegramLinkCode(): { code: string; hash: string } {
  const bytes = crypto.randomBytes(8);
  let code = "";
  for (let i = 0; i < 8; i += 1) {
    code += LINK_CODE_ALPHABET[bytes[i] % LINK_CODE_ALPHABET.length];
  }
  return {
    code,
    hash: hashTelegramLinkCode(code),
  };
}

export function isAdminUser(
  user: Pick<AuthenticatedUser, "role" | "email"> | null | undefined,
  adminEmailEnv: string | undefined = process.env.ADMIN_EMAIL,
): boolean {
  if (!user) {
    return false;
  }
  if (user.role === "admin") {
    return true;
  }
  const configuredEmail = adminEmailEnv?.trim().toLowerCase();
  if (!configuredEmail || !user.email) {
    return false;
  }
  return user.email.trim().toLowerCase() === configuredEmail;
}
