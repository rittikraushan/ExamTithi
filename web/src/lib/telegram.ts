import crypto from "node:crypto";

export const EXAM_CATEGORIES = [
  "board",
  "upsc",
  "ssc",
  "banking",
  "railways",
  "nta",
  "state_psc",
  "university",
  "scholarship",
] as const;

export interface TelegramUpdate {
  update_id?: number;
  message?: {
    message_id?: number;
    text?: string;
    chat?: {
      id: number;
      type?: string;
    };
  };
}

export interface TelegramDb {
  upsertTelegramUser(chatId: number): Promise<string>;
  linkTelegramAccount?(
    chatId: number,
    codeHash: string,
  ): Promise<{ linked: boolean; displayName?: string }>;
  listCategoryCounts(): Promise<Array<{ category: string; count: number }>>;
  subscribeTelegram(userId: string, category: string | null): Promise<void>;
  stopTelegram(userId: string): Promise<number>;
}

export function hashLinkCode(rawCode: string): string {
  const normalized = rawCode
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  return crypto.createHash("sha256").update(normalized).digest("hex");
}

export function verifySecretToken(
  headerValue: string | null,
  expectedSecret: string | undefined,
): boolean {
  if (!headerValue || !expectedSecret) {
    return false;
  }
  const actual = Buffer.from(headerValue.trim(), "utf8");
  const expected = Buffer.from(expectedSecret.trim(), "utf8");
  if (actual.length === 0 || actual.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(actual, expected);
}

export function parseBotCommand(text: string): { command: string; arg: string } {
  const trimmed = text.trim();
  if (!trimmed.startsWith("/")) {
    return { command: "", arg: trimmed };
  }
  const [rawCmd, ...rest] = trimmed.split(/\s+/);
  const command = rawCmd.split("@")[0].toLowerCase();
  return { command, arg: rest.join(" ").trim().toLowerCase() };
}

export async function handleTelegramUpdate(
  update: TelegramUpdate,
  db: TelegramDb,
): Promise<{ chatId: number; reply: string } | null> {
  const chatId = update.message?.chat?.id;
  const text = update.message?.text;
  if (typeof chatId !== "number" || typeof text !== "string") {
    return null;
  }

  const { command, arg } = parseBotCommand(text);

  if ((command === "/link" || command === "/start") && arg) {
    if (!db.linkTelegramAccount) {
      return {
        chatId,
        reply: "Account linking is not enabled right now.",
      };
    }
    const result = await db.linkTelegramAccount(chatId, hashLinkCode(arg));
    if (!result.linked) {
      return {
        chatId,
        reply:
          "Invalid or expired link code. Generate a fresh code on ExamTithi (/account) and send /link <CODE>.",
      };
    }
    const label = result.displayName ? ` (${result.displayName})` : "";
    return {
      chatId,
      reply: `Linked to your ExamTithi account${label}! Alerts for your saved exam preferences will arrive here. Use /stop anytime to pause.`,
    };
  }

  if (command === "/start") {
    await db.upsertTelegramUser(chatId);
    return {
      chatId,
      reply: [
        "Welcome to ExamTithi!",
        "Get official Indian exam dates, admit cards, results, and deadline alerts.",
        "",
        "Commands:",
        "/exams - View active exam categories",
        "/subscribe all - Subscribe to all official notices",
        "/subscribe <category> - e.g. /subscribe nta",
        "/link <CODE> - Link your ExamTithi web account",
        "/stop - Pause Telegram notifications",
      ].join("\n"),
    };
  }

  if (command === "/exams") {
    const counts = await db.listCategoryCounts();
    const countMap = new Map(counts.map((c) => [c.category, c.count]));
    const lines = ["Available ExamTithi categories:"];
    for (const cat of EXAM_CATEGORIES) {
      const n = countMap.get(cat) ?? 0;
      lines.push(`- ${cat} (${n} active sources)`);
    }
    lines.push("", "Use /subscribe <category> or /subscribe all");
    return { chatId, reply: lines.join("\n") };
  }

  if (command === "/subscribe") {
    const userId = await db.upsertTelegramUser(chatId);
    if (!arg || arg === "all") {
      await db.subscribeTelegram(userId, null);
      return {
        chatId,
        reply: "Subscribed to ALL ExamTithi categories. Use /stop anytime to pause.",
      };
    }
    if (!EXAM_CATEGORIES.includes(arg as (typeof EXAM_CATEGORIES)[number])) {
      return {
        chatId,
        reply: `Unknown category '${arg}'. Valid: ${EXAM_CATEGORIES.join(", ")}, or 'all'.`,
      };
    }
    await db.subscribeTelegram(userId, arg);
    return {
      chatId,
      reply: `Subscribed to '${arg}' notices on ExamTithi. Use /stop anytime to pause.`,
    };
  }

  if (command === "/stop") {
    const userId = await db.upsertTelegramUser(chatId);
    const disabledCount = await db.stopTelegram(userId);
    return {
      chatId,
      reply:
        disabledCount > 0
          ? "Telegram notifications paused. Use /subscribe all anytime to resume."
          : "You have no active Telegram subscriptions. Use /subscribe all to start.",
    };
  }

  return {
    chatId,
    reply: "Unknown command. Try /start, /exams, /subscribe, or /stop.",
  };
}

export async function sendTelegramReply(
  botToken: string,
  chatId: number,
  text: string,
): Promise<void> {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
    }),
  });
  if (!res.ok) {
    throw new Error(`Telegram sendMessage failed with HTTP ${res.status}`);
  }
}
