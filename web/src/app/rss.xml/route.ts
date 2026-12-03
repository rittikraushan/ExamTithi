import { escapeXml, getCategoryLabel, getStageLabel } from "@/lib/i18n";
import { searchPublishedNotices } from "@/lib/notices";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || "https://examtithi.vercel.app"
  ).replace(/\/$/, "");
  const notices = await searchPublishedNotices({ limit: 30 });

  const itemsXml = notices
    .map((item) => {
      const link = `${siteUrl}/notices/${item.id}`;
      const pubDate = new Date(item.publishedAt ?? item.fetchedAt).toUTCString();
      const desc = `${item.sourceName} (${getCategoryLabel(item.sourceCategory)}) · Stage: ${getStageLabel(item.stage)} · Official: ${item.officialUrl}`;
      return [
        "    <item>",
        `      <title>${escapeXml(item.title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
        `      <description>${escapeXml(desc)}</description>`,
        "    </item>",
      ].join("\n");
    })
    .join("\n");

  const rss = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0">',
    "  <channel>",
    "    <title>ExamTithi — Official Indian Exam Notices</title>",
    `    <link>${escapeXml(siteUrl)}</link>`,
    "    <description>Latest verified Indian exam notices, deadlines, admit cards, and results.</description>",
    "    <language>en-in</language>",
    itemsXml,
    "  </channel>",
    "</rss>",
  ].join("\n");

  return new Response(rss, {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=900, stale-while-revalidate=1800",
    },
  });
}
