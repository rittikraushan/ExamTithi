import assert from "node:assert/strict";
import test from "node:test";

import {
  checkRateLimit,
  extractClientIp,
  isSameOriginRequest,
} from "../src/lib/security.ts";

test("checkRateLimit enforces maxRequests and resets after window", () => {
  const key = `test-rl-${Date.now()}`;
  const t0 = 1_700_000_000_000;
  assert.equal(checkRateLimit(key, 2, 60_000, t0).allowed, true);
  assert.equal(checkRateLimit(key, 2, 60_000, t0 + 100).allowed, true);
  const blocked = checkRateLimit(key, 2, 60_000, t0 + 200);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 59);

  // After window expires, counter resets
  assert.equal(checkRateLimit(key, 2, 60_000, t0 + 61_000).allowed, true);
});

test("extractClientIp reads first forwarded IP cleanly", () => {
  const h = new Headers({ "x-forwarded-for": "203.0.113.10, 10.0.0.1" });
  assert.equal(extractClientIp(h), "203.0.113.10");
});

test("isSameOriginRequest blocks cross-site Origin and allows same-site", () => {
  const sameOrigin = new Headers({
    origin: "https://examtithi.vercel.app",
    host: "examtithi.vercel.app",
  });
  assert.equal(isSameOriginRequest(sameOrigin), true);

  const crossOrigin = new Headers({
    origin: "https://evil.example",
    host: "examtithi.vercel.app",
  });
  assert.equal(isSameOriginRequest(crossOrigin, "https://examtithi.vercel.app"), false);
});
