"""Tests for Step 9 notification matcher, idempotent outbox delivery, rate limits, and 403/429."""

from __future__ import annotations

import json
from typing import Any

import httpx
import pytest

from examtithi.notify import (
    deliver_pending_notifications,
    enqueue_notifications_for_published_events,
)


def _install_fake_outbox_db(monkeypatch: pytest.MonkeyPatch) -> dict[str, Any]:
    state: dict[str, Any] = {
        "events": [
            {
                "id": 101,
                "exam_id": 1,
                "category": "nta",
                "source_name": "NTA Main Portal",
                "title": "CUET UG 2026 Admit Card Released",
                "stage": "admit_card",
                "official_url": "https://nta.ac.in/Download/Notice/admit.pdf",
                "application_end_date": None,
                "exam_date": "2026-05-15",
                "status": "published",
            }
        ],
        "users": {
            "00000000-0000-0000-0000-000000000011": {
                "telegram_chat_id": 555111,
                "state_code": None,
                "is_active": True,
            }
        },
        "subscriptions": [
            {
                "user_id": "00000000-0000-0000-0000-000000000011",
                "exam_id": None,
                "category": "nta",
                "state_code": None,
                "channel": "telegram",
                "is_enabled": True,
            }
        ],
        "outbox": [],
        "outbox_keys": set(),
    }

    class FakeTx:
        def __enter__(self) -> FakeTx:
            return self

        def __exit__(self, *args: object) -> None:
            return None

    class FakeCursor:
        def __init__(self) -> None:
            self._one: tuple[Any, ...] | None = None
            self._all: list[tuple[Any, ...]] = []

        def __enter__(self) -> FakeCursor:
            return self

        def __exit__(self, *args: object) -> None:
            return None

        def execute(self, sql: str, params: tuple[Any, ...] | None = None) -> None:
            self._one = None
            self._all = []
            if "FROM events e" in sql and "e.status = 'published'" in sql:
                self._all = [
                    (ev["id"], ev["exam_id"], ev["category"])
                    for ev in state["events"]
                    if ev["status"] == "published"
                ]
            elif "FROM subscriptions sub" in sql:
                assert params is not None
                exam_id, src_cat = params
                matched = []
                for sub in state["subscriptions"]:
                    user = state["users"].get(sub["user_id"])
                    if (
                        sub["channel"] == "telegram"
                        and sub["is_enabled"]
                        and user
                        and user["is_active"]
                        and user["telegram_chat_id"] is not None
                        and (sub["exam_id"] is None or sub["exam_id"] == exam_id)
                        and (sub["category"] is None or sub["category"] == src_cat)
                    ):
                        matched.append((sub["user_id"],))
                self._all = matched
            elif "INSERT INTO notification_outbox" in sql:
                assert params is not None
                if "'telegram_channel'" in sql:
                    ev_id, key = params
                    user_id = None
                    channel = "telegram_channel"
                else:
                    ev_id, user_id, key = params
                    channel = "telegram_dm"
                fallback_uid = "00000000-0000-0000-0000-000000000000"
                uniq = (ev_id, user_id or fallback_uid, channel, "instant")
                if key not in state["outbox_keys"] and uniq not in state["outbox_keys"]:
                    state["outbox_keys"].add(key)
                    state["outbox_keys"].add(uniq)
                    oid = len(state["outbox"]) + 1
                    state["outbox"].append(
                        {
                            "id": oid,
                            "event_id": ev_id,
                            "user_id": user_id,
                            "channel": channel,
                            "reminder_kind": "instant",
                            "status": "pending",
                            "attempts": 0,
                            "last_error": None,
                        }
                    )
                    self._one = (oid,)
            elif "FROM notification_outbox o" in sql:
                rows = []
                for o in state["outbox"]:
                    if o["status"] in ("pending", "failed"):
                        ev = next(e for e in state["events"] if e["id"] == o["event_id"])
                        user = state["users"].get(o["user_id"]) if o["user_id"] else None
                        rows.append(
                            (
                                o["id"],
                                o["event_id"],
                                o["user_id"],
                                o["channel"],
                                o["reminder_kind"],
                                o["attempts"],
                                user["telegram_chat_id"] if user else None,
                                ev["title"],
                                ev["stage"],
                                ev["official_url"],
                                ev["application_end_date"],
                                ev["exam_date"],
                                ev["source_name"],
                            )
                        )
                self._all = rows
            elif "UPDATE notification_outbox" in sql and "SET status = 'sent'" in sql:
                assert params is not None
                oid = params[0]
                for o in state["outbox"]:
                    if o["id"] == oid:
                        o["status"] = "sent"
                        o["attempts"] += 1
            elif "UPDATE notification_outbox" in sql and "SET status = 'dead'" in sql:
                assert params is not None
                err, oid = params
                for o in state["outbox"]:
                    if o["id"] == oid:
                        o["status"] = "dead"
                        o["attempts"] += 1
                        o["last_error"] = err
            elif "UPDATE notification_outbox" in sql and "SET status = %s" in sql:
                assert params is not None
                new_status, next_attempts, _next_at, err, oid = params
                for o in state["outbox"]:
                    if o["id"] == oid:
                        o["status"] = new_status
                        o["attempts"] = next_attempts
                        o["last_error"] = err
            elif "UPDATE subscriptions" in sql and "is_enabled = FALSE" in sql:
                assert params is not None
                uid = params[0]
                for sub in state["subscriptions"]:
                    if sub["user_id"] == uid and sub["channel"] == "telegram":
                        sub["is_enabled"] = False

        def fetchone(self) -> tuple[Any, ...] | None:
            return self._one

        def fetchall(self) -> list[tuple[Any, ...]]:
            return self._all

    class FakeConn:
        def __enter__(self) -> FakeConn:
            return self

        def __exit__(self, *args: object) -> None:
            return None

        def transaction(self) -> FakeTx:
            return FakeTx()

        def cursor(self) -> FakeCursor:
            return FakeCursor()

    monkeypatch.setattr("examtithi.notify.connect_with_retry", lambda *a, **kw: FakeConn())
    return state


