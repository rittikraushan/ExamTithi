"""Tests for Step 8 health rules, broken-parser Telegram alerts, --all runner, and workflow."""

from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import httpx
import pytest

from examtithi.fetcher import PoliteFetcher
from examtithi.health import (
    HealthAlert,
    RunRecord,
    evaluate_source_health,
    send_telegram_alert,
)
from examtithi.run import execute_all_sources
from examtithi.sources.base import NoticeItem, Source


def test_evaluate_source_health_rules_and_304_handling() -> None:
    now = datetime(2026, 12, 4, 12, 0, tzinfo=UTC)

    healthy_runs = [
        RunRecord("success", 10, 0, 200, now - timedelta(hours=2)),
        RunRecord("success", 0, 0, 304, now - timedelta(hours=8)),
    ]
    alerts = evaluate_source_health(
        "pec_notices",
        min_expected_items=5,
        recent_runs=healthy_runs,
        now=now,
    )
    assert alerts == []

    # 3 consecutive failures
    fail_runs = [
        RunRecord("failed", 0, 0, 500, now - timedelta(hours=1)),
        RunRecord("failed", 0, 0, 502, now - timedelta(hours=7)),
        RunRecord("failed", 0, 0, 503, now - timedelta(hours=13)),
        RunRecord("success", 10, 0, 200, now - timedelta(hours=19)),
    ]
    fail_alerts = evaluate_source_health(
        "pec_notices", min_expected_items=5, recent_runs=fail_runs, now=now
    )
    assert any(a.rule == "consecutive_failures" and a.severity == "critical" for a in fail_alerts)

    # High parse error rate + stale schedule
    err_runs = [
        RunRecord("success", 3, 2, 200, now - timedelta(hours=40)),
    ]
    err_alerts = evaluate_source_health(
        "pec_notices", min_expected_items=5, recent_runs=err_runs, now=now
    )
    rules = {a.rule for a in err_alerts}
    assert {"high_parse_error_rate", "below_min_expected", "stale_schedule"}.issubset(rules)


def test_deliberately_broken_parser_triggers_telegram_alert() -> None:
    class BrokenSource(Source):
        source_key = "broken_test"
        name = "Broken Test"
        category = "other"
        official_url = "https://pec.ac.in/notices"
        allowed_domain = "pec.ac.in"
        page_type = "html_list"
        min_expected_items = 5

        def parse(self, html: str, base_url: str) -> list[NoticeItem]:
            return []  # Deliberately broken selector returns 0 items

    broken = BrokenSource()
    now = datetime(2026, 12, 4, 12, 0, tzinfo=UTC)
    runs: list[RunRecord] = []
    for idx in range(3):
        parsed = broken.parse("<html><body>notices</body></html>", broken.official_url)
        ok, _ = broken.check_min_items_health(parsed)
        assert ok is False
        runs.insert(0, RunRecord("success", len(parsed), 0, 200, now - timedelta(hours=idx * 6)))

    alerts = evaluate_source_health(
        broken.source_key,
        min_expected_items=broken.min_expected_items,
        recent_runs=runs,
        now=now,
    )
    assert any(a.rule == "zero_items_streak" for a in alerts)

    sent_payloads: list[dict[str, Any]] = []

    def tg_handler(request: httpx.Request) -> httpx.Response:
        sent_payloads.append(json.loads(request.content.decode("utf-8")))
        return httpx.Response(200, json={"ok": True})

    res = send_telegram_alert(
        alerts,
        bot_token="123456:fake-token",
        chat_id="999999",
        transport=httpx.MockTransport(tg_handler),
    )
    assert res["sent"] is True
    assert len(sent_payloads) == 1
    assert "zero_items_streak" in sent_payloads[0]["text"]
    assert "broken_test" in sent_payloads[0]["text"]


def test_send_telegram_alert_skips_when_unconfigured() -> None:
    alert = HealthAlert("pec_notices", "zero_items_streak", "critical", "0 items")
    res = send_telegram_alert([alert], bot_token="", chat_id="")
    assert res["sent"] is False
    assert res["reason"] == "missing_telegram_config"


def test_execute_all_sources_continues_when_one_source_fails(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def fake_run(source_key: str, **kwargs: object) -> dict[str, object]:
        if source_key == "ibps_portal":
            from examtithi.fetcher import FetchHttpError

            raise FetchHttpError("https://www.ibps.in/", 503)
        return {"source_key": source_key, "mode": "dry_run", "items_found": 5}

    from examtithi.sources.registry import list_sources

    expected_sources = [s for s in list_sources() if s.fetch_mode == "gh_actions"]
    expected_total = len(expected_sources)
    assert expected_total >= 11
    monkeypatch.setattr("examtithi.run.execute_source_run", fake_run)
    fetcher = PoliteFetcher(per_domain_delay=0.0)
    summary = execute_all_sources(dry_run=True, fetcher=fetcher)
    assert summary["total_sources"] == expected_total
    assert summary["succeeded"] == expected_total - 1
    assert summary["failed"] == 1
    executed_keys = {r["source_key"] for r in summary["results"]}
    assert "hpsc_notices" not in executed_keys
    assert "rpsc_news" not in executed_keys


def test_scheduled_workflow_contains_utc_cron_and_concurrency() -> None:
    wf_path = (
        Path(__file__).resolve().parents[2]
        / ".github"
        / "workflows"
        / "scrape-and-extract.yml"
    )
    content = wf_path.read_text(encoding="utf-8")
    assert 'cron: "17 */6 * * *"' in content
    assert "concurrency:" in content
    assert "cancel-in-progress: false" in content
    assert "python -m examtithi.run --all" in content
    assert "python -m examtithi.health --notify" in content


def test_check_all_sources_health_filters_self_hosted(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from contextlib import contextmanager

    from examtithi.health import check_all_sources_health

    now = datetime.now(UTC)

    class FakeCursor:
        def __init__(self) -> None:
            self._rows: list[tuple[object, ...]] = []

        def __enter__(self) -> FakeCursor:
            return self

        def __exit__(self, *args: object) -> None:
            return None

        def execute(self, sql: str, params: tuple[object, ...] | None = None) -> None:
            if "FROM sources" in sql:
                self._rows = [
                    (1, "bpsc_notices", 5, "gh_actions"),
                    (2, "hpsc_notices", 10, "gh_actions"),  # stale DB mode, code says self_hosted
                    (3, "rpsc_news", 10, "self_hosted"),
                ]
            elif "FROM scraper_runs" in sql:
                assert params == (1,)
                self._rows = [("success", 10, 0, 200, now - timedelta(hours=1))]

        def fetchall(self) -> list[tuple[object, ...]]:
            return self._rows

    class FakeConn:
        def cursor(self) -> FakeCursor:
            return FakeCursor()

    @contextmanager
    def fake_connect(database_url: str | None = None, *, for_migrations: bool = False):
        yield FakeConn()

    monkeypatch.setattr("examtithi.health.connect_with_retry", fake_connect)
    report, alerts = check_all_sources_health("postgres://unused", now=now)
    assert report["sources_checked"] == 1
    assert report["healthy"] is True
    assert alerts == []
