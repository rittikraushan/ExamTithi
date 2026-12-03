"""Event-to-subscriber matcher and idempotent Telegram notification outbox sender."""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx

from examtithi.db import DatabaseError, connect_with_retry, load_env

DEFAULT_MAX_ATTEMPTS = 5
DEFAULT_DM_DELAY_SECONDS = 0.05  # <= 20 msgs/sec (below Telegram's ~30/sec global limit)
DEFAULT_PER_CHAT_DELAY_SECONDS = 1.0  # <= 1 msg/sec per individual chat
DEFAULT_CHANNEL_DELAY_SECONDS = 3.1  # <= 20 msgs/min per channel/group


@dataclass(frozen=True)
class OutboxItem:
    """One pending/retryable notification_outbox row joined with event and target info."""

    outbox_id: int
    event_id: int
    user_id: str | None
    channel: str
    reminder_kind: str
    attempts: int
    chat_id: int | None
    title: str
    stage: str
    official_url: str
    application_end_date: str | None
    exam_date: str | None
    source_name: str


def format_event_message(item: OutboxItem) -> str:
    """Format a verified notice into a concise Telegram message."""
    lines = [
        f"[{item.source_name}] {item.title}",
        f"Stage: {item.stage.replace('_', ' ').title()}",
    ]
    if item.application_end_date:
        lines.append(f"Last Date: {item.application_end_date}")
    if item.exam_date:
        lines.append(f"Exam Date: {item.exam_date}")
    lines.append(f"Official Link: {item.official_url}")
    return "\n".join(lines)[:4000]


def enqueue_notifications_for_published_events(
    database_url: str | None = None,
    *,
    event_id: int | None = None,
    include_channel: bool = True,
    limit: int = 50,
) -> dict[str, int]:
    """Match published events to active Telegram subscribers and enqueue idempotent outbox rows."""
    load_env()
    channel_enqueued = 0
    dm_enqueued = 0
    events_matched = 0

    with connect_with_retry(database_url, for_migrations=False) as conn:
        with conn.transaction():
            with conn.cursor() as cur:
                where = ["e.status = 'published'"]
                params: list[Any] = []
                if event_id is not None:
                    where.append("e.id = %s")
                    params.append(int(event_id))
                params.append(max(1, limit))

                cur.execute(
                    f"""
                    SELECT e.id, e.exam_id, s.category
                    FROM events e
                    JOIN sources s ON s.id = e.source_id
                    WHERE {" AND ".join(where)}
                    ORDER BY e.published_at DESC NULLS LAST, e.id DESC
                    LIMIT %s
                    """,
                    tuple(params),
                )
                events = cur.fetchall()
                events_matched = len(events)

                for ev_id, exam_id, src_category in events:
                    if include_channel:
                        ch_key = f"tg_ch:{int(ev_id)}:instant"
                        cur.execute(
                            """
                            INSERT INTO notification_outbox (
                                event_id, user_id, channel, reminder_kind, idempotency_key, status
                            )
                            VALUES (%s, NULL, 'telegram_channel', 'instant', %s, 'pending')
                            ON CONFLICT DO NOTHING
                            RETURNING id
                            """,
                            (int(ev_id), ch_key),
                        )
                        if cur.fetchone() is not None:
                            channel_enqueued += 1

                    cur.execute(
                        """
                        SELECT DISTINCT u.id
                        FROM subscriptions sub
                        JOIN users u ON u.id = sub.user_id
                        WHERE sub.channel = 'telegram'
                          AND sub.is_enabled = TRUE
                          AND u.is_active = TRUE
                          AND u.telegram_chat_id IS NOT NULL
                          AND (sub.exam_id IS NULL OR sub.exam_id = %s)
                          AND (sub.category IS NULL OR sub.category = %s)
                          AND (sub.state_code IS NULL OR u.state_code IS NULL
                               OR sub.state_code = u.state_code)
                        """,
                        (exam_id, src_category),
                    )
                    for (user_id,) in cur.fetchall():
                        dm_key = f"tg_dm:{int(ev_id)}:{user_id}:instant"
                        cur.execute(
                            """
                            INSERT INTO notification_outbox (
                                event_id, user_id, channel, reminder_kind, idempotency_key, status
                            )
                            VALUES (%s, %s, 'telegram_dm', 'instant', %s, 'pending')
                            ON CONFLICT DO NOTHING
                            RETURNING id
                            """,
                            (int(ev_id), str(user_id), dm_key),
                        )
                        if cur.fetchone() is not None:
                            dm_enqueued += 1

    return {
        "events_matched": events_matched,
        "channel_enqueued": channel_enqueued,
        "dm_enqueued": dm_enqueued,
    }


