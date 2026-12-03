"""Command-line interface for ExamTithi."""

from __future__ import annotations

import argparse
import sys
from collections.abc import Sequence

from examtithi import __version__
from examtithi.db import DatabaseError, check_connection
from examtithi.extract_pipeline import DEFAULT_DAILY_LLM_CAP
from examtithi.extract_pipeline import main as extract_main
from examtithi.health import main as health_main
from examtithi.migrate import apply_migrations, default_migrations_dir
from examtithi.notify import main as notify_main
from examtithi.run import main as run_main


def build_parser() -> argparse.ArgumentParser:
    """Create the root CLI argument parser."""
    parser = argparse.ArgumentParser(
        prog="examtithi",
        description="ExamTithi notice watcher and extraction CLI.",
    )
    parser.add_argument(
        "-V",
        "--version",
        action="version",
        version=f"%(prog)s {__version__}",
    )

    subparsers = parser.add_subparsers(dest="command")
    db_parser = subparsers.add_parser(
        "db",
        help="Database connectivity and migration commands.",
    )
    parser.set_defaults(_db_parser=db_parser)
    db_subparsers = db_parser.add_subparsers(dest="db_command")

    db_subparsers.add_parser(
        "check",
        help="Test PostgreSQL connectivity and list ExamTithi tables.",
    )

    migrate_parser = db_subparsers.add_parser(
        "migrate",
        help="Apply numbered SQL migrations using Supabase Session Mode (port 5432).",
    )
    migrate_parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Show migration status without modifying the database.",
    )
    migrate_parser.add_argument(
        "--offline",
        action="store_true",
        help="Inspect local migration files only (requires --dry-run).",
    )

    db_subparsers.add_parser(
        "rollback-plan",
        help="Print the documented migration rollback procedure.",
    )

    run_parser = subparsers.add_parser(
        "run",
        help="Fetch and parse an official notice source.",
    )
    run_parser.add_argument(
        "--source",
        help="Source key to run (e.g. pec_notices).",
    )
    run_parser.add_argument(
        "--all",
        action="store_true",
        dest="run_all",
        help="Run all registered gh_actions sources.",
    )
    run_parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Fetch and parse live data without touching the database.",
    )
    run_parser.add_argument(
        "--list-sources",
        action="store_true",
        help="List registered source keys and exit.",
    )

    extract_parser = subparsers.add_parser(
        "extract",
        help="Extract PDF text and structured fields from pending documents.",
    )
    extract_parser.add_argument("--source", help="Filter extraction to one source_key.")
    extract_parser.add_argument(
        "--limit",
        type=int,
        default=10,
        help="Max pending documents to process.",
    )
    extract_parser.add_argument(
        "--daily-cap",
        type=int,
        default=DEFAULT_DAILY_LLM_CAP,
        help="Max daily LLM calls before deferring.",
    )
    extract_parser.add_argument(
        "--no-llm",
        action="store_true",
        help="Use deterministic no-LLM fallback only.",
    )
    extract_parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Run extraction without modifying the database.",
    )

    health_parser = subparsers.add_parser(
        "health",
        help="Evaluate scraper_runs health rules and optionally alert on Telegram.",
    )
    health_parser.add_argument(
        "--notify",
        action="store_true",
        help="Send a Telegram alert if any health rule triggers.",
    )
    health_parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Evaluate health rules without sending Telegram alerts.",
    )
    health_parser.add_argument(
        "--fail-on-critical",
        action="store_true",
        help="Exit with code 2 when any critical alert is present.",
    )

    notify_parser = subparsers.add_parser(
        "notify",
        help="Match published events and deliver Telegram outbox notifications.",
    )
    notify_parser.add_argument("--enqueue", action="store_true", help="Enqueue matched events.")
    notify_parser.add_argument("--send", action="store_true", help="Deliver due outbox items.")
    notify_parser.add_argument("--limit", type=int, default=50, help="Max items per phase.")
    notify_parser.add_argument("--dry-run", action="store_true", help="Dry-run delivery.")
    return parser


def _handle_db_command(args: argparse.Namespace) -> int:
    if args.db_command == "check":
        info = check_connection()
        print(f"Database OK: {info['database']} (user: {info['user']})")
        print(f"Server: {info['server_version']}")
        print(
            f"Expected tables present ({len(info['expected_tables_present'])}): "
            f"{', '.join(info['expected_tables_present']) or 'none'}"
        )
        if info["missing_tables"]:
            missing = ", ".join(info["missing_tables"])
            print(f"Missing tables ({len(info['missing_tables'])}): {missing}")
        return 0

    if args.db_command == "migrate":
        results = apply_migrations(dry_run=args.dry_run, offline=args.offline)
        for item in results:
            print(f"{item['status']}: {item['version']} ({item['checksum'][:12]})")
        return 0

    if args.db_command == "rollback-plan":
        down_file = default_migrations_dir() / "0001_initial_schema.down.sql"
        print("ExamTithi Rollback Procedure:")
        print("1. Read docs/DATABASE.md before making destructive schema changes.")
        print("2. Prefer a new forward-fix migration (0002_*.sql) if live data exists.")
        print(f"3. For an empty/initial 0001 reset only, review and run: {down_file}")
        print("4. Re-run `python -m examtithi db check` to confirm resulting table state.")
        return 0

    return 1


def main(argv: Sequence[str] | None = None) -> int:
    """Run the ExamTithi CLI and return an exit status code."""
    parser = build_parser()
    args = parser.parse_args(argv)
    if args.command is None:
        parser.print_help()
        return 0

    if args.command == "db":
        if args.db_command is None:
            args._db_parser.print_help()
            return 0
        try:
            return _handle_db_command(args)
        except DatabaseError as exc:
            print(f"ERROR: {exc}", file=sys.stderr)
            return 1

    if args.command == "run":
        forwarded: list[str] = []
        if args.list_sources:
            forwarded.append("--list-sources")
        if args.run_all:
            forwarded.append("--all")
        if args.source:
            forwarded.extend(["--source", args.source])
        if args.dry_run:
            forwarded.append("--dry-run")
        return run_main(forwarded)

    if args.command == "health":
        health_args: list[str] = []
        if args.notify:
            health_args.append("--notify")
        if args.dry_run:
            health_args.append("--dry-run")
        if args.fail_on_critical:
            health_args.append("--fail-on-critical")
        return health_main(health_args)

    if args.command == "notify":
        notify_args = ["--limit", str(args.limit)]
        if args.enqueue:
            notify_args.append("--enqueue")
        if args.send:
            notify_args.append("--send")
        if args.dry_run:
            notify_args.append("--dry-run")
        return notify_main(notify_args)

    if args.command == "extract":
        extract_args = ["--limit", str(args.limit), "--daily-cap", str(args.daily_cap)]
        if args.source:
            extract_args.extend(["--source", args.source])
        if args.no_llm:
            extract_args.append("--no-llm")
        if args.dry_run:
            extract_args.append("--dry-run")
        return extract_main(extract_args)

    parser.print_help()
    return 0
