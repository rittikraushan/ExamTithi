import type { Metadata } from "next";

import { EligibilityChecker } from "@/components/EligibilityChecker";
import { getSessionUser } from "@/lib/auth";
import { searchPublishedNotices } from "@/lib/notices";

export const metadata: Metadata = {
  title: "Eligibility Checker",
  description:
    "Check which verified Indian exam notices match your qualification, age, category, and state.",
};

export const dynamic = "force-dynamic";

export default async function EligibilityPage() {
  const [notices, user] = await Promise.all([
    searchPublishedNotices({ limit: 100 }),
    getSessionUser(),
  ]);

  return (
    <EligibilityChecker
      notices={notices.map((n) => ({
        id: n.id,
        title: n.title,
        sourceKey: n.sourceKey,
        sourceName: n.sourceName,
        sourceCategory: n.sourceCategory,
        stage: n.stage,
        applicationEndDate: n.applicationEndDate,
        examDate: n.examDate,
        officialUrl: n.officialUrl,
        eligibilitySummary: n.eligibilitySummary,
      }))}
      initialQualification={user?.qualificationPref}
      initialCategory={user?.categoryPref}
      initialStateCode={user?.stateCode}
    />
  );
}
