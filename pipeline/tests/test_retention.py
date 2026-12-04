"""Tests for ExamTithi data-retention cleanup helpers."""

from __future__ import annotations

from examtithi import retention


class _FakeCursor:
    def __init__(self, counts: list[int]) -> None:
        self.counts = list(counts)
        self.executed: list[tuple[str, tuple | None]] = []
        self.rowcount = 0
        self._one = (0,)

    def __enter__(self) -> _FakeCursor:
        return self

    def __exit__(self, *_args: object) -> None:
        return None

    def execute(self, sql: str, params: tuple | None = None) -> None:
        self.executed.append((sql, params))
        val = self.counts.pop(0) if self.counts else 0
        self.rowcount = val
        self._one = (val,)

    def fetchone(self) -> tuple[int]:
        return self._one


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


def test_apply_retention_policy_live_and_dry_run(monkeypatch) -> None:
    dry_cur = _FakeCursor([12, 8, 3])
    monkeypatch.setattr(retention, "connect_with_retry", lambda *_a, **_kw: _FakeConn(dry_cur))
    dry = retention.apply_retention_policy(dry_run=True)
    assert dry == {
        "mode": "dry_run",
        "scraper_runs_pruned": 12,
        "outbox_logs_pruned": 8,
        "events_archived": 3,
    }

    live_cur = _FakeCursor([12, 8, 3])
    monkeypatch.setattr(retention, "connect_with_retry", lambda *_a, **_kw: _FakeConn(live_cur))
    live = retention.apply_retention_policy(dry_run=False)
    assert live == {
        "mode": "live",
        "scraper_runs_pruned": 12,
        "outbox_logs_pruned": 8,
        "events_archived": 3,
    }
    sqls = "\n".join(sql for sql, _ in live_cur.executed)
    assert "DELETE FROM scraper_runs" in sqls
    assert "DELETE FROM notification_outbox" in sqls
    assert "SET status = 'archived'" in sqls