def test_enqueue_and_deliver_exactly_once_even_when_run_twice(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    state = _install_fake_outbox_db(monkeypatch)
    sent_messages: list[dict[str, Any]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        sent_messages.append(json.loads(request.content.decode("utf-8")))
        return httpx.Response(200, json={"ok": True, "result": {"message_id": len(sent_messages)}})

    transport = httpx.MockTransport(handler)

    enq1 = enqueue_notifications_for_published_events()
    assert enq1 == {"events_matched": 1, "channel_enqueued": 1, "dm_enqueued": 1}

    del1 = deliver_pending_notifications(
        bot_token="123456:valid-test-token",
        public_channel="@examtithi_updates",
        transport=transport,
        sleep_fn=lambda _: None,
    )
    assert del1["due"] == 2
    assert del1["sent"] == 2
    assert len(sent_messages) == 2

    # Second run must enqueue 0 and send 0 (exact once delivery).
    enq2 = enqueue_notifications_for_published_events()
    assert enq2 == {"events_matched": 1, "channel_enqueued": 0, "dm_enqueued": 0}

    del2 = deliver_pending_notifications(
        bot_token="123456:valid-test-token",
        public_channel="@examtithi_updates",
        transport=transport,
        sleep_fn=lambda _: None,
    )
    assert del2["due"] == 0
    assert del2["sent"] == 0
    assert len(sent_messages) == 2
    assert all(o["status"] == "sent" for o in state["outbox"])


def test_deliver_403_blocked_user_marks_dead_and_disables_subscription(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    state = _install_fake_outbox_db(monkeypatch)
    enqueue_notifications_for_published_events(include_channel=False)

    def blocked_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            403,
            json={"ok": False, "error_code": 403, "description": "Forbidden: bot was blocked"},
        )

    res = deliver_pending_notifications(
        bot_token="123456:valid-test-token",
        transport=httpx.MockTransport(blocked_handler),
        sleep_fn=lambda _: None,
    )
    assert res["dead"] == 1
    assert res["blocked_users_disabled"] == 1
    assert state["outbox"][0]["status"] == "dead"
    assert state["subscriptions"][0]["is_enabled"] is False


def test_deliver_429_retries_with_backoff_and_marks_dead_on_max_attempts(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    state = _install_fake_outbox_db(monkeypatch)
    enqueue_notifications_for_published_events(include_channel=False)

    def rate_limit_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            429,
            json={"ok": False, "error_code": 429, "parameters": {"retry_after": 12}},
        )

    transport = httpx.MockTransport(rate_limit_handler)

    res1 = deliver_pending_notifications(
        bot_token="123456:valid-test-token",
        max_attempts=2,
        transport=transport,
        sleep_fn=lambda _: None,
    )
    assert res1["failed"] == 1
    assert state["outbox"][0]["status"] == "failed"
    assert state["outbox"][0]["attempts"] == 1

    res2 = deliver_pending_notifications(
        bot_token="123456:valid-test-token",
        max_attempts=2,
        transport=transport,
        sleep_fn=lambda _: None,
    )
    assert res2["dead"] == 1
    assert state["outbox"][0]["status"] == "dead"
    assert state["outbox"][0]["attempts"] == 2
