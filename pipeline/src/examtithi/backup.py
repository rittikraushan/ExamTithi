"""Public-table-only backup exporter for ExamTithi.

SECURITY INVARIANT: Never export personal tables (`users`, `subscriptions`,
`notification_outbox`, `audit_log`, `review_queue`) into public repos or
public GitHub Actions artifacts.
"""

from __future__ import annotations

import argparse
import json
import sys
from collections.abc import Sequence
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

from examtithi.db import DatabaseError, connect_with_retry, load_env

PUBLIC_BACKUP_TABLES: tuple[str, ...] = (
    "sources",
    "exams",
    "raw_documents",
    "events",
)

FORBIDDEN_PERSONAL_TABLES: frozenset[str] = frozenset(
    {
        "users",
        "subscriptions",
        "notification_outbox",
        "audit_log",
        "review_queue",
    }
)

_TABLE_QUERIES: dict[str, str] = {
    "sources": """
        SELECT id, source_key, name, category, official_url, allowed_domain,
               page_type, fetch_mode, is_active, last_fetched_at
        FROM sources
        ORDER BY id ASC
    """,
    "exams": """
        SELECT id, slug, title, body_name, category, state_code, official_portal_url
        FROM exams
        ORDER BY id ASC
    """,
    "raw_documents": """
        SELECT id, source_id, canonical_url, raw_url, content_hash, title_raw,
               mime_type, status_code, first_seen_at, last_seen_at
        FROM raw_documents
        ORDER BY id ASC
    """,
    "events": """
        SELECT id, raw_document_id, source_id, exam_id, event_key, event_type,
               title, stage, application_start_date, application_end_date,
               exam_date, vacancies_summary, eligibility_summary, official_url,
               confidence, status, published_at, fetched_at
        FROM events
        WHERE status IN ('published', 'archived')
        ORDER BY id ASC
    """,
}


def _json_default(value: Any) -> Any:
    if isinstance(value, datetime | date):
        return value.isoformat()
    return str(value)


def export_public_tables(
    database_url: str | None = None,
    *,
    output_path: Path | None = None,
) -> dict[str, Any]:
    """Export only non-personal public tables into a deterministic JSON snapshot."""
    load_env()
    for table_name in PUBLIC_BACKUP_TABLES:
        if table_name in FORBIDDEN_PERSONAL_TABLES or table_name not in _TABLE_QUERIES:
            raise ValueError(f"Unsafe backup table requested: {table_name!r}")

    tables_payload: dict[str, list[dict[str, Any]]] = {}
    counts: dict[str, int] = {}

    with connect_with_retry(database_url, for_migrations=False) as conn:
        with conn.cursor() as cur:
            for table_name in PUBLIC_BACKUP_TABLES:
                cur.execute(_TABLE_QUERIES[table_name])
                col_names = [desc.name for desc in (cur.description or [])]
                rows = [dict(zip(col_names, row, strict=True)) for row in cur.fetchall()]
                tables_payload[table_name] = rows
                counts[table_name] = len(rows)

    snapshot = {
        "exported_at": datetime.now(UTC).isoformat(),
        "tables": list(PUBLIC_BACKUP_TABLES),
        "counts": counts,
        "data": tables_payload,
    }

    if output_path is not None:
        output_path.parent.mkdir(parents=True, exist_ok=True)
        output_path.write_text(
            json.dumps(snapshot, indent=2, default=_json_default, ensure_ascii=False),
            encoding="utf-8",
        )

    return snapshot


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="python -m examtithi.backup",
        description="Export non-personal public ExamTithi tables to JSON.",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("backups/public-snapshot.json"),
        help="Output JSON file path.",
    )
    args = parser.parse_args(argv)
    try:
        snapshot = export_public_tables(output_path=args.output)
    except DatabaseError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    print(
        json.dumps(
            {
                "exported_at": snapshot["exported_at"],
                "output": str(args.output),
                "counts": snapshot["counts"],
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
