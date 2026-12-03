import { dbQuery } from "@/lib/db";

export interface NoticeRecord {
  id: number;
  title: string;
  stage: string;
  eventType: string;
  officialUrl: string;
  summary: string | null;
  applicationStartDate: string | null;
  applicationEndDate: string | null;
  examDate: string | null;
  eligibilitySummary: string | null;
  vacanciesSummary: string | null;
  confidence: number;
  evidence: Record<string, unknown>;
  publishedAt: string | null;
  fetchedAt: string;
  sourceKey: string;
  sourceName: string;
  sourceCategory: string;
  allowedDomain: string;
}

export interface BoardStats {
  activeSources: number;
  publishedNotices: number;
  lastUpdated: string | null;
}

export interface ExamSourceSummary {
  slug: string;
  name: string;
  category: string;
  officialUrl: string;
  publishedCount: number;
  latestFetchedAt: string | null;
}

export function isDatabaseConfigured(): boolean {
  const url = process.env.DATABASE_URL?.trim();
  return Boolean(url && url.startsWith("postgres"));
}

function mapNoticeRow(row: {
  id: string;
  title: string;
  stage: string;
  event_type: string;
  official_url: string;
  summary: string | null;
  application_start_date: string | null;
  application_end_date: string | null;
  exam_date: string | null;
  eligibility_summary: string | null;
  vacancies_summary: string | null;
  confidence: string;
  evidence: Record<string, unknown> | null;
  published_at: Date | string | null;
  fetched_at: Date | string;
  source_key: string;
  source_name: string;
  source_category: string;
  allowed_domain: string;
}): NoticeRecord {
  return {
    id: Number(row.id),
    title: row.title,
    stage: row.stage,
    eventType: row.event_type,
    officialUrl: row.official_url,
    summary: row.summary,
    applicationStartDate: row.application_start_date,
    applicationEndDate: row.application_end_date,
    examDate: row.exam_date,
    eligibilitySummary: row.eligibility_summary,
    vacanciesSummary: row.vacancies_summary,
    confidence: Number(row.confidence),
    evidence: row.evidence ?? {},
    publishedAt: row.published_at ? new Date(row.published_at).toISOString() : null,
    fetchedAt: new Date(row.fetched_at).toISOString(),
    sourceKey: row.source_key,
    sourceName: row.source_name,
    sourceCategory: row.source_category,
    allowedDomain: row.allowed_domain,
  };
}

const NOTICE_SELECT = `
  SELECT
    e.id::text AS id,
    e.title,
    e.stage,
    e.event_type,
    e.official_url,
    e.summary,
    e.application_start_date::text AS application_start_date,
    e.application_end_date::text AS application_end_date,
    e.exam_date::text AS exam_date,
    e.eligibility_summary,
    e.vacancies_summary,
    e.confidence::text AS confidence,
    e.evidence,
    e.published_at,
    e.fetched_at,
    s.source_key,
    s.name AS source_name,
    s.category AS source_category,
    s.allowed_domain
  FROM events e
  JOIN sources s ON s.id = e.source_id
`;

export async function getBoardStats(): Promise<BoardStats> {
  if (!isDatabaseConfigured()) {
    return { activeSources: 0, publishedNotices: 0, lastUpdated: null };
  }
  try {
    const rows = await dbQuery<{
      active_sources: string;
      published_notices: string;
      last_updated: Date | null;
    }>(`
      SELECT
        (SELECT COUNT(*)::text FROM sources WHERE is_active = TRUE) AS active_sources,
        (SELECT COUNT(*)::text FROM events WHERE status = 'published') AS published_notices,
        (SELECT MAX(fetched_at) FROM events WHERE status = 'published') AS last_updated
    `);
    const r = rows[0];
    return {
      activeSources: Number(r?.active_sources ?? 0),
      publishedNotices: Number(r?.published_notices ?? 0),
      lastUpdated: r?.last_updated ? new Date(r.last_updated).toISOString() : null,
    };
  } catch {
    return { activeSources: 0, publishedNotices: 0, lastUpdated: null };
  }
}

export async function getClosingSoonNotices(limit = 6): Promise<NoticeRecord[]> {
  if (!isDatabaseConfigured()) {
    return [];
  }
  try {
    const rows = await dbQuery<Parameters<typeof mapNoticeRow>[0]>(
      `
      ${NOTICE_SELECT}
      WHERE e.status = 'published'
        AND e.application_end_date IS NOT NULL
        AND e.application_end_date >= CURRENT_DATE
      ORDER BY e.application_end_date ASC, e.id DESC
      LIMIT $1
      `,
      [limit],
    );
    return rows.map(mapNoticeRow);
  } catch {
    return [];
  }
}

