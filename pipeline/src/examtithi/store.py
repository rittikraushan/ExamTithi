"""PostgreSQL persistence helpers for fetched sources, documents, events, and runs."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from psycopg.types.json import Jsonb

from examtithi.classify import classify_notice
from examtithi.db import connect_with_retry
from examtithi.fetcher import FetchResult
from examtithi.normalize import (
    canonicalize_url,
    compute_content_hash,
    compute_event_key,
    normalize_whitespace,
)
from examtithi.sources.base import NoticeItem, Source


@dataclass(frozen=True)
class SaveRunSummary:
    """Summary returned after persisting a source scrape run."""

    source_id: int
    run_id: int
    items_found: int
    items_new: int
    items_updated: int
    events_created: int
    not_modified: bool


def compute_item_hash(item: NoticeItem) -> str:
    """Compute a deterministic SHA-256 hash for a parsed NoticeItem."""
    canonical_url = canonicalize_url(item.official_url)
    return compute_content_hash(
        source_key=item.source_key,
        canonical_url=canonical_url,
        title=item.title,
        department=item.department,
        attachment_size=item.attachment_size,
    )


def get_source_headers(
    database_url: str | None,
    source_key: str,
) -> tuple[str | None, str | None]:
    """Read stored ETag and Last-Modified headers for a source if present."""
    with connect_with_retry(database_url, for_migrations=False) as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT etag, last_modified FROM sources WHERE source_key = %s",
                (source_key,),
            )
            row = cur.fetchone()
    if not row:
        return None, None
    return row[0], row[1]


def save_source_run(
    database_url: str | None,
    *,
    source: Source,
    fetch_result: FetchResult,
    items: list[NoticeItem],
    duration_ms: int,
    started_at: datetime | None = None,
    run_mode: str = "live",
) -> SaveRunSummary:
    """Persist a fetched source run, raw documents, and classified events in one transaction."""
    run_started = started_at or datetime.now(UTC)
    run_finished = datetime.now(UTC)

    with connect_with_retry(database_url, for_migrations=False) as conn:
        with conn.transaction():
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO sources (
                        source_key, name, category, official_url, allowed_domain,
                        page_type, fetch_mode, min_expected_items,
                        etag, last_modified, last_fetched_at, updated_at
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, NOW(), NOW())
                    ON CONFLICT (source_key) DO UPDATE SET
                        name = EXCLUDED.name,
                        category = EXCLUDED.category,
                        official_url = EXCLUDED.official_url,
                        allowed_domain = EXCLUDED.allowed_domain,
                        page_type = EXCLUDED.page_type,
                        fetch_mode = EXCLUDED.fetch_mode,
                        min_expected_items = EXCLUDED.min_expected_items,
                        etag = COALESCE(EXCLUDED.etag, sources.etag),
                        last_modified = COALESCE(EXCLUDED.last_modified, sources.last_modified),
                        last_fetched_at = NOW(),
                        updated_at = NOW()
                    RETURNING id
                    """,
                    (
                        source.source_key,
                        source.name,
                        source.category,
                        source.official_url,
                        source.allowed_domain,
                        source.page_type,
                        source.fetch_mode,
                        source.min_expected_items,
                        fetch_result.etag,
                        fetch_result.last_modified,
                    ),
                )
                source_row = cur.fetchone()
                assert source_row is not None
                source_id = int(source_row[0])

                items_new = 0
                items_updated = 0
                events_created = 0
                if not fetch_result.not_modified:
                    mime_type = fetch_result.content_type.split(";")[0].strip() or None
                    for item in items:
                        canonical_url = canonicalize_url(item.official_url)
                        content_hash = compute_content_hash(
                            source_key=item.source_key,
                            canonical_url=canonical_url,
                            title=item.title,
                            department=item.department,
                            attachment_size=item.attachment_size,
                        )
                        norm_title = normalize_whitespace(item.title)
                        classification = classify_notice(norm_title, item.summary)

                        cur.execute(
                            """
                            SELECT id, content_hash
                            FROM raw_documents
                            WHERE source_id = %s AND canonical_url = %s
                            ORDER BY fetched_at DESC, id DESC
                            LIMIT 1
                            """,
                            (source_id, canonical_url),
                        )
                        prev_row = cur.fetchone()
                        previous_hash = str(prev_row[1]) if prev_row is not None else None
                        is_update = (
                            previous_hash is not None and previous_hash != content_hash
                        )
                        event_type = "updated" if is_update else "new"

                        cur.execute(
                            """
                            INSERT INTO raw_documents (
                                source_id, canonical_url, raw_url, content_hash,
                                title_raw, mime_type, status_code,
                                http_etag, http_last_modified,
                                first_seen_at, last_seen_at, fetched_at
                            )
                            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, NOW(), NOW(), NOW())
                            ON CONFLICT (canonical_url, content_hash) DO UPDATE SET
                                last_seen_at = NOW(),
                                fetched_at = NOW(),
                                title_raw = EXCLUDED.title_raw
                            RETURNING id, (xmax = 0) AS inserted
                            """,
                            (
                                source_id,
                                canonical_url,
                                item.raw_url,
                                content_hash,
                                norm_title,
                                mime_type,
                                fetch_result.status_code,
                                fetch_result.etag,
                                fetch_result.last_modified,
                            ),
                        )
                        doc_row = cur.fetchone()
                        assert doc_row is not None
                        raw_doc_id = int(doc_row[0])
                        doc_inserted = bool(doc_row[1])

                        if not doc_inserted:
                            continue

                        if is_update:
                            items_updated += 1
                        else:
                            items_new += 1

                        event_key = compute_event_key(
                            source_key=item.source_key,
                            canonical_url=canonical_url,
                            content_hash=content_hash,
                            stage=classification.stage,
                            event_type=event_type,
                        )
                        evidence: dict[str, Any] = dict(item.evidence)
                        if classification.matched_rule:
                            evidence["classification_rule"] = classification.matched_rule
                            evidence["matched_keywords"] = list(
                                classification.matched_keywords
                            )
                        if is_update and previous_hash is not None:
                            evidence["previous_content_hash"] = previous_hash

                        cur.execute(
                            """
                            INSERT INTO events (
                                source_id, raw_document_id, event_key, event_type,
                                stage, title, summary, official_url, status,
                                confidence, evidence, fetched_at
                            )
                            VALUES (
                                %s, %s, %s, %s,
                                %s, %s, %s, %s, 'pending_review',
                                %s, %s, NOW()
                            )
                            ON CONFLICT (event_key) DO NOTHING
                            RETURNING id
                            """,
                            (
                                source_id,
                                raw_doc_id,
                                event_key,
                                event_type,
                                classification.stage,
                                norm_title,
                                item.summary,
                                canonical_url,
                                classification.confidence,
                                Jsonb(evidence),
                            ),
                        )
                        if cur.fetchone() is not None:
                            events_created += 1

                cur.execute(
                    """
                    INSERT INTO scraper_runs (
                        source_id, run_mode, status, items_found, items_new,
                        items_updated, parse_errors, http_status, duration_ms,
                        started_at, finished_at
                    )
                    VALUES (%s, %s, 'success', %s, %s, %s, 0, %s, %s, %s, %s)
                    RETURNING id
                    """,
                    (
                        source_id,
                        run_mode,
                        len(items),
                        items_new,
                        items_updated,
                        fetch_result.status_code,
                        max(0, duration_ms),
                        run_started,
                        run_finished,
                    ),
                )
                run_row = cur.fetchone()
                assert run_row is not None
                run_id = int(run_row[0])

    return SaveRunSummary(
        source_id=source_id,
        run_id=run_id,
        items_found=len(items),
        items_new=items_new,
        items_updated=items_updated,
        events_created=events_created,
        not_modified=fetch_result.not_modified,
    )


