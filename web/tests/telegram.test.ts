import assert from "node:assert/strict";
import test from "node:test";

import {
  handleTelegramUpdate,
  parseBotCommand,
  verifySecretToken,
  type TelegramDb,
} from "../src/lib/telegram.ts";

test("verifySecretToken enforces exact constant-time match", () => {
  assert.equal(verifySecretToken("my-secret-123", "my-secret-123"), true);
  assert.equal(verifySecretToken("wrong", "my-secret-123"), false);
  assert.equal(verifySecretToken(null, "my-secret-123"), false);
  assert.equal(verifySecretToken("my-secret-123", undefined), false);
});

test("parseBotCommand strips bot mention and normalizes args", () => {
  assert.deepEqual(parseBotCommand("/subscribe@ExamTithiBot NTA"), {
    command: "/subscribe",
    arg: "nta",
  });
});

test("handleTelegramUpdate handles /start, /exams, /subscribe, and /stop", async () => {
  const subs = new Set<string>();
  const mockDb: TelegramDb = {
    async upsertTelegramUser() {
      return "00000000-0000-0000-0000-000000000011";
    },
    async listCategoryCounts() {
      return [{ category: "nta", count: 3 }];
    },
    async subscribeTelegram(_userId, category) {
      subs.add(category ?? "all");
    },
    async stopTelegram() {
      const count = subs.size;
      subs.clear();
      return count;
    },
  };

  const startRes = await handleTelegramUpdate(
    { message: { chat: { id: 12345 }, text: "/start" } },
    mockDb,
  );
  assert.ok(startRes?.reply.includes("Welcome to ExamTithi"));

  const examsRes = await handleTelegramUpdate(
    { message: { chat: { id: 12345 }, text: "/exams" } },
    mockDb,
  );
  assert.ok(examsRes?.reply.includes("nta (3 active sources)"));

  const subRes = await handleTelegramUpdate(
    { message: { chat: { id: 12345 }, text: "/subscribe nta" } },
    mockDb,
  );
  assert.ok(subRes?.reply.includes("Subscribed to 'nta'"));
  assert.equal(subs.has("nta"), true);

  const stopRes = await handleTelegramUpdate(
    { message: { chat: { id: 12345 }, text: "/stop" } },
    mockDb,
  );
  assert.ok(stopRes?.reply.includes("paused"));
  assert.equal(subs.size, 0);
});

test("handleTelegramUpdate links web account via /link <CODE> and /start <CODE>", async () => {
  const { hashLinkCode } = await import("../src/lib/telegram.ts");
  const expectedHash = hashLinkCode("AB12CD34");
  const mockDb: TelegramDb = {
    async upsertTelegramUser() {
      return "00000000-0000-0000-0000-000000000011";
    },
    async linkTelegramAccount(_chatId, codeHash) {
      if (codeHash === expectedHash) {
        return { linked: true, displayName: "Rittik Raushan" };
      }
      return { linked: false };
    },
    async listCategoryCounts() {
      return [];
    },
    async subscribeTelegram() {},
    async stopTelegram() {
      return 0;
    },
  };

  const validRes = await handleTelegramUpdate(
    { message: { chat: { id: 999 }, text: "/link ab12cd34" } },
    mockDb,
  );
  assert.ok(validRes?.reply.includes("Linked to your ExamTithi account (Rittik Raushan)"));

  const deepLinkRes = await handleTelegramUpdate(
    { message: { chat: { id: 999 }, text: "/start AB12CD34" } },
    mockDb,
  );
  assert.ok(deepLinkRes?.reply.includes("Linked to your ExamTithi account"));

  const invalidRes = await handleTelegramUpdate(
    { message: { chat: { id: 999 }, text: "/link WRONG999" } },
    mockDb,
  );
  assert.ok(invalidRes?.reply.includes("Invalid or expired link code"));
});