export async function searchPublishedNotices(options: {
  q?: string;
  category?: string;
  stage?: string;
  limit?: number;
}): Promise<NoticeRecord[]> {
  if (!isDatabaseConfigured()) {
    return [];
  }
  const where = ["e.status = 'published'"];
  const params: unknown[] = [];

  const q = options.q?.trim();
  if (q) {
    params.push(`%${q}%`);
    where.push(`(e.title ILIKE $${params.length} OR s.name ILIKE $${params.length})`);
  }

  const category = options.category?.trim();
  if (category) {
    params.push(category);
    where.push(`s.category = $${params.length}`);
  }

  const stage = options.stage?.trim();
  if (stage) {
    params.push(stage);
    where.push(`e.stage = $${params.length}`);
  }

  params.push(options.limit ?? 60);

  try {
    const rows = await dbQuery<Parameters<typeof mapNoticeRow>[0]>(
      `
      ${NOTICE_SELECT}
      WHERE ${where.join(" AND ")}
      ORDER BY COALESCE(e.published_at, e.fetched_at) DESC, e.id DESC
      LIMIT $${params.length}
      `,
      params,
    );
    return rows.map(mapNoticeRow);
  } catch {
    return [];
  }
}

export async function getNoticeById(id: number): Promise<NoticeRecord | null> {
  if (!isDatabaseConfigured() || !Number.isInteger(id) || id <= 0) {
    return null;
  }
  try {
    const rows = await dbQuery<Parameters<typeof mapNoticeRow>[0]>(
      `
      ${NOTICE_SELECT}
      WHERE e.id = $1 AND e.status = 'published'
      LIMIT 1
      `,
      [id],
    );
    return rows[0] ? mapNoticeRow(rows[0]) : null;
  } catch {
    return null;
  }
}

export async function listExamsAndSources(): Promise<ExamSourceSummary[]> {
  if (!isDatabaseConfigured()) {
    return [];
  }
  try {
    const rows = await dbQuery<{
      source_key: string;
      name: string;
      category: string;
      official_url: string;
      published_count: string;
      latest_fetched: Date | null;
    }>(`
      SELECT
        s.source_key,
        s.name,
        s.category,
        s.official_url,
        COUNT(e.id) FILTER (WHERE e.status = 'published')::text AS published_count,
        MAX(e.fetched_at) FILTER (WHERE e.status = 'published') AS latest_fetched
      FROM sources s
      LEFT JOIN events e ON e.source_id = s.id
      WHERE s.is_active = TRUE
      GROUP BY s.id
      ORDER BY s.category ASC, s.name ASC
    `);
    return rows.map((r) => ({
      slug: r.source_key,
      name: r.name,
      category: r.category,
      officialUrl: r.official_url,
      publishedCount: Number(r.published_count),
      latestFetchedAt: r.latest_fetched ? new Date(r.latest_fetched).toISOString() : null,
    }));
  } catch {
    return [];
  }
}

export async function getExamTimelineBySlug(slug: string): Promise<{
  source: ExamSourceSummary;
  notices: NoticeRecord[];
} | null> {
  if (!isDatabaseConfigured() || !slug.trim()) {
    return null;
  }
  try {
    const srcRows = await dbQuery<{
      source_key: string;
      name: string;
      category: string;
      official_url: string;
      published_count: string;
      latest_fetched: Date | null;
    }>(
      `
      SELECT
        s.source_key,
        s.name,
        s.category,
        s.official_url,
        COUNT(e.id) FILTER (WHERE e.status = 'published')::text AS published_count,
        MAX(e.fetched_at) FILTER (WHERE e.status = 'published') AS latest_fetched
      FROM sources s
      LEFT JOIN events e ON e.source_id = s.id
      WHERE s.source_key = $1 AND s.is_active = TRUE
      GROUP BY s.id
      LIMIT 1
      `,
      [slug.trim()],
    );
    const s = srcRows[0];
    if (!s) {
      return null;
    }

    const noticeRows = await dbQuery<Parameters<typeof mapNoticeRow>[0]>(
      `
      ${NOTICE_SELECT}
      WHERE s.source_key = $1 AND e.status = 'published'
      ORDER BY COALESCE(e.published_at, e.fetched_at) DESC, e.id DESC
      LIMIT 100
      `,
      [slug.trim()],
    );

    return {
      source: {
        slug: s.source_key,
        name: s.name,
        category: s.category,
        officialUrl: s.official_url,
        publishedCount: Number(s.published_count),
        latestFetchedAt: s.latest_fetched ? new Date(s.latest_fetched).toISOString() : null,
      },
      notices: noticeRows.map(mapNoticeRow),
    };
  } catch {
    return null;
  }
}
