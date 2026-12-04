import assert from "node:assert/strict";
import test from "node:test";

import { isAdminUser } from "../src/lib/auth-core.ts";

test("isAdminUser grants access only to admin role or configured ADMIN_EMAIL", () => {
  assert.equal(isAdminUser(null, "owner@example.com"), false);
  assert.equal(
    isAdminUser({ role: "admin", email: "anyone@example.com" }, undefined),
    true,
  );
  assert.equal(
    isAdminUser({ role: "subscriber", email: "Owner@Example.com" }, "owner@example.com"),
    true,
  );
  assert.equal(
    isAdminUser({ role: "subscriber", email: "student@example.com" }, "owner@example.com"),
    false,
  );
  assert.equal(
    isAdminUser({ role: "subscriber", email: "owner@example.com" }, ""),
    false,
  );
});