def record_failed_run(
    database_url: str | None,
    *,
    source: Source,
    error_summary: str,
    http_status: int | None = None,
    duration_ms: int = 0,
    started_at: datetime | None = None,
    run_mode: str = "live",
) -> int:
    """Record a failed scrape attempt in scraper_runs without losing source metadata."""
    run_started = started_at or datetime.now(UTC)
    run_finished = datetime.now(UTC)
    with connect_with_retry(database_url, for_migrations=False) as conn:
        with conn.transaction():
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO sources (
                        source_key, name, category, official_url, allowed_domain,
                        page_type, fetch_mode, min_expected_items, updated_at
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, NOW())
                    ON CONFLICT (source_key) DO UPDATE SET updated_at = NOW()
                    RETURNING id
                    """,
                    (
                        source.source_key,
                        source.name,
                        source.category,
                        source.official_url,
                        source.allowed_domain,
                        source.page_type,
                        source.fetch_mode,
                        source.min_expected_items,
                    ),
                )
                source_row: Any = cur.fetchone()
                source_id = int(source_row[0])
                cur.execute(
                    """
                    INSERT INTO scraper_runs (
                        source_id, run_mode, status, http_status,
                        duration_ms, error_summary, started_at, finished_at
                    )
                    VALUES (%s, %s, 'failed', %s, %s, %s, %s, %s)
                    RETURNING id
                    """,
                    (
                        source_id,
                        run_mode,
                        http_status,
                        max(0, duration_ms),
                        error_summary[:500],
                        run_started,
                        run_finished,
                    ),
                )
                run_row: Any = cur.fetchone()
                return int(run_row[0])
