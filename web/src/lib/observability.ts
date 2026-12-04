import crypto from "node:crypto";

interface SentryDsnParts {
  endpoint: string;
  publicKey: string;
}

export function parseSentryDsn(dsn: string | undefined): SentryDsnParts | null {
  const trimmed = dsn?.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const url = new URL(trimmed);
    const projectId = url.pathname.replace(/^\/+/, "");
    const publicKey = url.username;
    if (!projectId || !publicKey) {
      return null;
    }
    return {
      endpoint: `${url.protocol}//${url.host}/api/${projectId}/envelope/`,
      publicKey,
    };
  } catch {
    return null;
  }
}

export async function reportErrorToSentry(
  error: unknown,
  context: Record<string, string | number | boolean> = {},
): Promise<boolean> {
  const parsed = parseSentryDsn(process.env.SENTRY_DSN);
  if (!parsed) {
    return false;
  }

  const eventId = crypto.randomUUID().replace(/-/g, "");
  const message =
    error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  const stack = error instanceof Error ? error.stack?.slice(0, 2000) : undefined;

  const header = JSON.stringify({
    event_id: eventId,
    sent_at: new Date().toISOString(),
    dsn: process.env.SENTRY_DSN?.trim(),
  });
  const itemHeader = JSON.stringify({ type: "event" });
  const payload = JSON.stringify({
    event_id: eventId,
    timestamp: Math.floor(Date.now() / 1000),
    platform: "javascript",
    level: "error",
    environment: process.env.NODE_ENV || "production",
    message: message.slice(0, 500),
    extra: {
      ...context,
      stack,
    },
  });

  try {
    const res = await fetch(parsed.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-sentry-envelope",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${parsed.publicKey}, sentry_client=examtithi/0.1`,
      },
      body: `${header}\n${itemHeader}\n${payload}\n`,
    });
    return res.ok;
  } catch {
    return false;
  }
}
