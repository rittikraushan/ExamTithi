"""Tests for Step 12 deadline reminders (7, 3, 1 days) and Web Push delivery."""

from __future__ import annotations

from datetime import date
from types import SimpleNamespace

from pywebpush import WebPushException

from examtithi import notify


class _FakeCursor:
    def __init__(self, script: list[tuple[str, list[tuple]]]) -> None:
        self.script = script
        self.executed: list[tuple[str, tuple | None]] = []
        self._next_rows: list[tuple] = []

    def __enter__(self) -> _FakeCursor:
        return self

    def __exit__(self, *_args: object) -> None:
        return None

    def execute(self, sql: str, params: tuple | None = None) -> None:
        self.executed.append((sql, params))
        for idx, (needle, rows) in enumerate(self.script):
            if needle in sql:
                self._next_rows = rows
                self.script.pop(idx)
                return
        self._next_rows = []

    def fetchall(self) -> list[tuple]:
        return list(self._next_rows)

    def fetchone(self) -> tuple | None:
        return self._next_rows[0] if self._next_rows else None


class _FakeTx:
    def __enter__(self) -> _FakeTx:
        return self

    def __exit__(self, *_args: object) -> None:
        return None


class _FakeConn:
    def __init__(self, cursor: _FakeCursor) -> None:
        self._cursor = cursor

    def __enter__(self) -> _FakeConn:
        return self

    def __exit__(self, *_args: object) -> None:
        return None

    def transaction(self) -> _FakeTx:
        return _FakeTx()

    def cursor(self) -> _FakeCursor:
        return self._cursor


def test_format_reminder_messages_and_web_push_payload() -> None:
    item = notify.OutboxItem(
        outbox_id=10,
        event_id=42,
        user_id="user-1",
        channel="web_push",
        reminder_kind="deadline_3d",
        attempts=0,
        chat_id=None,
        title="CUET UG 2026 Application",
        stage="application_window",
        official_url="https://cuet.nta.nic.in/notice",
        application_end_date="2026-04-15",
        exam_date="2026-05-20",
        source_name="NTA CUET",
        web_push_subscription={
            "endpoint": "https://push.example/1",
            "keys": {"p256dh": "a", "auth": "b"},
        },
    )

    msg = notify.format_event_message(item)
    assert msg.startswith("[3 Days Left] [NTA CUET] CUET UG 2026 Application")
    assert "Last Date: 2026-04-15" in msg

    payload = notify.format_web_push_payload(item, site_url="https://examtithi.vercel.app/")
    assert payload["title"] == "[3 Days Left] CUET UG 2026 Application"
    assert "NTA CUET" in payload["body"]
    assert payload["url"] == "https://examtithi.vercel.app/notices/42"
    assert payload["tag"] == "examtithi-42-deadline_3d"


def test_enqueue_deadline_reminders_matches_7_3_1_days(monkeypatch) -> None:
    script = [
        ("FROM events e", [(101, 5, "nta", 7), (102, 6, "banking", 1)]),
        # Event 101 (7d)
        ("INSERT INTO notification_outbox", [(1,)]),
        ("WHERE sub.channel = 'telegram'", [("u-1",)]),
        ("INSERT INTO notification_outbox", [(2,)]),
        ("WHERE sub.channel = 'web_push'", [("u-2",)]),
        ("INSERT INTO notification_outbox", [(3,)]),
        # Event 102 (1d)
        ("INSERT INTO notification_outbox", [(4,)]),
        ("WHERE sub.channel = 'telegram'", []),
        ("WHERE sub.channel = 'web_push'", [("u-2",)]),
        ("INSERT INTO notification_outbox", [(5,)]),
    ]
    cursor = _FakeCursor(script)
    conn = _FakeConn(cursor)
    monkeypatch.setattr(notify, "connect_with_retry", lambda *_a, **_kw: conn)

    res = notify.enqueue_deadline_reminders(reference_date=date(2026, 4, 8))
    assert res == {
        "events_matched": 2,
        "channel_enqueued": 2,
        "dm_enqueued": 1,
        "web_push_enqueued": 2,
    }
    inserted_keys = [
        params[-1]
        for sql, params in cursor.executed
        if "INSERT INTO notification_outbox" in sql and params is not None
    ]
    assert "tg_ch:101:deadline_7d" in inserted_keys
    assert "tg_dm:101:u-1:deadline_7d" in inserted_keys
    assert "wp:101:u-2:deadline_7d" in inserted_keys
    assert "tg_ch:102:deadline_1d" in inserted_keys
    assert "wp:102:u-2:deadline_1d" in inserted_keys


def test_deliver_web_push_marks_sent_and_cleans_410_gone(monkeypatch) -> None:
    sub_ok = {"endpoint": "https://push.example/ok", "keys": {"p256dh": "k1", "auth": "a1"}}
    sub_gone = {"endpoint": "https://push.example/gone", "keys": {"p256dh": "k2", "auth": "a2"}}
    rows = [
        (
            1, 42, "u-ok", "web_push", "deadline_1d", 0, None,
            "CUET UG", "application_window", "https://cuet.nta.nic.in", "2026-04-15", None,
            "NTA CUET", sub_ok,
        ),
        (
            2, 42, "u-gone", "web_push", "deadline_1d", 0, None,
            "CUET UG", "application_window", "https://cuet.nta.nic.in", "2026-04-15", None,
            "NTA CUET", sub_gone,
        ),
    ]
    cursor = _FakeCursor([("FROM notification_outbox o", rows)])
    conn = _FakeConn(cursor)
    monkeypatch.setattr(notify, "connect_with_retry", lambda *_a, **_kw: conn)

    def fake_webpush(**kwargs):
        if kwargs["subscription_info"]["endpoint"].endswith("/gone"):
            raise WebPushException("Gone", response=SimpleNamespace(status_code=410))

    summary = notify.deliver_pending_notifications(
        vapid_private_key="dummy-vapid-private",
        vapid_claims_sub="mailto:test@example.com",
        webpush_fn=fake_webpush,
    )
    assert summary["due"] == 2
    assert summary["sent"] == 1
    assert summary["dead"] == 1
    assert summary["blocked_users_disabled"] == 1
    sql_joined = "\n".join(sql for sql, _ in cursor.executed)
    assert "SET web_push_subscription = NULL" in sql_joined
    assert "SET is_enabled = FALSE" in sql_joined
