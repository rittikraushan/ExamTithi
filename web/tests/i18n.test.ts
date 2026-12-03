import assert from "node:assert/strict";
import test from "node:test";

import {
  daysUntilDeadline,
  escapeXml,
  formatDateChip,
  formatReadableDate,
  getCategoryLabel,
  getMessages,
  getStageLabel,
} from "../src/lib/i18n.ts";

test("formatDateChip and formatReadableDate format ISO dates cleanly", () => {
  assert.deepEqual(formatDateChip("2026-11-23"), { day: "23", month: "Nov" });
  assert.equal(formatReadableDate("2026-11-23"), "23 Nov 2026");
  assert.equal(formatReadableDate(null), "Not specified in notice");
});

test("daysUntilDeadline computes open, closing soon, today, and closed", () => {
  const now = new Date("2026-12-04T00:00:00Z");
  assert.deepEqual(daysUntilDeadline("2026-12-04", now), {
    days: 0,
    label: "Closes today",
    tone: "soon",
  });
  assert.deepEqual(daysUntilDeadline("2026-12-07", now), {
    days: 3,
    label: "3 days left",
    tone: "soon",
  });
  assert.deepEqual(daysUntilDeadline("2026-12-20", now), {
    days: 16,
    label: "16 days left",
    tone: "open",
  });
  assert.equal(daysUntilDeadline("2026-12-01", now)?.tone, "closed");
});

test("escapeXml and stage/category labels work safely", () => {
  assert.equal(
    escapeXml('A & B <test> "q" \'s\''),
    "A &amp; B &lt;test&gt; &quot;q&quot; &apos;s&apos;",
  );
  assert.equal(getStageLabel("correction_extension"), "Date Extended");
  assert.equal(getCategoryLabel("nta"), "NTA & Counselling");
  assert.equal(getMessages("en").siteName, "ExamTithi");
});
