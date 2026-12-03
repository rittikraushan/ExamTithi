"""Portable entry point for running ExamTithi source fetchers (`python -m examtithi.run`)."""

from __future__ import annotations

import argparse
import json
import sys
import time
from collections.abc import Sequence
from datetime import UTC, datetime

from examtithi.classify import classify_notice
from examtithi.db import DatabaseError
from examtithi.fetcher import FetchError, FetchHttpError, PoliteFetcher
from examtithi.normalize import canonicalize_url, compute_content_hash
from examtithi.sources.registry import get_source, list_sources
from examtithi.store import SaveRunSummary, get_source_headers, record_failed_run, save_source_run


def execute_source_run(
    source_key: str,
    *,
    dry_run: bool = False,
    database_url: str | None = None,
    fetcher: PoliteFetcher | None = None,
) -> dict[str, object]:
    """Fetch, parse, and optionally persist one source run."""
    source = get_source(source_key)
    active_fetcher = fetcher or PoliteFetcher()
    started_at = datetime.now(UTC)
    started_mono = time.monotonic()

    etag: str | None = None
    last_modified: str | None = None
    if not dry_run:
        etag, last_modified = get_source_headers(database_url, source.source_key)

    try:
        fetch_result, items = source.fetch_and_parse(
            active_fetcher,
            etag=etag,
            last_modified=last_modified,
        )
    except FetchError as exc:
        duration_ms = round((time.monotonic() - started_mono) * 1000)
        if not dry_run:
            http_status = exc.status_code if isinstance(exc, FetchHttpError) else None
            record_failed_run(
                database_url,
                source=source,
                error_summary=str(exc),
                http_status=http_status,
                duration_ms=duration_ms,
                started_at=started_at,
            )
        raise

    duration_ms = round((time.monotonic() - started_mono) * 1000)
    health_ok, health_warning = (
        (True, None)
        if fetch_result.not_modified
        else source.check_min_items_health(items)
    )

    if dry_run:
        dry_items: list[dict[str, object]] = []
        for item in items:
            canonical_url = canonicalize_url(item.official_url)
            content_hash = compute_content_hash(
                source_key=item.source_key,
                canonical_url=canonical_url,
                title=item.title,
                department=item.department,
                attachment_size=item.attachment_size,
            )
            classification = classify_notice(item.title, item.summary)
            dry_items.append(
                {
                    "title": item.title,
                    "official_url": canonical_url,
                    "content_hash": content_hash,
                    "stage": classification.stage,
                    "confidence": classification.confidence,
                    "matched_keywords": list(classification.matched_keywords),
                    "department": item.department,
                    "attachment_size": item.attachment_size,
                    "evidence": item.evidence,
                }
            )
        return {
            "source_key": source.source_key,
            "name": source.name,
            "mode": "dry_run",
            "http_status": fetch_result.status_code,
            "not_modified": fetch_result.not_modified,
            "items_found": len(items),
            "below_min_expected": not health_ok,
            "health_warning": health_warning,
            "items": dry_items,
        }

    summary: SaveRunSummary = save_source_run(
        database_url,
        source=source,
        fetch_result=fetch_result,
        items=items,
        duration_ms=duration_ms,
        started_at=started_at,
    )
    return {
        "source_key": source.source_key,
        "name": source.name,
        "mode": "live",
        "http_status": fetch_result.status_code,
        "not_modified": summary.not_modified,
        "source_id": summary.source_id,
        "run_id": summary.run_id,
        "items_found": summary.items_found,
        "items_new": summary.items_new,
        "items_updated": summary.items_updated,
        "events_created": summary.events_created,
        "below_min_expected": not health_ok,
        "health_warning": health_warning,
    }


def build_parser() -> argparse.ArgumentParser:
    """Create the argument parser for `python -m examtithi.run`."""
    parser = argparse.ArgumentParser(
        prog="python -m examtithi.run",
        description="Fetch and parse an ExamTithi official notice source.",
    )
    parser.add_argument(
        "--source",
        help="Source key to run (e.g. pec_notices).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Fetch and parse live data without writing to the database.",
    )
    parser.add_argument(
        "--list-sources",
        action="store_true",
        help="List registered source keys and exit.",
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    """Run the source pipeline CLI entry point."""
    parser = build_parser()
    args = parser.parse_args(argv)

    if args.list_sources:
        for src in list_sources():
            print(f"{src.source_key}: {src.name} ({src.official_url})")
        return 0

    if not args.source:
        parser.error("either --source <id> or --list-sources is required")

    try:
        result = execute_source_run(args.source, dry_run=args.dry_run)
    except (KeyError, FetchError, DatabaseError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    print(json.dumps(result, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
