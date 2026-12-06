export type SupportedLocale = "en";

export const CATEGORY_LABELS: Record<string, string> = {
  board: "School Boards",
  upsc: "UPSC",
  ssc: "SSC",
  banking: "Banking",
  railways: "Railways",
  nta: "NTA & Counselling",
  state_psc: "State Commissions",
  university: "Universities",
  scholarship: "Scholarships",
  other: "Other",
};

export const STAGE_LABELS: Record<string, string> = {
  notification: "Notification",
  application_window: "Application Window",
  admit_card: "Admit Card",
  exam_date: "Exam Date",
  answer_key: "Answer Key",
  result: "Result",
  counselling: "Counselling",
  correction_extension: "Date Extended",
  other: "Notice",
};

export const STAGE_ORDER: readonly string[] = [
  "notification",
  "application_window",
  "correction_extension",
  "admit_card",
  "exam_date",
  "answer_key",
  "result",
  "counselling",
  "other",
];

export const STATE_OPTIONS = [
  { value: "", label: "All India / Any State" },
  { value: "BR", label: "Bihar" },
  { value: "CH", label: "Chandigarh" },
  { value: "DL", label: "Delhi" },
  { value: "HR", label: "Haryana" },
  { value: "MH", label: "Maharashtra" },
  { value: "PB", label: "Punjab" },
  { value: "RJ", label: "Rajasthan" },
  { value: "UP", label: "Uttar Pradesh" },
  { value: "OTHER", label: "Other State" },
] as const;

export const QUALIFICATION_OPTIONS = [
  { value: "", label: "Any / Not specified" },
  { value: "10th", label: "Class 10 (Matric)" },
  { value: "12th", label: "Class 12 (10+2 / Intermediate)" },
  { value: "graduate", label: "Graduate / Bachelor's" },
  { value: "postgraduate", label: "Postgraduate / Master's" },
] as const;

export const MESSAGES = {
  en: {
    siteName: "ExamTithi",
    tagline: "Zero-cost official Indian exam notice index",
    navLatest: "Latest Notices",
    navClosing: "Closing Soon",
    navExams: "Exams & Boards",
    navTelegram: "Telegram Alerts",
    navAbout: "About & Disclaimer",
    searchPlaceholder:
      "Search exam, board, or notice (e.g. CUET, IBPS, PSEB, Datesheet)...",
    allCategories: "All Categories",
    allStages: "All Stages",
    filterButton: "Filter",
    clearFilters: "Clear filters",
    closingSoonTitle: "Closing Soon",
    closingSoonSubtitle: "Verified application and correction deadlines",
    closingEmpty:
      "No active application deadlines extracted right now. Check Latest Verified Notices below.",
    latestTitle: "Latest Verified Notices",
    latestSubtitle: "Direct links to official portals and PDFs",
    latestEmpty: "No published notices match your current filter.",
    footerDisclaimer:
      "Unofficial public notice aggregator. Always verify dates and eligibility on the linked official website before applying.",
    rssLabel: "RSS Feed",
    sitemapLabel: "Sitemap",
    aboutLabel: "About & Disclaimer",
  },
} as const;

export function getMessages(locale: SupportedLocale = "en") {
  return MESSAGES[locale];
}

export function getStageLabel(stage: string): string {
  return STAGE_LABELS[stage] ?? "Notice";
}

export function getCategoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? category;
}

export function getStageTone(stage: string): "open" | "soon" | "closed" {
  if (stage === "correction_extension") {
    return "soon";
  }
  return "open";
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export function formatDateChip(isoOrDate: string | Date | null): {
  day: string;
  month: string;
} {
  if (!isoOrDate) {
    return { day: "--", month: "---" };
  }
  const d =
    typeof isoOrDate === "string"
      ? new Date(isoOrDate.includes("T") ? isoOrDate : `${isoOrDate}T00:00:00Z`)
      : isoOrDate;
  if (Number.isNaN(d.getTime())) {
    return { day: "--", month: "---" };
  }
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = MONTHS[d.getUTCMonth()] ?? "---";
  return { day, month };
}

export function formatReadableDate(isoOrDate: string | Date | null): string {
  if (!isoOrDate) {
    return "Not specified in notice";
  }
  const d =
    typeof isoOrDate === "string"
      ? new Date(isoOrDate.includes("T") ? isoOrDate : `${isoOrDate}T00:00:00Z`)
      : isoOrDate;
  if (Number.isNaN(d.getTime())) {
    return "Not specified in notice";
  }
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = MONTHS[d.getUTCMonth()] ?? "";
  const year = d.getUTCFullYear();
  return `${day} ${month} ${year}`;
}

export function daysUntilDeadline(
  isoDate: string | null,
  now: Date = new Date(),
): { days: number; label: string; tone: "open" | "soon" | "closed" } | null {
  if (!isoDate) {
    return null;
  }
  const target = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(target.getTime())) {
    return null;
  }
  const todayUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  const diffDays = Math.round((target.getTime() - todayUtc) / 86_400_000);
  if (diffDays < 0) {
    return {
      days: diffDays,
      label: `Closed (${formatReadableDate(isoDate)})`,
      tone: "closed",
    };
  }
  if (diffDays === 0) {
    return { days: 0, label: "Closes today", tone: "soon" };
  }
  if (diffDays <= 7) {
    return {
      days: diffDays,
      label: `${diffDays} day${diffDays === 1 ? "" : "s"} left`,
      tone: "soon",
    };
  }
  return {
    days: diffDays,
    label: `${diffDays} days left`,
    tone: "open",
  };
}

export function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}
