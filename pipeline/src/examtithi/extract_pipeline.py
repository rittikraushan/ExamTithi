"""Batch PDF text + LLM/no-LLM extraction pipeline (`python -m examtithi.extract_pipeline`)."""

from __future__ import annotations

import argparse
import json
import sys
from collections.abc import Sequence
from typing import Any

import httpx
from psycopg.types.json import Jsonb

from examtithi.db import DatabaseError, connect_with_retry, load_env
from examtithi.extractor import (
    ExtractionOutcome,
    GeminiExtractor,
    extract_without_llm,
)
from examtithi.fetcher import FetchError, PoliteFetcher
from examtithi.pdf_extract import PdfExtractionError, fetch_and_extract_pdf
from examtithi.sources.registry import get_source

DEFAULT_DAILY_LLM_CAP = 50
NO_LLM_SOURCES = frozenset({"pseb_news"})


def _enqueue_review(
    cur: Any,
    *,
    raw_document_id: int,
    event_id: int,
    reason: str,
    proposed_payload: dict[str, Any],
    evidence_snippet: str | None,
) -> None:
    cur.execute(
        """
        INSERT INTO review_queue (
            raw_document_id, event_id, reason, proposed_payload, evidence_snippet
        )
        VALUES (%s, %s, %s, %s, %s)
        ON CONFLICT (raw_document_id) WHERE queue_status = 'open' DO NOTHING
        """,
        (
            raw_document_id,
            event_id,
            reason,
            Jsonb(proposed_payload),
            evidence_snippet,
        ),
    )


