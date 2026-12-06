import assert from "node:assert/strict";
import test from "node:test";

import {
  evaluateNoticeEligibility,
  extractAgeBounds,
  inferRequiredQualification,
  type EligibilityNoticeInput,
} from "../src/lib/eligibility.ts";

const SAMPLE_IBPS: EligibilityNoticeInput = {
  id: 1,
  title: "IBPS PO Recruitment 2026 Notification",
  sourceKey: "ibps_portal",
  sourceName: "IBPS Portal",
  sourceCategory: "banking",
  stage: "notification",
  applicationEndDate: "2026-12-20",
  examDate: null,
  officialUrl: "https://www.ibps.in/po",
  eligibilitySummary: "Graduate in any discipline; age 20-30 years",
};

test("inferRequiredQualification and extractAgeBounds parse key eligibility fields", () => {
  assert.equal(inferRequiredQualification(SAMPLE_IBPS), "graduate");
  assert.deepEqual(extractAgeBounds(SAMPLE_IBPS.eligibilitySummary), {
    minAge: 20,
    maxAge: 30,
  });
});

test("evaluateNoticeEligibility returns likely_eligible, not_eligible, and filters cleanly", () => {
  const ok = evaluateNoticeEligibility(
    SAMPLE_IBPS,
    {
      qualification: "graduate",
      age: 24,
      category: "",
      stateCode: "BR",
      onlyOpenDeadlines: true,
    },
    "2026-12-06",
  );
  assert.equal(ok?.verdict, "likely_eligible");

  const underQual = evaluateNoticeEligibility(
    SAMPLE_IBPS,
    {
      qualification: "12th",
      age: 24,
      category: "",
      stateCode: "",
      onlyOpenDeadlines: false,
    },
    "2026-12-06",
  );
  assert.equal(underQual?.verdict, "not_eligible");

  const overAge = evaluateNoticeEligibility(
    SAMPLE_IBPS,
    {
      qualification: "graduate",
      age: 35,
      category: "",
      stateCode: "",
      onlyOpenDeadlines: false,
    },
    "2026-12-06",
  );
  assert.equal(overAge?.verdict, "not_eligible");

  const closedFiltered = evaluateNoticeEligibility(
    SAMPLE_IBPS,
    {
      qualification: "graduate",
      age: 24,
      category: "",
      stateCode: "",
      onlyOpenDeadlines: true,
    },
    "2026-12-25",
  );
  assert.equal(closedFiltered, null);
});