def deliver_pending_notifications(
    database_url: str | None = None,
    *,
    limit: int = 50,
    max_attempts: int = DEFAULT_MAX_ATTEMPTS,
    bot_token: str | None = None,
    public_channel: str | None = None,
    dry_run: bool = False,
    transport: httpx.BaseTransport | None = None,
    sleep_fn: Callable[[float], None] = time.sleep,
) -> dict[str, Any]:
    """Deliver due outbox rows with Telegram rate limits, retries, and block handling."""
    load_env()
    token = (
        bot_token if bot_token is not None else os.environ.get("TELEGRAM_BOT_TOKEN", "")
    ).strip()
    channel_target = (
        public_channel
        if public_channel is not None
        else os.environ.get("TELEGRAM_PUBLIC_CHANNEL", "")
    ).strip()

    has_token = bool(token) and token != "123456789:your-telegram-bot-token-here"
    has_channel = bool(channel_target) and channel_target != "@your_examtithi_channel"

    summary: dict[str, Any] = {
        "mode": "dry_run" if dry_run else "live",
        "due": 0,
        "sent": 0,
        "failed": 0,
        "dead": 0,
        "blocked_users_disabled": 0,
        "skipped": 0,
    }

    with connect_with_retry(database_url, for_migrations=False) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT
                    o.id,
                    o.event_id,
                    o.user_id::text,
                    o.channel,
                    o.reminder_kind,
                    o.attempts,
                    u.telegram_chat_id,
                    e.title,
                    e.stage,
                    e.official_url,
                    e.application_end_date::text,
                    e.exam_date::text,
                    s.name
                FROM notification_outbox o
                JOIN events e ON e.id = o.event_id
                JOIN sources s ON s.id = e.source_id
                LEFT JOIN users u ON u.id = o.user_id
                WHERE o.status IN ('pending', 'failed')
                  AND o.next_attempt_at <= NOW()
                  AND o.channel IN ('telegram_dm', 'telegram_channel')
                ORDER BY o.next_attempt_at ASC, o.id ASC
                LIMIT %s
                """,
                (max(1, limit),),
            )
            items = [
                OutboxItem(
                    outbox_id=int(r[0]),
                    event_id=int(r[1]),
                    user_id=str(r[2]) if r[2] is not None else None,
                    channel=str(r[3]),
                    reminder_kind=str(r[4]),
                    attempts=int(r[5]),
                    chat_id=int(r[6]) if r[6] is not None else None,
                    title=str(r[7]),
                    stage=str(r[8]),
                    official_url=str(r[9]),
                    application_end_date=str(r[10]) if r[10] is not None else None,
                    exam_date=str(r[11]) if r[11] is not None else None,
                    source_name=str(r[12]),
                )
                for r in cur.fetchall()
            ]

        summary["due"] = len(items)
        if dry_run or not has_token or not items:
            if not dry_run and not has_token:
                summary["skipped"] = len(items)
                summary["skip_reason"] = "missing_telegram_bot_token"
            return summary

        last_sent_global = 0.0
        last_sent_channel = 0.0
        last_sent_by_chat: dict[int, float] = {}

        client_kwargs: dict[str, Any] = {"timeout": 10.0}
        if transport is not None:
            client_kwargs["transport"] = transport

        with httpx.Client(**client_kwargs) as client:
            for item in items:
                target_chat: str | int | None = None
                if item.channel == "telegram_channel":
                    if not has_channel:
                        summary["skipped"] += 1
                        continue
                    target_chat = channel_target
                else:
                    if item.chat_id is None:
                        with conn.transaction():
                            with conn.cursor() as cur:
                                cur.execute(
                                    """
                                    UPDATE notification_outbox
                                    SET status = 'dead',
                                        attempts = attempts + 1,
                                        last_error = 'Missing user telegram_chat_id',
                                        updated_at = NOW()
                                    WHERE id = %s
                                    """,
                                    (item.outbox_id,),
                                )
                        summary["dead"] += 1
                        continue
                    target_chat = item.chat_id

                # Respect Telegram official rate limits
                now_mono = time.monotonic()
                if item.channel == "telegram_channel" and last_sent_channel > 0:
                    wait_ch = DEFAULT_CHANNEL_DELAY_SECONDS - (now_mono - last_sent_channel)
                    if wait_ch > 0:
                        sleep_fn(wait_ch)
                elif item.chat_id is not None and item.chat_id in last_sent_by_chat:
                    wait_chat = DEFAULT_PER_CHAT_DELAY_SECONDS - (
                        now_mono - last_sent_by_chat[item.chat_id]
                    )
                    if wait_chat > 0:
                        sleep_fn(wait_chat)
                elif last_sent_global > 0:
                    wait_g = DEFAULT_DM_DELAY_SECONDS - (now_mono - last_sent_global)
                    if wait_g > 0:
                        sleep_fn(wait_g)

                url = f"https://api.telegram.org/bot{token}/sendMessage"
                payload = {
                    "chat_id": target_chat,
                    "text": format_event_message(item),
                    "disable_web_page_preview": True,
                }

                try:
                    resp = client.post(url, json=payload)
                except httpx.HTTPError as exc:
                    _mark_retry_or_dead(
                        conn,
                        item=item,
                        max_attempts=max_attempts,
                        error_msg=str(exc),
                        retry_after_seconds=None,
                    )
                    if item.attempts + 1 >= max_attempts:
                        summary["dead"] += 1
                    else:
                        summary["failed"] += 1
                    continue

                now_after = time.monotonic()
                last_sent_global = now_after
                if item.channel == "telegram_channel":
                    last_sent_channel = now_after
                elif item.chat_id is not None:
                    last_sent_by_chat[item.chat_id] = now_after

                if resp.status_code == 200:
                    with conn.transaction():
                        with conn.cursor() as cur:
                            cur.execute(
                                """
                                UPDATE notification_outbox
                                SET status = 'sent',
                                    attempts = attempts + 1,
                                    sent_at = NOW(),
                                    last_error = NULL,
                                    updated_at = NOW()
                                WHERE id = %s
                                """,
                                (item.outbox_id,),
                            )
                    summary["sent"] += 1
                elif resp.status_code == 403:
                    with conn.transaction():
                        with conn.cursor() as cur:
                            cur.execute(
                                """
                                UPDATE notification_outbox
                                SET status = 'dead',
                                    attempts = attempts + 1,
                                    last_error = %s,
                                    updated_at = NOW()
                                WHERE id = %s
                                """,
                                (f"HTTP 403 blocked/forbidden: {resp.text[:250]}", item.outbox_id),
                            )
                            if item.user_id is not None:
                                cur.execute(
                                    """
                                    UPDATE subscriptions
                                    SET is_enabled = FALSE, updated_at = NOW()
                                    WHERE user_id = %s AND channel = 'telegram'
                                    """,
                                    (item.user_id,),
                                )
                    summary["dead"] += 1
                    if item.user_id is not None:
                        summary["blocked_users_disabled"] += 1
                else:
                    retry_after: int | None = None
                    if resp.status_code == 429:
                        try:
                            params_obj = resp.json().get("parameters", {})
                            retry_after = int(params_obj.get("retry_after", 5))
                        except (ValueError, TypeError):
                            retry_after = 5
                    _mark_retry_or_dead(
                        conn,
                        item=item,
                        max_attempts=max_attempts,
                        error_msg=f"HTTP {resp.status_code}: {resp.text[:250]}",
                        retry_after_seconds=retry_after,
                    )
                    if item.attempts + 1 >= max_attempts:
                        summary["dead"] += 1
                    else:
                        summary["failed"] += 1

    return summary


def _mark_retry_or_dead(
    conn: Any,
    *,
    item: OutboxItem,
    max_attempts: int,
    error_msg: str,
    retry_after_seconds: int | None,
) -> None:
    next_attempts = item.attempts + 1
    new_status = "dead" if next_attempts >= max_attempts else "failed"
    delay = (
        retry_after_seconds
        if retry_after_seconds is not None
        else min(3600, 30 * (2**item.attempts))
    )
    next_attempt_at = datetime.now(UTC) + timedelta(seconds=delay)
    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE notification_outbox
                SET status = %s,
                    attempts = %s,
                    next_attempt_at = %s,
                    last_error = %s,
                    updated_at = NOW()
                WHERE id = %s
                """,
                (new_status, next_attempts, next_attempt_at, error_msg[:500], item.outbox_id),
            )


