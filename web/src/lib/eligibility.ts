export type QualificationLevel =
  | ""
  | "10th"
  | "12th"
  | "graduate"
  | "postgraduate";

export type EligibilityVerdict = "likely_eligible" | "check_official" | "not_eligible";

export interface EligibilityInput {
  qualification: QualificationLevel;
  age: number | null;
  category: string;
  stateCode: string;
  onlyOpenDeadlines: boolean;
}

export interface EligibilityNoticeInput {
  id: number;
  title: string;
  sourceKey: string;
  sourceName: string;
  sourceCategory: string;
  stage: string;
  applicationEndDate: string | null;
  examDate: string | null;
  officialUrl: string;
  eligibilitySummary: string | null;
}

export interface EligibilityResult {
  notice: EligibilityNoticeInput;
  verdict: EligibilityVerdict;
  reasons: string[];
}

const QUAL_RANK: Record<Exclude<QualificationLevel, "">, number> = {
  "10th": 1,
  "12th": 2,
  graduate: 3,
  postgraduate: 4,
};

const SOURCE_STATE_MAP: Record<string, string> = {
  pec_notices: "CH",
  pu_datesheets: "CH",
  pu_noticeboard: "CH",
  bfuhs_recruitment: "PB",
  pseb_news: "PB",
  bpsc_notices: "BR",
  hpsc_notices: "HR",
  rpsc_news: "RJ",
};

export function inferRequiredQualification(
  notice: Pick<EligibilityNoticeInput, "title" | "eligibilitySummary" | "sourceCategory">,
): Exclude<QualificationLevel, ""> | null {
  const text = `${notice.title} ${notice.eligibilitySummary ?? ""}`.toLowerCase();

  if (
    /\b(post[\s-]?graduate|master'?s|m\.?sc|m\.?tech|m\.?a\b|m\.?com|ph\.?d|net\b|jrf)\b/.test(
      text,
    )
  ) {
    return "postgraduate";
  }
  if (
    /\b(graduat(?:e|ion)|bachelor|b\.?tech|b\.?e\.|b\.?sc|b\.?com|b\.?a\.|mbbs|ll\.?b|b\.?ed|degree\b|assistant|officer|ibps|po\b|clerk|combined competitive|cce\b|psc\b)\b/.test(
      text,
    ) ||
    notice.sourceCategory === "banking" ||
    notice.sourceCategory === "state_psc"
  ) {
    return "graduate";
  }
  if (
    /\b(12th|10\+2|class\s*12|senior\s*secondary|higher\s*secondary|intermediate|cuet\s*\(ug\)|jee|neet|ug\b)\b/.test(
      text,
    )
  ) {
    return "12th";
  }
  if (/\b(10th|class\s*10|matric|high\s*school|fourth\s*class)\b/.test(text)) {
    return "10th";
  }
  return null;
}

export function extractAgeBounds(text: string | null): { minAge: number | null; maxAge: number | null } {
  if (!text) {
    return { minAge: null, maxAge: null };
  }
  const rangeMatch = /\b(\d{2})\s*(?:to|-|–)\s*(\d{2})\s*(?:years|yrs)\b/i.exec(text);
  if (rangeMatch) {
    return {
      minAge: Number(rangeMatch[1]),
      maxAge: Number(rangeMatch[2]),
    };
  }
  const minMatch = /\b(?:min(?:imum)?\s*age|at\s*least)\s*[:\-]?\s*(\d{2})\b/i.exec(text);
  const maxMatch = /\b(?:max(?:imum)?\s*age|up\s*to)\s*[:\-]?\s*(\d{2})\b/i.exec(text);
  return {
    minAge: minMatch ? Number(minMatch[1]) : null,
    maxAge: maxMatch ? Number(maxMatch[1]) : null,
  };
}

export function evaluateNoticeEligibility(
  notice: EligibilityNoticeInput,
  input: EligibilityInput,
  todayIso: string = new Date().toISOString().slice(0, 10),
): EligibilityResult | null {
  if (input.category && notice.sourceCategory !== input.category) {
    return null;
  }

  if (input.onlyOpenDeadlines) {
    if (!notice.applicationEndDate || notice.applicationEndDate < todayIso) {
      return null;
    }
  }

  const reasons: string[] = [];
  let hardMismatch = false;
  let needsManualCheck = false;

  // 1. State / Region check
  const noticeState = SOURCE_STATE_MAP[notice.sourceKey] ?? null;
  if (input.stateCode && noticeState && input.stateCode !== noticeState) {
    reasons.push(`State-specific portal (${noticeState}); verify outside-state rules`);
    needsManualCheck = true;
  } else if (!noticeState) {
    reasons.push("All-India / central notice");
  } else {
    reasons.push(`Matches ${noticeState} state portal`);
  }

  // 2. Qualification check
  const requiredQual = inferRequiredQualification(notice);
  if (!input.qualification) {
    if (requiredQual) {
      reasons.push(`Likely requires ${requiredQual} qualification`);
    } else {
      reasons.push("Qualification not extracted — check official PDF");
    }
    needsManualCheck = true;
  } else if (!requiredQual) {
    reasons.push("Qualification not explicitly extracted — verify official PDF");
    needsManualCheck = true;
  } else {
    const userRank = QUAL_RANK[input.qualification];
    const reqRank = QUAL_RANK[requiredQual];
    if (userRank >= reqRank) {
      reasons.push(`Meets inferred ${requiredQual} requirement`);
    } else {
      reasons.push(`Requires ${requiredQual} (you selected ${input.qualification})`);
      hardMismatch = true;
    }
  }

  // 3. Age check (when user enters age and notice mentions bounds)
  const { minAge, maxAge } = extractAgeBounds(notice.eligibilitySummary);
  if (input.age !== null && Number.isFinite(input.age)) {
    if (minAge !== null && input.age < minAge) {
      reasons.push(`Minimum age mentioned: ${minAge} years`);
      hardMismatch = true;
    } else if (maxAge !== null && input.age > maxAge) {
      reasons.push(`General upper age mentioned: ${maxAge} years (check relaxations)`);
      hardMismatch = true;
    } else if (minAge !== null || maxAge !== null) {
      reasons.push("Within extracted age range");
    }
  }

  const verdict: EligibilityVerdict = hardMismatch
    ? "not_eligible"
    : needsManualCheck
      ? "check_official"
      : "likely_eligible";

  return { notice, verdict, reasons };
}
