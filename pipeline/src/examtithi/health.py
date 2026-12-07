"""Scraper run health monitoring rules and Telegram owner alert sender."""

from __future__ import annotations

import argparse
import json
import os
import sys
from collections.abc import Sequence
from dataclasses import asdict, dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx

from examtithi.db import DatabaseError, connect_with_retry, load_env
from examtithi.sources.registry import get_source

DEFAULT_ZERO_STREAK = 3
DEFAULT_FAILURE_STREAK = 3
DEFAULT_MAX_ERROR_RATE = 0.25
DEFAULT_STALE_HOURS = 36


@dataclass(frozen=True)
class RunRecord:
    """Normalized projection of one scraper_runs row ordered newest-first."""

    status: str
    items_found: int
    parse_errors: int
    http_status: int | None
    finished_at: datetime


@dataclass(frozen=True)
class HealthAlert:
    """One triggered health rule violation for a source."""

    source_key: str
    rule: str
    severity: str
    message: str


def evaluate_source_health(
    source_key: str,
    *,
    min_expected_items: int,
    recent_runs: Sequence[RunRecord],
    now: datetime | None = None,
    zero_streak_limit: int = DEFAULT_ZERO_STREAK,
    failure_streak_limit: int = DEFAULT_FAILURE_STREAK,
    max_error_rate: float = DEFAULT_MAX_ERROR_RATE,
    stale_hours: int = DEFAULT_STALE_HOURS,
) -> list[HealthAlert]:
    """Evaluate health rules over newest-first runs for one source."""
    if not recent_runs:
        return []

    alerts: list[HealthAlert] = []
    current_time = now or datetime.now(UTC)

    # 1. Consecutive failed runs
    fail_streak = 0
    for run in recent_runs:
        if run.status == "failed":
            fail_streak += 1
        else:
            break
    if fail_streak >= failure_streak_limit:
        alerts.append(
            HealthAlert(
                source_key=source_key,
                rule="consecutive_failures",
                severity="critical",
                message=f"{fail_streak} consecutive failed runs",
            )
        )

    # 2. Zero items for N consecutive non-304 successful runs
    if min_expected_items >= 1:
        zero_streak = 0
        for run in recent_runs:
            if run.status != "success":
                break
            if run.http_status == 304:
                continue
            if run.items_found == 0:
                zero_streak += 1
            else:
                break
        if zero_streak >= zero_streak_limit:
            alerts.append(
                HealthAlert(
                    source_key=source_key,
                    rule="zero_items_streak",
                    severity="critical",
                    message=(
                        f"0 items parsed for {zero_streak} consecutive runs "
                        f"(expected >= {min_expected_items})"
                    ),
                )
            )

    # 3. Latest run parse error rate too high
    latest = recent_runs[0]
    total_attempted = max(1, latest.items_found + latest.parse_errors)
    if latest.parse_errors > 0 and (latest.parse_errors / total_attempted) > max_error_rate:
        rate_pct = round((latest.parse_errors / total_attempted) * 100, 1)
        alerts.append(
            HealthAlert(
                source_key=source_key,
                rule="high_parse_error_rate",
                severity="critical",
                message=(
                    f"Parse error rate {rate_pct}% "
                    f"({latest.parse_errors}/{total_attempted}) in latest run"
                ),
            )
        )

    # 4. Latest non-304 success run below min_expected_items
    if (
        latest.status == "success"
        and latest.http_status != 304
        and latest.items_found < min_expected_items
    ):
        alerts.append(
            HealthAlert(
                source_key=source_key,
                rule="below_min_expected",
                severity="warning",
                message=(
                    f"Latest run parsed {latest.items_found} items "
                    f"(expected >= {min_expected_items})"
                ),
            )
        )

    # 5. Stale schedule check (accounts for GitHub Actions cron jitter)
    last_success = next((r for r in recent_runs if r.status == "success"), None)
    if last_success is None or (current_time - last_success.finished_at) > timedelta(
        hours=stale_hours
    ):
        alerts.append(
            HealthAlert(
                source_key=source_key,
                rule="stale_schedule",
                severity="warning",
                message=f"No successful run within the last {stale_hours}h",
            )
        )

    return alerts


def _effective_fetch_mode(source_key: str, db_fetch_mode: str | None) -> str | None:
    try:
        return get_source(source_key).fetch_mode
    except KeyError:
        return db_fetch_mode