def build_parser() -> argparse.ArgumentParser:
    """Create the argument parser for `python -m examtithi.notify`."""
    parser = argparse.ArgumentParser(
        prog="python -m examtithi.notify",
        description="Enqueue matched notifications and deliver pending Telegram outbox messages.",
    )
    parser.add_argument(
        "--enqueue",
        action="store_true",
        help="Match published events to Telegram subscribers and public channel.",
    )
    parser.add_argument(
        "--send",
        action="store_true",
        help="Deliver pending/due notification_outbox items.",
    )
    parser.add_argument("--event-id", type=int, help="Restrict enqueueing to one event ID.")
    parser.add_argument("--limit", type=int, default=50, help="Max items per phase.")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Inspect due outbox items without sending Telegram messages.",
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    """CLI entry point for notification matching and delivery."""
    parser = build_parser()
    args = parser.parse_args(argv)
    do_enqueue = args.enqueue or not args.send
    do_send = args.send or not args.enqueue

    output: dict[str, Any] = {}
    try:
        if do_enqueue and not args.dry_run:
            output["enqueue"] = enqueue_notifications_for_published_events(
                event_id=args.event_id,
                limit=args.limit,
            )
        if do_send:
            output["deliver"] = deliver_pending_notifications(
                limit=args.limit,
                dry_run=args.dry_run,
            )
    except DatabaseError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    print(json.dumps(output, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
