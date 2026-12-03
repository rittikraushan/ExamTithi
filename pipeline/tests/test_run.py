"""Tests for examtithi.run, store persistence, and CLI run subcommand."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import httpx
import pytest

from examtithi.cli import main
from examtithi.fetcher import PoliteFetcher
from examtithi.run import execute_source_run
from examtithi.run import main as run_main

FIXTURE_PATH = Path(__file__).resolve().parent / "fixtures" / "pec_notices.html"


def test_execute_source_run_dry_run_skips_database(monkeypatch: pytest.MonkeyPatch) -> None:
    html = FIXTURE_PATH.read_text(encoding="utf-8")
    fetcher = PoliteFetcher(
        per_domain_delay=0.0,
        transport=httpx.MockTransport(lambda req: httpx.Response(200, text=html)),
    )

    def fail_if_called(*args: object, **kwargs: object) -> None:
        raise AssertionError("Database should not be touched during --dry-run")

    monkeypatch.setattr("examtithi.run.get_source_headers", fail_if_called)
    monkeypatch.setattr("examtithi.run.save_source_run", fail_if_called)

    result = execute_source_run("pec_notices", dry_run=True, fetcher=fetcher)
    assert result["mode"] == "dry_run"
    assert result["source_key"] == "pec_notices"
    assert result["http_status"] == 200
    assert result["items_found"] == 10
    assert len(result["items"]) == 10  # type: ignore[arg-type]
    first_item = result["items"][0]  # type: ignore[index]
    assert first_item["stage"] == "exam_date"
    assert first_item["content_hash"]


def _install_fake_db(monkeypatch: pytest.MonkeyPatch) -> dict[str, Any]:
    state: dict[str, Any] = {
        "sources": {},
        "raw_documents": {},
        "raw_docs_by_url": {},
        "events": {},
        "scraper_runs": [],
    }

    class FakeTransaction:
        def __enter__(self) -> FakeTransaction:
            return self

        def __exit__(self, *args: object) -> None:
            return None

    class FakeCursor:
        def __init__(self) -> None:
            self._one: tuple[Any, ...] | None = None

        def __enter__(self) -> FakeCursor:
            return self

        def __exit__(self, *args: object) -> None:
            return None

        def execute(self, sql: str, params: tuple[Any, ...] | None = None) -> None:
            self._one = None
            assert params is not None
            if "SELECT etag, last_modified FROM sources" in sql:
                src = state["sources"].get(params[0])
                if src:
                    self._one = (src["etag"], src["last_modified"])
            elif "INSERT INTO sources" in sql:
                key = params[0]
                if key not in state["sources"]:
                    state["sources"][key] = {
                        "id": len(state["sources"]) + 1,
                        "etag": params[8],
                        "last_modified": params[9],
                    }
                else:
                    state["sources"][key]["etag"] = params[8] or state["sources"][key]["etag"]
                    state["sources"][key]["last_modified"] = (
                        params[9] or state["sources"][key]["last_modified"]
                    )
                self._one = (state["sources"][key]["id"],)
            elif "SELECT id, content_hash" in sql and "FROM raw_documents" in sql:
                prev = state["raw_docs_by_url"].get((params[0], params[1]))
                if prev is not None:
                    self._one = prev
            elif "INSERT INTO raw_documents" in sql:
                doc_key = (params[1], params[3])
                inserted = doc_key not in state["raw_documents"]
                if inserted:
                    doc_id = len(state["raw_documents"]) + 1
                    state["raw_documents"][doc_key] = doc_id
                    state["raw_docs_by_url"][(params[0], params[1])] = (doc_id, params[3])
                self._one = (state["raw_documents"][doc_key], inserted)
            elif "INSERT INTO events" in sql:
                event_key = params[2]
                if event_key not in state["events"]:
                    state["events"][event_key] = {
                        "id": len(state["events"]) + 1,
                        "event_type": params[3],
                        "stage": params[4],
                        "title": params[5],
                        "official_url": params[7],
                        "evidence": params[9].obj,
                    }
                    self._one = (state["events"][event_key]["id"],)
            elif "INSERT INTO scraper_runs" in sql:
                state["scraper_runs"].append(params)
                self._one = (len(state["scraper_runs"]),)

        def fetchone(self) -> tuple[Any, ...] | None:
            return self._one

    class FakeConn:
        def __enter__(self) -> FakeConn:
            return self

        def __exit__(self, *args: object) -> None:
            return None

        def transaction(self) -> FakeTransaction:
            return FakeTransaction()

        def cursor(self) -> FakeCursor:
            return FakeCursor()

    monkeypatch.setattr("examtithi.store.connect_with_retry", lambda *a, **kw: FakeConn())
    return state


def test_execute_source_run_live_persists_and_deduplicates(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    html = FIXTURE_PATH.read_text(encoding="utf-8")
    state = _install_fake_db(monkeypatch)

    def handler(request: httpx.Request) -> httpx.Response:
        if request.headers.get("If-None-Match") == '"etag-1"':
            return httpx.Response(304, headers={"ETag": '"etag-1"'})
        return httpx.Response(200, text=html, headers={"ETag": '"etag-1"'})

    fetcher = PoliteFetcher(per_domain_delay=0.0, transport=httpx.MockTransport(handler))

    first = execute_source_run("pec_notices", dry_run=False, fetcher=fetcher)
    assert first["items_found"] == 10
    assert first["items_new"] == 10
    assert first["events_created"] == 10
    assert len(state["raw_documents"]) == 10
    assert len(state["events"]) == 10

    # Second run without ETag still creates zero duplicates.
    no_etag_fetcher = PoliteFetcher(
        per_domain_delay=0.0,
        transport=httpx.MockTransport(lambda req: httpx.Response(200, text=html)),
    )
    second = execute_source_run("pec_notices", dry_run=False, fetcher=no_etag_fetcher)
    assert second["items_found"] == 10
    assert second["items_new"] == 0
    assert second["events_created"] == 0
    assert len(state["raw_documents"]) == 10
    assert len(state["events"]) == 10

    # Conditional 304 Not Modified run logs success with zero duplicates.
    third = execute_source_run("pec_notices", dry_run=False, fetcher=fetcher)
    assert third["not_modified"] is True
    assert third["http_status"] == 304
    assert third["items_found"] == 0


def test_changed_fixture_produces_one_update_event(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    html = FIXTURE_PATH.read_text(encoding="utf-8")
    old_title = (
        "Notice regarding the End-Term Examination of those students who have not "
        "submitted Feedback Form (25261)"
    )
    changed_html = html.replace(old_title, f"Date Extended: {old_title}", 1)
    assert changed_html != html

    state = _install_fake_db(monkeypatch)
    first_fetcher = PoliteFetcher(
        per_domain_delay=0.0,
        transport=httpx.MockTransport(lambda req: httpx.Response(200, text=html)),
    )
    first = execute_source_run("pec_notices", dry_run=False, fetcher=first_fetcher)
    assert first["items_new"] == 10
    assert first["items_updated"] == 0
    assert first["events_created"] == 10

    second_fetcher = PoliteFetcher(
        per_domain_delay=0.0,
        transport=httpx.MockTransport(lambda req: httpx.Response(200, text=changed_html)),
    )
    second = execute_source_run("pec_notices", dry_run=False, fetcher=second_fetcher)
    assert second["items_found"] == 10
    assert second["items_new"] == 0
    assert second["items_updated"] == 1
    assert second["events_created"] == 1

    updated_events = [
        ev for ev in state["events"].values() if ev["event_type"] == "updated"
    ]
    assert len(updated_events) == 1
    assert updated_events[0]["stage"] == "correction_extension"
    assert "previous_content_hash" in updated_events[0]["evidence"]

    # Re-running the changed fixture produces zero duplicates and zero updates.
    third = execute_source_run("pec_notices", dry_run=False, fetcher=second_fetcher)
    assert third["items_new"] == 0
    assert third["items_updated"] == 0
    assert third["events_created"] == 0


def test_execute_source_run_records_failed_run(monkeypatch: pytest.MonkeyPatch) -> None:
    recorded: list[tuple[str, int | None]] = []

    monkeypatch.setattr("examtithi.run.get_source_headers", lambda *a, **kw: (None, None))
    monkeypatch.setattr(
        "examtithi.run.record_failed_run",
        lambda db, **kw: recorded.append((kw["error_summary"], kw["http_status"])) or 1,
    )
    fetcher = PoliteFetcher(
        per_domain_delay=0.0,
        max_attempts=1,
        transport=httpx.MockTransport(lambda req: httpx.Response(500, text="err")),
    )

    from examtithi.fetcher import FetchHttpError

    with pytest.raises(FetchHttpError):
        execute_source_run("pec_notices", dry_run=False, fetcher=fetcher)
    assert len(recorded) == 1
    assert recorded[0][1] == 500


def test_cli_run_list_sources_and_unknown_source(capsys: pytest.CaptureFixture[str]) -> None:
    assert main(["run", "--list-sources"]) == 0
    out = capsys.readouterr().out
    assert "pec_notices" in out

    assert run_main(["--source", "unknown_source"]) == 1
    err = capsys.readouterr().err
    assert "Unknown source" in err