def check_all_sources_health(
    database_url: str | None = None,
    *,
    now: datetime | None = None,
    fetch_mode: str | None = "gh_actions",
    zero_streak_limit: int = DEFAULT_ZERO_STREAK,
    failure_streak_limit: int = DEFAULT_FAILURE_STREAK,
    max_error_rate: float = DEFAULT_MAX_ERROR_RATE,
    stale_hours: int = DEFAULT_STALE_HOURS,
) -> tuple[dict[str, object], list[HealthAlert]]:
    """Query active sources and recent scraper_runs to compute health alerts."""
    load_env()
    all_alerts: list[HealthAlert] = []
    sources_checked = 0

    with connect_with_retry(database_url, for_migrations=False) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, source_key, min_expected_items, fetch_mode
                FROM sources
                WHERE is_active = TRUE
                ORDER BY source_key
                """
            )
            sources = [
                (int(sid), str(skey), int(min_exp))
                for sid, skey, min_exp, db_mode in cur.fetchall()
                if fetch_mode is None
                or _effective_fetch_mode(str(skey), db_mode) == fetch_mode
            ]
            sources_checked = len(sources)

            for source_id, source_key, min_expected in sources:
                cur.execute(
                    """
                    SELECT
                        status,
                        items_found,
                        parse_errors,
                        http_status,
                        COALESCE(finished_at, started_at) AS finished_ts
                    FROM scraper_runs
                    WHERE source_id = %s
                    ORDER BY started_at DESC, id DESC
                    LIMIT 10
                    """,
                    (int(source_id),),
                )
                runs = [
                    RunRecord(
                        status=str(r[0]),
                        items_found=int(r[1] or 0),
                        parse_errors=int(r[2] or 0),
                        http_status=int(r[3]) if r[3] is not None else None,
                        finished_at=(
                            r[4]
                            if r[4].tzinfo is not None
                            else r[4].replace(tzinfo=UTC)
                        ),
                    )
                    for r in cur.fetchall()
                ]
                alerts = evaluate_source_health(
                    str(source_key),
                    min_expected_items=int(min_expected),
                    recent_runs=runs,
                    now=now,
                    zero_streak_limit=zero_streak_limit,
                    failure_streak_limit=failure_streak_limit,
                    max_error_rate=max_error_rate,
                    stale_hours=stale_hours,
                )
                all_alerts.extend(alerts)

    report: dict[str, object] = {
        "sources_checked": sources_checked,
        "healthy": len(all_alerts) == 0,
        "alerts_count": len(all_alerts),
        "alerts": [asdict(a) for a in all_alerts],
    }
    return report, all_alerts


def format_telegram_alert(alerts: Sequence[HealthAlert]) -> str:
    """Format health alerts into a concise Telegram message under 4096 chars."""
    lines = [f"ExamTithi Health Alert ({len(alerts)} issue(s)):"]
    for alert in alerts[:20]:
        lines.append(
            f"- [{alert.severity.upper()}] {alert.source_key} ({alert.rule}): {alert.message}"
        )
    if len(alerts) > 20:
        lines.append(f"... and {len(alerts) - 20} more")
    return "\n".join(lines)[:3800]


def send_telegram_alert(
    alerts: Sequence[HealthAlert],
    *,
    bot_token: str | None = None,
    chat_id: str | None = None,
    timeout: float = 10.0,
    transport: httpx.BaseTransport | None = None,
) -> dict[str, object]:
    """Send health alerts to the owner via Telegram Bot API if configured."""
    if not alerts:
        return {"sent": False, "reason": "no_alerts"}

    load_env()
    raw_token = bot_token if bot_token is not None else os.environ.get("TELEGRAM_BOT_TOKEN", "")
    raw_chat = chat_id if chat_id is not None else os.environ.get("TELEGRAM_ALERT_CHAT_ID", "")
    token = raw_token.strip()
    target = raw_chat.strip()

    if (
        not token
        or token == "123456789:your-telegram-bot-token-here"
        or not target
    ):
        return {"sent": False, "reason": "missing_telegram_config"}

    url = f"https://api.telegram.org/bot{token}/sendMessage"
    payload = {
        "chat_id": target,
        "text": format_telegram_alert(alerts),
        "disable_web_page_preview": True,
    }
    client_kwargs: dict[str, Any] = {"timeout": timeout}
    if transport is not None:
        client_kwargs["transport"] = transport

    with httpx.Client(**client_kwargs) as client:
        resp = client.post(url, json=payload)
        resp.raise_for_status()
        data = resp.json()

    return {"sent": bool(data.get("ok", True)), "alerts_sent": len(alerts)}


def build_parser() -> argparse.ArgumentParser:
    """Create the argument parser for `python -m examtithi.health`."""
    parser = argparse.ArgumentParser(
        prog="python -m examtithi.health",
        description="Evaluate scraper_runs health rules and optionally send Telegram alerts.",
    )
    parser.add_argument(
        "--notify",
        action="store_true",
        help="Send a Telegram alert to the owner if any health rule triggers.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Evaluate health rules without sending Telegram notifications.",
    )
    parser.add_argument(
        "--fail-on-critical",
        action="store_true",
        help="Exit with code 2 if any critical health alert is active.",
    )
    parser.add_argument(
        "--all-modes",
        action="store_true",
        help="Evaluate active sources across all fetch modes instead of gh_actions only.",
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    """CLI entry point for ExamTithi health monitoring."""
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        report, alerts = check_all_sources_health(
            fetch_mode=None if args.all_modes else "gh_actions",
        )
    except DatabaseError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    notification: dict[str, object] = {"sent": False, "reason": "notify_not_requested"}
    if args.notify and not args.dry_run:
        try:
            notification = send_telegram_alert(alerts)
        except httpx.HTTPError as exc:
            notification = {"sent": False, "error": str(exc)}

    output = {**report, "notification": notification}
    print(json.dumps(output, indent=2, ensure_ascii=False))

    if args.fail_on_critical and any(a.severity == "critical" for a in alerts):
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
