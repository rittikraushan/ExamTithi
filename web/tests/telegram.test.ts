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
