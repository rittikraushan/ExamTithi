import assert from "node:assert/strict";
import test from "node:test";

import {
  createSessionToken,
  generateTelegramLinkCode,
  hashPassword,
  hashTelegramLinkCode,
  isValidEmail,
  normalizeEmail,
  verifyPassword,
  verifySessionToken,
} from "../src/lib/auth-core.ts";

test("hashPassword and verifyPassword support scrypt round-trip", () => {
  const hashed = hashPassword("ExamTithi#2026");
  assert.ok(hashed.startsWith("scrypt$"));
  assert.equal(verifyPassword("ExamTithi#2026", hashed), true);
  assert.equal(verifyPassword("wrong-password", hashed), false);
  assert.equal(verifyPassword("ExamTithi#2026", "invalid"), false);
});

test("createSessionToken and verifySessionToken enforce signature and expiry", () => {
  const secret = "test-auth-secret-32-chars-minimum-ok";
  const now = 1_700_000_000_000;
  const token = createSessionToken("00000000-0000-0000-0000-000000000042", secret, now);

  const valid = verifySessionToken(token, secret, now + 1000);
  assert.deepEqual(valid?.userId, "00000000-0000-0000-0000-000000000042");

  const tampered = `${token.slice(0, -1)}X`;
  assert.equal(verifySessionToken(tampered, secret, now + 1000), null);
  assert.equal(verifySessionToken(token, "different-secret", now + 1000), null);
  assert.equal(verifySessionToken(token, secret, now + 40 * 24 * 60 * 60 * 1000), null);
});

test("generateTelegramLinkCode produces 8-char code and consistent hash", () => {
  const { code, hash } = generateTelegramLinkCode();
  assert.equal(code.length, 8);
  assert.equal(hash, hashTelegramLinkCode(code.toLowerCase()));
  assert.equal(hash, hashTelegramLinkCode(` ${code.slice(0, 4)}-${code.slice(4)} `));
});

test("normalizeEmail and isValidEmail validate cleanly", () => {
  assert.equal(normalizeEmail("  Rittik@Example.COM "), "rittik@example.com");
  assert.equal(isValidEmail("rittik@example.com"), true);
  assert.equal(isValidEmail("not-an-email"), false);
});
