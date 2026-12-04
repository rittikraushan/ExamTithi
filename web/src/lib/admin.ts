import { dbQuery } from "@/lib/db";

export interface ReviewQueueItem {
  id: number;
  rawDocumentId: number;
  eventId: number | null;
  sourceId: number;
  sourceName: string;
  officialUrl: string;
  titleRaw: string | null;
  reason: string;
  evidenceSnippet: string | null;
  proposedPayload: Record<string, unknown>;
  createdAt: string;
}

export interface ScraperHealthRow {
  sourceKey: string;
  sourceName: string;
  category: string;
  lastStatus: string | null;
  itemsFound: number;
  itemsNew: number;
  parseErrors: number;
  httpStatus: number | null;
  durationMs: number | null;
  errorSummary: string | null;
  lastRunAt: string | null;
}

export interface DeliveryStatRow {
  channel: string;
  status: string;
  count: number;
}

export interface SubscriberStats {
  totalUsers: number;
  telegramLinkedUsers: number;
  webPushUsers: number;
  telegramSubscriptions: number;
  webPushSubscriptions: number;
}

export interface AuditLogRow {
  id: number;
  action: string;
  targetTable: string;
  targetId: string;
  actorEmail: string | null;
  actorName: string | null;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface AdminDashboardData {
  reviewQueue: ReviewQueueItem[];
  scraperHealth: ScraperHealthRow[];
  deliveryStats: DeliveryStatRow[];
  subscriberStats: SubscriberStats;
  auditLogs: AuditLogRow[];
}

export async function getAdminDashboardData(): Promise<AdminDashboardData> {
  const [queueRows, healthRows, deliveryRows, userStatsRows, subStatsRows, auditRows] =
    await Promise.all([
      dbQuery<{
        id: string;
        raw_document_id: string;
        event_id: string | null;
        source_id: string;
        source_name: string;
        official_url: string;
        title_raw: string | null;
        reason: string;
        evidence_snippet: string | null;
        proposed_payload: Record<string, unknown>;
        created_at: string;
      }>(
        `
        SELECT
          rq.id::text AS id,
          rq.raw_document_id::text AS raw_document_id,
          rq.event_id::text AS event_id,
          rd.source_id::text AS source_id,
          s.name AS source_name,
          rd.raw_url AS official_url,
          rd.title_raw,
          rq.reason,
          rq.evidence_snippet,
          rq.proposed_payload,
          rq.created_at::text AS created_at
        FROM review_queue rq
        JOIN raw_documents rd ON rd.id = rq.raw_document_id
        JOIN sources s ON s.id = rd.source_id
        WHERE rq.queue_status = 'open'
        ORDER BY rq.created_at ASC, rq.id ASC
        LIMIT 50
        `,
      ),
      dbQuery<{
        source_key: string;
        source_name: string;
        category: string;
        last_status: string | null;
        items_found: number | null;
        items_new: number | null;
        parse_errors: number | null;
        http_status: number | null;
        duration_ms: number | null;
        error_summary: string | null;
        last_run_at: string | null;
      }>(
        `
        SELECT
          s.source_key,
          s.name AS source_name,
          s.category,
          lr.status AS last_status,
          lr.items_found,
          lr.items_new,
          lr.parse_errors,
          lr.http_status,
          lr.duration_ms,
          lr.error_summary,
          lr.started_at::text AS last_run_at
        FROM sources s
        LEFT JOIN LATERAL (
          SELECT
            status,
            items_found,
            items_new,
            parse_errors,
            http_status,
            duration_ms,
            error_summary,
            started_at
          FROM scraper_runs sr
          WHERE sr.source_id = s.id
          ORDER BY sr.started_at DESC, sr.id DESC
          LIMIT 1
        ) lr ON TRUE
        WHERE s.is_active = TRUE
        ORDER BY s.name ASC
        `,
      ),
      dbQuery<{
        channel: string;
        status: string;
        count: string;
      }>(
        `
        SELECT channel, status, COUNT(*)::text AS count
        FROM notification_outbox
        GROUP BY channel, status
        ORDER BY channel ASC, status ASC
        `,
      ),
      dbQuery<{
        total_users: string;
        telegram_linked_users: string;
        web_push_users: string;
      }>(
        `
        SELECT
          COUNT(*) FILTER (WHERE is_active = TRUE)::text AS total_users,
          COUNT(*) FILTER (WHERE is_active = TRUE AND telegram_chat_id IS NOT NULL)::text AS telegram_linked_users,
          COUNT(*) FILTER (WHERE is_active = TRUE AND web_push_subscription IS NOT NULL)::text AS web_push_users
        FROM users
        `,
      ),
      dbQuery<{
        channel: string;
        count: string;
      }>(
        `
        SELECT channel, COUNT(*)::text AS count
        FROM subscriptions
        WHERE is_enabled = TRUE
        GROUP BY channel
        `,
      ),
      dbQuery<{
        id: string;
        action: string;
        target_table: string;
        target_id: string;
        actor_email: string | null;
        actor_name: string | null;
        details: Record<string, unknown>;
        created_at: string;
      }>(
        `
        SELECT
          a.id::text AS id,
          a.action,
          a.target_table,
          a.target_id,
          u.email AS actor_email,
          u.full_name AS actor_name,
          a.details,
          a.created_at::text AS created_at
        FROM audit_log a
        LEFT JOIN users u ON u.id = a.actor_user_id
        ORDER BY a.created_at DESC, a.id DESC
        LIMIT 25
        `,
      ),
    ]);

  const userStats = userStatsRows[0] ?? {
    total_users: "0",
    telegram_linked_users: "0",
    web_push_users: "0",
  };
  const subMap = new Map(subStatsRows.map((r) => [r.channel, Number(r.count)]));

  return {
    reviewQueue: queueRows.map((r) => ({
      id: Number(r.id),
      rawDocumentId: Number(r.raw_document_id),
      eventId: r.event_id ? Number(r.event_id) : null,
      sourceId: Number(r.source_id),
      sourceName: r.source_name,
      officialUrl: r.official_url,
      titleRaw: r.title_raw,
      reason: r.reason,
      evidenceSnippet: r.evidence_snippet,
      proposedPayload: r.proposed_payload ?? {},
      createdAt: r.created_at,
    })),
    scraperHealth: healthRows.map((r) => ({
      sourceKey: r.source_key,
      sourceName: r.source_name,
      category: r.category,
      lastStatus: r.last_status,
      itemsFound: r.items_found ?? 0,
      itemsNew: r.items_new ?? 0,
      parseErrors: r.parse_errors ?? 0,
      httpStatus: r.http_status,
      durationMs: r.duration_ms,
      errorSummary: r.error_summary,
      lastRunAt: r.last_run_at,
    })),
    deliveryStats: deliveryRows.map((r) => ({
      channel: r.channel,
      status: r.status,
      count: Number(r.count),
    })),
    subscriberStats: {
      totalUsers: Number(userStats.total_users),
      telegramLinkedUsers: Number(userStats.telegram_linked_users),
      webPushUsers: Number(userStats.web_push_users),
      telegramSubscriptions: subMap.get("telegram") ?? 0,
      webPushSubscriptions: subMap.get("web_push") ?? 0,
    },
    auditLogs: auditRows.map((r) => ({
      id: Number(r.id),
      action: r.action,
      targetTable: r.target_table,
      targetId: r.target_id,
      actorEmail: r.actor_email,
      actorName: r.actor_name,
      details: r.details ?? {},
      createdAt: r.created_at,
    })),
  };
}
