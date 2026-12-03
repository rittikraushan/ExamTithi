import type { MetadataRoute } from "next";

import { listExamsAndSources, searchPublishedNotices } from "@/lib/notices";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || "https://examtithi.vercel.app"
  ).replace(/\/$/, "");

  const entries: MetadataRoute.Sitemap = [
    { url: `${siteUrl}/`, changeFrequency: "hourly", priority: 1.0 },
    { url: `${siteUrl}/exams`, changeFrequency: "daily", priority: 0.8 },
    { url: `${siteUrl}/about`, changeFrequency: "monthly", priority: 0.5 },
  ];

  const [sources, notices] = await Promise.all([
    listExamsAndSources(),
    searchPublishedNotices({ limit: 50 }),
  ]);

  for (const src of sources) {
    entries.push({
      url: `${siteUrl}/exams/${src.slug}`,
      lastModified: src.latestFetchedAt ? new Date(src.latestFetchedAt) : undefined,
      changeFrequency: "daily",
      priority: 0.7,
    });
  }

  for (const n of notices) {
    entries.push({
      url: `${siteUrl}/notices/${n.id}`,
      lastModified: new Date(n.publishedAt ?? n.fetchedAt),
      changeFrequency: "weekly",
      priority: 0.6,
    });
  }

  return entries;
}
