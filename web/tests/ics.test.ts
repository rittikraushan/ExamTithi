import assert from "node:assert/strict";
import test from "node:test";

import { buildNoticeIcs, escapeIcsText, formatIcsDate, nextDayIcsDate } from "../src/lib/ics.ts";

test("formatIcsDate and nextDayIcsDate handle month/year rollovers", () => {
  assert.equal(formatIcsDate("2026-12-31"), "20261231");
  assert.equal(nextDayIcsDate("2026-12-31"), "20270101");
  assert.equal(formatIcsDate("not-a-date"), null);
});

test("escapeIcsText escapes RFC 5545 special characters", () => {
  assert.equal(escapeIcsText("Exam; Phase, 1\\2\nLine 2"), "Exam\\; Phase\\, 1\\\\2\\nLine 2");
});

test("buildNoticeIcs generates VEVENTs for validated dates and returns null when empty", () => {
  const empty = buildNoticeIcs({
    id: 1,
    title: "Notice",
    sourceName: "NTA",
    officialUrl: "https://nta.ac.in/n1",
    applicationEndDate: null,
    examDate: null,
  });
  assert.equal(empty, null);

  const ics = buildNoticeIcs(
    {
      id: 42,
      title: "CUET UG 2026",
      sourceName: "NTA CUET",
      officialUrl: "https://cuet.nta.nic.in/notice",
      applicationEndDate: "2026-04-15",
      examDate: "2026-05-20",
    },
    new Date("2026-03-01T10:00:00Z"),
  );
  assert.ok(ics);
  assert.ok(ics.includes("BEGIN:VCALENDAR"));
  assert.ok(ics.includes("DTSTART;VALUE=DATE:20260415"));
  assert.ok(ics.includes("DTEND;VALUE=DATE:20260416"));
  assert.ok(ics.includes("SUMMARY:Last Date: CUET UG 2026 (NTA CUET)"));
  assert.ok(ics.includes("DTSTART;VALUE=DATE:20260520"));
  assert.ok(ics.includes("SUMMARY:Exam Date: CUET UG 2026 (NTA CUET)"));
  assert.ok(ics.includes("END:VCALENDAR"));
});