def run_extraction_batch(
    database_url: str | None = None,
    *,
    source_key: str | None = None,
    limit: int = 10,
    daily_cap: int = DEFAULT_DAILY_LLM_CAP,
    no_llm: bool = False,
    dry_run: bool = False,
    fetcher: PoliteFetcher | None = None,
    gemini: GeminiExtractor | None = None,
) -> dict[str, object]:
    """Process unextracted raw_documents through PDF extraction, LLM/fallback, and validation."""
    load_env()
    active_fetcher = fetcher or PoliteFetcher()
    active_gemini = gemini or GeminiExtractor()

    summary: dict[str, Any] = {
        "mode": "dry_run" if dry_run else "live",
        "processed": 0,
        "published": 0,
        "queued_review": 0,
        "scanned_pdfs": 0,
        "quota_deferred": 0,
        "llm_calls": 0,
        "cache_hits": 0,
        "results": [],
    }

    with connect_with_retry(database_url, for_migrations=False) as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT count(*) FROM raw_documents WHERE llm_extracted_at >= CURRENT_DATE"
            )
            count_row = cur.fetchone()
            llm_calls_today = int(count_row[0]) if count_row else 0

            params: list[Any] = []
            where_clauses = ["rd.llm_extracted_at IS NULL"]
            if source_key:
                where_clauses.append("s.source_key = %s")
                params.append(source_key)
            params.append(max(1, limit))

            cur.execute(
                f"""
                SELECT
                    rd.id,
                    rd.canonical_url,
                    rd.content_hash,
                    rd.title_raw,
                    rd.mime_type,
                    s.source_key,
                    s.name,
                    s.allowed_domain,
                    e.id AS event_id,
                    e.title
                FROM raw_documents rd
                JOIN sources s ON s.id = rd.source_id
                JOIN events e ON e.raw_document_id = rd.id
                WHERE {" AND ".join(where_clauses)}
                ORDER BY rd.fetched_at DESC, rd.id DESC
                LIMIT %s
                """,
                tuple(params),
            )
            rows = cur.fetchall()

        hash_cache: dict[str, ExtractionOutcome] = {}

        for row in rows:
            (
                raw_doc_id,
                canonical_url,
                content_hash,
                title_raw,
                mime_type,
                row_source_key,
                source_name,
                allowed_domain,
                event_id,
                event_title,
            ) = row

            title = str(title_raw or event_title or "")
            summary["processed"] += 1

            try:
                src_obj = get_source(str(row_source_key))
                allowed_domains = (src_obj.allowed_domain, *src_obj.allowed_attachment_domains)
            except KeyError:
                allowed_domains = (str(allowed_domain),)

            source_text = title
            url_path = str(canonical_url).lower().split("?", 1)[0]
            is_pdf = url_path.endswith(".pdf") or str(mime_type or "").lower() == "application/pdf"

            if is_pdf:
                try:
                    pdf_res = fetch_and_extract_pdf(str(canonical_url), fetcher=active_fetcher)
                except (FetchError, PdfExtractionError) as exc:
                    if not dry_run:
                        with conn.transaction():
                            with conn.cursor() as cur:
                                _enqueue_review(
                                    cur,
                                    raw_document_id=int(raw_doc_id),
                                    event_id=int(event_id),
                                    reason="validation_failed",
                                    proposed_payload={"error": str(exc), "url": canonical_url},
                                    evidence_snippet=title[:240],
                                )
                                cur.execute(
                                    "UPDATE raw_documents "
                                    "SET llm_extracted_at = NOW() WHERE id = %s",
                                    (int(raw_doc_id),),
                                )
                    summary["queued_review"] += 1
                    summary["results"].append(
                        {
                            "raw_document_id": int(raw_doc_id),
                            "status": "pending_review",
                            "reason": "validation_failed",
                        }
                    )
                    continue

                if pdf_res.is_scanned:
                    if not dry_run:
                        with conn.transaction():
                            with conn.cursor() as cur:
                                _enqueue_review(
                                    cur,
                                    raw_document_id=int(raw_doc_id),
                                    event_id=int(event_id),
                                    reason="scanned_pdf_no_text",
                                    proposed_payload={
                                        "url": canonical_url,
                                        "page_count": pdf_res.page_count,
                                        "meaningful_chars": pdf_res.meaningful_chars,
                                    },
                                    evidence_snippet=title[:240],
                                )
                                cur.execute(
                                    "UPDATE raw_documents "
                                    "SET llm_extracted_at = NOW() WHERE id = %s",
                                    (int(raw_doc_id),),
                                )
                    summary["scanned_pdfs"] += 1
                    summary["queued_review"] += 1
                    summary["results"].append(
                        {
                            "raw_document_id": int(raw_doc_id),
                            "status": "pending_review",
                            "reason": "scanned_pdf_no_text",
                        }
                    )
                    continue
                source_text = pdf_res.text

            outcome: ExtractionOutcome | None = hash_cache.get(str(content_hash))
            if outcome is not None:
                summary["cache_hits"] += 1
            else:
                allow_llm = (
                    not no_llm
                    and str(row_source_key) not in NO_LLM_SOURCES
                    and active_gemini.is_configured
                )
                if allow_llm and llm_calls_today >= daily_cap:
                    if not dry_run:
                        with conn.transaction():
                            with conn.cursor() as cur:
                                _enqueue_review(
                                    cur,
                                    raw_document_id=int(raw_doc_id),
                                    event_id=int(event_id),
                                    reason="llm_quota_deferred",
                                    proposed_payload={"url": canonical_url, "daily_cap": daily_cap},
                                    evidence_snippet=title[:240],
                                )
                    summary["quota_deferred"] += 1
                    summary["queued_review"] += 1
                    summary["results"].append(
                        {
                            "raw_document_id": int(raw_doc_id),
                            "status": "pending_review",
                            "reason": "llm_quota_deferred",
                        }
                    )
                    continue

                if allow_llm:
                    try:
                        outcome = active_gemini.extract(
                            title=title,
                            source_text=source_text,
                            official_url=str(canonical_url),
                            allowed_domains=allowed_domains,
                        )
                        llm_calls_today += 1
                        summary["llm_calls"] += 1
                    except (
                        httpx.HTTPError,
                        json.JSONDecodeError,
                        KeyError,
                        IndexError,
                        ValueError,
                    ):
                        outcome = extract_without_llm(
                            title=title,
                            source_text=source_text,
                            official_url=str(canonical_url),
                            default_exam_name=str(source_name),
                            allowed_domains=allowed_domains,
                        )
                else:
                    outcome = extract_without_llm(
                        title=title,
                        source_text=source_text,
                        official_url=str(canonical_url),
                        default_exam_name=str(source_name),
                        allowed_domains=allowed_domains,
                    )

                hash_cache[str(content_hash)] = outcome

            if not dry_run:
                with conn.transaction():
                    with conn.cursor() as cur:
                        cur.execute(
                            """
                            UPDATE events
                            SET
                                stage = %s,
                                application_start_date = %s,
                                application_end_date = %s,
                                exam_date = %s,
                                vacancies_summary = %s,
                                eligibility_summary = %s,
                                status = %s,
                                published_at = CASE WHEN %s = 'published' THEN NOW() ELSE NULL END,
                                confidence = %s,
                                evidence = evidence || %s::jsonb,
                                updated_at = NOW()
                            WHERE id = %s
                            """,
                            (
                                outcome.extracted.stage,
                                outcome.validation.parsed_dates.get("application_start_date"),
                                outcome.validation.parsed_dates.get("application_end_date"),
                                outcome.validation.parsed_dates.get("exam_date"),
                                outcome.extracted.vacancies_summary,
                                outcome.extracted.eligibility_summary,
                                outcome.status,
                                outcome.status,
                                outcome.confidence,
                                json.dumps(
                                    {
                                        "extraction": outcome.extracted.evidence,
                                        "used_llm": outcome.used_llm,
                                        "model": outcome.model,
                                        "validation_errors": list(outcome.validation.errors),
                                    }
                                ),
                                int(event_id),
                            ),
                        )
                        if outcome.status != "published" and outcome.review_reason:
                            _enqueue_review(
                                cur,
                                raw_document_id=int(raw_doc_id),
                                event_id=int(event_id),
                                reason=outcome.review_reason,
                                proposed_payload={
                                    "exam_name": outcome.extracted.exam_name,
                                    "stage": outcome.extracted.stage,
                                    "official_url": outcome.extracted.official_url,
                                    "confidence": outcome.confidence,
                                    "validation_errors": list(outcome.validation.errors),
                                },
                                evidence_snippet=outcome.extracted.evidence.get("exam_name"),
                            )
                        cur.execute(
                            "UPDATE raw_documents SET llm_extracted_at = NOW() WHERE id = %s",
                            (int(raw_doc_id),),
                        )

            if outcome.status == "published":
                summary["published"] += 1
            else:
                summary["queued_review"] += 1

            summary["results"].append(
                {
                    "raw_document_id": int(raw_doc_id),
                    "source_key": str(row_source_key),
                    "stage": outcome.extracted.stage,
                    "status": outcome.status,
                    "confidence": outcome.confidence,
                    "review_reason": outcome.review_reason,
                    "used_llm": outcome.used_llm,
                }
            )

    return summary


def build_parser() -> argparse.ArgumentParser:
    """Create the argument parser for `python -m examtithi.extract_pipeline`."""
    parser = argparse.ArgumentParser(
        prog="python -m examtithi.extract_pipeline",
        description="Extract PDF text and structured fields from pending ExamTithi documents.",
    )
    parser.add_argument("--source", help="Filter extraction to one source_key.")
    parser.add_argument("--limit", type=int, default=10, help="Max pending documents to process.")
    parser.add_argument(
        "--daily-cap",
        type=int,
        default=DEFAULT_DAILY_LLM_CAP,
        help="Max daily LLM calls before deferring to review_queue.",
    )
    parser.add_argument(
        "--no-llm",
        action="store_true",
        help="Use deterministic no-LLM fallback only.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Run extraction without updating events, raw_documents, or review_queue.",
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    """CLI entry point for the PDF/LLM extraction batch pipeline."""
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        summary = run_extraction_batch(
            source_key=args.source,
            limit=args.limit,
            daily_cap=args.daily_cap,
            no_llm=args.no_llm,
            dry_run=args.dry_run,
        )
    except (FetchError, DatabaseError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    print(json.dumps(summary, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
