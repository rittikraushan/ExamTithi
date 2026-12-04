import { NextRequest, NextResponse } from "next/server";

import { getSessionUser, isAdminUser } from "@/lib/auth";
import { getDbPool } from "@/lib/db";
import { STAGE_ORDER } from "@/lib/i18n";
import { isSameOriginRequest } from "@/lib/security";

interface ReviewActionBody {
  action?: "approve" | "edit" | "reject";
  reviewNotes?: string;
  fields?: {
    title?: string;
    stage?: string;
    applicationStartDate?: string | null;
    applicationEndDate?: string | null;
    examDate?: string | null;
    vacanciesSummary?: string | null;
    eligibilitySummary?: string | null;
  };
}

function normalizeIsoDate(raw: unknown): string | null {
  if (typeof raw !== "string") {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  if (!isSameOriginRequest(request.headers)) {
    return NextResponse.json({ ok: false, error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  if (!isAdminUser(user)) {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const rqId = Number(id);
  if (!Number.isInteger(rqId) || rqId <= 0) {
    return NextResponse.json(
      { ok: false, error: "Invalid review queue ID" },
      { status: 400 },
    );
  }

  let body: ReviewActionBody;
  try {
    body = (await request.json()) as ReviewActionBody;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload" },
      { status: 400 },
    );
  }

  const action = body.action;
  if (action !== "approve" && action !== "edit" && action !== "reject") {
    return NextResponse.json(
      { ok: false, error: "action must be approve, edit, or reject" },
      { status: 400 },
    );
  }

  const reviewNotes = body.reviewNotes?.trim().slice(0, 500) || null;
  const client = await getDbPool().connect();

  try {
    await client.query("BEGIN");

    const rqRes = await client.query<{
      id: string;
      raw_document_id: string;
      event_id: string | null;
      queue_status: string;
      proposed_payload: Record<string, unknown>;
      source_id: string;
      raw_url: string;
      title_raw: string | null;
      evidence_snippet: string | null;
    }>(
      `
      SELECT
        rq.id::text AS id,
        rq.raw_document_id::text AS raw_document_id,
        rq.event_id::text AS event_id,
        rq.queue_status,
        rq.proposed_payload,
        rd.source_id::text AS source_id,
        rd.raw_url,
        rd.title_raw,
        rq.evidence_snippet
      FROM review_queue rq
      JOIN raw_documents rd ON rd.id = rq.raw_document_id
      WHERE rq.id = $1
      FOR UPDATE OF rq
      `,
      [rqId],
    );

    const rq = rqRes.rows[0];
    if (!rq) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { ok: false, error: "Review queue item not found" },
        { status: 404 },
      );
    }
    if (rq.queue_status !== "open") {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { ok: false, error: `Item already reviewed (${rq.queue_status})` },
        { status: 409 },
      );
    }

    const proposed = rq.proposed_payload ?? {};
    const fields = body.fields ?? {};

    const resolvedTitle = (
      (action === "edit" ? fields.title : undefined) ??
      (typeof proposed.title === "string" ? proposed.title : undefined) ??
      rq.title_raw ??
      "Official Notice"
    )
      .trim()
      .slice(0, 300);

    const rawStage =
      (action === "edit" ? fields.stage : undefined) ??
      (typeof proposed.stage === "string" ? proposed.stage : "other");
    const resolvedStage = STAGE_ORDER.includes(rawStage) ? rawStage : "other";

    const appStart =
      action === "edit" && fields.applicationStartDate !== undefined
        ? normalizeIsoDate(fields.applicationStartDate)
        : normalizeIsoDate(proposed.application_start_date);
    const appEnd =
      action === "edit" && fields.applicationEndDate !== undefined
        ? normalizeIsoDate(fields.applicationEndDate)
        : normalizeIsoDate(proposed.application_end_date);
    const examDate =
      action === "edit" && fields.examDate !== undefined
        ? normalizeIsoDate(fields.examDate)
        : normalizeIsoDate(proposed.exam_date);

    const vacancies =
      action === "edit" && fields.vacanciesSummary !== undefined
        ? fields.vacanciesSummary?.trim().slice(0, 240) || null
        : typeof proposed.vacancies_summary === "string"
          ? proposed.vacancies_summary.trim().slice(0, 240) || null
          : null;

    const eligibility =
      action === "edit" && fields.eligibilitySummary !== undefined
        ? fields.eligibilitySummary?.trim().slice(0, 500) || null
        : typeof proposed.eligibility_summary === "string"
          ? proposed.eligibility_summary.trim().slice(0, 500) || null
          : null;

    let linkedEventId = rq.event_id ? Number(rq.event_id) : null;

    if (action === "approve" || action === "edit") {
      if (linkedEventId !== null) {
        await client.query(
          `
          UPDATE events
          SET
            title = $2,
            stage = $3,
            application_start_date = $4::date,
            application_end_date = $5::date,
            exam_date = $6::date,
            vacancies_summary = $7,
            eligibility_summary = $8,
            status = 'published',
            confidence = GREATEST(confidence, 0.90),
            published_at = COALESCE(published_at, NOW()),
            updated_at = NOW()
          WHERE id = $1
          `,
          [
            linkedEventId,
            resolvedTitle,
            resolvedStage,
            appStart,
            appEnd,
            examDate,
            vacancies,
            eligibility,
          ],
        );
      } else {
        const insertedEvent = await client.query<{ id: string }>(
          `
          INSERT INTO events (
            raw_document_id,
            source_id,
            event_key,
            event_type,
            title,
            stage,
            application_start_date,
            application_end_date,
            exam_date,
            vacancies_summary,
            eligibility_summary,
            official_url,
            confidence,
            evidence,
            status,
            published_at
          )
          VALUES (
            $1,
            $2,
            $3,
            'new',
            $4,
            $5,
            $6::date,
            $7::date,
            $8::date,
            $9,
            $10,
            $11,
            0.95,
            $12::jsonb,
            'published',
            NOW()
          )
          ON CONFLICT (event_key) DO UPDATE SET
            title = EXCLUDED.title,
            stage = EXCLUDED.stage,
            application_start_date = EXCLUDED.application_start_date,
            application_end_date = EXCLUDED.application_end_date,
            exam_date = EXCLUDED.exam_date,
            vacancies_summary = EXCLUDED.vacancies_summary,
            eligibility_summary = EXCLUDED.eligibility_summary,
            status = 'published',
            published_at = COALESCE(events.published_at, NOW()),
            updated_at = NOW()
          RETURNING id::text AS id
          `,
          [
            Number(rq.raw_document_id),
            Number(rq.source_id),
            `manual:${rq.raw_document_id}`,
            resolvedTitle,
            resolvedStage,
            appStart,
            appEnd,
            examDate,
            vacancies,
            eligibility,
            rq.raw_url,
            JSON.stringify({
              manual_review: true,
              evidence_snippet: rq.evidence_snippet,
            }),
          ],
        );
        linkedEventId = Number(insertedEvent.rows[0].id);
      }
    } else if (linkedEventId !== null) {
      await client.query(
        `
        UPDATE events
        SET status = 'rejected', updated_at = NOW()
        WHERE id = $1
        `,
        [linkedEventId],
      );
    }

    const nextQueueStatus =
      action === "approve"
        ? "approved"
        : action === "edit"
          ? "edited"
          : "rejected";

    await client.query(
      `
      UPDATE review_queue
      SET
        event_id = COALESCE($2, event_id),
        queue_status = $3,
        reviewed_by = $4::uuid,
        review_notes = $5,
        reviewed_at = NOW()
      WHERE id = $1
      `,
      [rqId, linkedEventId, nextQueueStatus, user.id, reviewNotes],
    );

    await client.query(
      `
      INSERT INTO audit_log (
        actor_user_id, action, target_table, target_id, details
      )
      VALUES ($1::uuid, $2, 'review_queue', $3, $4::jsonb)
      `,
      [
        user.id,
        `review_queue_${nextQueueStatus}`,
        String(rqId),
        JSON.stringify({
          event_id: linkedEventId,
          title: resolvedTitle,
          stage: resolvedStage,
          review_notes: reviewNotes,
        }),
      ],
    );

    await client.query("COMMIT");
    return NextResponse.json({
      ok: true,
      queueStatus: nextQueueStatus,
      eventId: linkedEventId,
    });
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
