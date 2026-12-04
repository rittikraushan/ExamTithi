"""Data-retention cleanup helpers matching ExamTithi's published retention rule."""

from __future__ import annotations

import argparse
import json
import sys
from collections.abc import Sequence
from datetime import UTC, datetime, timedelta
from typing import Any

from examtithi.db import DatabaseError, connect_with_retry, load_env

DEFAULT_LOG_RETENTION_DAYS = 90
DEFAULT_ARCHIVE_DAYS = 365


def apply_retention_policy(
    database_url: str | None = None,
    *,
    log_retention_days: int = DEFAULT_LOG_RETENTION_DAYS,
    archive_days: int = DEFAULT_ARCHIVE_DAYS,
    dry_run: bool = False,
) -> dict[str, Any]:
    """Prune old operational logs (>90d) and archive expired notices (>365d)."""
    load_env()
    now = datetime.now(UTC)
    log_cutoff = now - timedelta(days=max(1, log_retention_days))
    archive_cutoff = (now - timedelta(days=max(1, archive_days))).date()

    with connect_with_retry(database_url, for_migrations=False) as conn:
        with conn.transaction():
            with conn.cursor() as cur:
                if dry_run:
                    cur.execute(
                        "SELECT COUNT(*) FROM scraper_runs WHERE started_at < %s",
                        (log_cutoff,),
                    )
                    runs_count = int(cur.fetchone()[0])
                    cur.execute(
                        """
                        SELECT COUNT(*) FROM notification_outbox
                        WHERE status IN ('sent', 'dead') AND updated_at < %s
                        """,
                        (log_cutoff,),
                    )
                    outbox_count = int(cur.fetchone()[0])
                    cur.execute(
                        """
                        SELECT COUNT(*) FROM events
                        WHERE status = 'published'
                          AND COALESCE(application_end_date, exam_date, fetched_at::date) < %s
                        """,
                        (archive_cutoff,),
                    )
                    archive_count = int(cur.fetchone()[0])
                else:
                    cur.execute(
                        "DELETE FROM scraper_runs WHERE started_at < %s",
                        (log_cutoff,),
                    )
                    runs_count = int(cur.rowcount or 0)
                    cur.execute(
                        """
                        DELETE FROM notification_outbox
                        WHERE status IN ('sent', 'dead') AND updated_at < %s
                        """,
                        (log_cutoff,),
                    )
                    outbox_count = int(cur.rowcount or 0)
                    cur.execute(
                        """
                        UPDATE events
                        SET status = 'archived', updated_at = NOW()
                        WHERE status = 'published'
                          AND COALESCE(application_end_date, exam_date, fetched_at::date) < %s
                        """,
                        (archive_cutoff,),
                    )
                    archive_count = int(cur.rowcount or 0)

    return {
        "mode": "dry_run" if dry_run else "live",
        "scraper_runs_pruned": runs_count,
        "outbox_logs_pruned": outbox_count,
        "events_archived": archive_count,
    }


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="python -m examtithi.retention",
        description="Apply ExamTithi's data-retention rule (prune 90d logs, archive 365d notices).",
    )
    parser.add_argument("--dry-run", action="store_true", help="Count affected rows only.")
    args = parser.parse_args(argv)
    try:
        res = apply_retention_policy(dry_run=args.dry_run)
    except DatabaseError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    print(json.dumps(res, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
