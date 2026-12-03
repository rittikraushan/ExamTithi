"""Unit tests for examtithi.migrate and DB CLI commands."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import psycopg
import pytest

from examtithi.cli import main
from examtithi.db import EXPECTED_TABLES
from examtithi.migrate import (
    ADVISORY_LOCK_ID,
    MigrationError,
    apply_migrations,
    compute_checksum,
    default_migrations_dir,
    discover_migrations,
    strip_outer_transaction,
)


def test_migration_0001_sql_contains_all_tables_constraints_and_rls() -> None:
    migrations_dir = default_migrations_dir()
    up_sql = (migrations_dir / "0001_initial_schema.sql").read_text(encoding="utf-8")
    down_sql = (migrations_dir / "0001_initial_schema.down.sql").read_text(encoding="utf-8")

    for table in EXPECTED_TABLES:
        assert f"CREATE TABLE IF NOT EXISTS {table}" in up_sql
        assert f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;" in up_sql
        assert f"DROP TABLE IF EXISTS {table};" in down_sql

    for constraint_or_index in (
        "raw_documents_url_hash_uniq",
        "events_doc_stage_type_uniq",
        "uq_review_queue_open_doc",
        "uq_subscriptions_user_filter",
        "uq_outbox_event_user_channel_kind",
        "idempotency_key TEXT NOT NULL UNIQUE",
    ):
        assert constraint_or_index in up_sql


def test_discover_migrations_orders_and_skips_down_files(tmp_path: Path) -> None:
    (tmp_path / "0002_second.sql").write_text("SELECT 2;", encoding="utf-8")
    (tmp_path / "0001_first.sql").write_text("SELECT 1;", encoding="utf-8")
    (tmp_path / "0001_first.down.sql").write_text("DROP TABLE x;", encoding="utf-8")

    found = discover_migrations(tmp_path)
    assert [m.version for m in found] == ["0001_first", "0002_second"]
    assert [m.number for m in found] == [1, 2]


def test_discover_migrations_rejects_duplicate_numbers_and_bad_names(tmp_path: Path) -> None:
    (tmp_path / "0001_a.sql").write_text("SELECT 1;", encoding="utf-8")
    (tmp_path / "0001_b.sql").write_text("SELECT 2;", encoding="utf-8")
    with pytest.raises(MigrationError, match="Duplicate migration number 0001"):
        discover_migrations(tmp_path)

    bad_dir = tmp_path / "bad"
    bad_dir.mkdir()
    (bad_dir / "init.sql").write_text("SELECT 1;", encoding="utf-8")
    with pytest.raises(MigrationError, match="Invalid migration filename"):
        discover_migrations(bad_dir)


def test_compute_checksum_normalizes_line_endings() -> None:
    assert compute_checksum("SELECT 1;\r\nSELECT 2;\r\n") == compute_checksum(
        "SELECT 1;\nSELECT 2;\n"
    )


def test_strip_outer_transaction_preserves_body() -> None:
    raw = "-- comment\n\nBEGIN;\nCREATE TABLE foo (id INT);\nCOMMIT;\n"
    assert strip_outer_transaction(raw) == "CREATE TABLE foo (id INT);"


def test_apply_migrations_offline_dry_run() -> None:
    results = apply_migrations(dry_run=True, offline=True)
    assert len(results) >= 1
    assert results[0]["version"] == "0001_initial_schema"
    assert results[0]["status"] == "PENDING_OFFLINE"


def test_apply_migrations_idempotent_and_checksum_checked(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    mig_file = tmp_path / "0001_create_demo.sql"
    mig_file.write_text("BEGIN;\nCREATE TABLE demo (id INT);\nCOMMIT;\n", encoding="utf-8")

    state: dict[str, Any] = {
        "schema_table_exists": False,
        "applied": {},
        "executed": [],
        "locks": [],
    }

    class FakeTransaction:
        def __enter__(self) -> FakeTransaction:
            return self

        def __exit__(self, *args: object) -> None:
            return None

    class FakeCursor:
        def __init__(self) -> None:
            self._result_one: tuple[Any, ...] | None = None
            self._result_all: list[tuple[str, str]] = []

        def __enter__(self) -> FakeCursor:
            return self

        def __exit__(self, *args: object) -> None:
            return None

        def execute(self, sql: str, params: tuple[Any, ...] | None = None) -> None:
            if "to_regclass('public.schema_migrations')" in sql:
                exists = state["schema_table_exists"]
                self._result_one = ("schema_migrations",) if exists else (None,)
            elif "FROM schema_migrations" in sql:
                self._result_all = sorted(state["applied"].items())

        def fetchone(self) -> tuple[Any, ...] | None:
            return self._result_one

        def fetchall(self) -> list[tuple[str, str]]:
            return self._result_all

    class FakeConn:
        def __enter__(self) -> FakeConn:
            return self

        def __exit__(self, *args: object) -> None:
            return None

        def transaction(self) -> FakeTransaction:
            return FakeTransaction()

        def cursor(self) -> FakeCursor:
            return FakeCursor()

        def execute(self, sql: str, params: tuple[Any, ...] | None = None) -> None:
            state["executed"].append((sql, params))
            if "pg_advisory_lock" in sql and params:
                state["locks"].append(("lock", params[0]))
            elif "pg_advisory_unlock" in sql and params:
                state["locks"].append(("unlock", params[0]))
            elif "CREATE TABLE IF NOT EXISTS schema_migrations" in sql:
                state["schema_table_exists"] = True
            elif "INSERT INTO schema_migrations" in sql and params:
                state["applied"][params[0]] = params[1]

    seen_kwargs: list[dict[str, Any]] = []

    def fake_connect(*args: object, **kwargs: Any) -> FakeConn:
        seen_kwargs.append(kwargs)
        return FakeConn()

    monkeypatch.setattr("examtithi.migrate.connect_with_retry", fake_connect)

    first_run = apply_migrations(
        "postgresql://postgres:pw@example.com:5432/postgres",
        migrations_dir=tmp_path,
    )
    assert seen_kwargs[-1].get("autocommit") is True
    assert seen_kwargs[-1].get("for_migrations") is True
    assert [item["status"] for item in first_run] == ["APPLIED"]
    assert state["locks"] == [("lock", ADVISORY_LOCK_ID), ("unlock", ADVISORY_LOCK_ID)]
    assert any("CREATE TABLE demo (id INT);" in sql for sql, _ in state["executed"])

    state["executed"].clear()
    second_run = apply_migrations(
        "postgresql://postgres:pw@example.com:5432/postgres",
        migrations_dir=tmp_path,
    )
    assert [item["status"] for item in second_run] == ["ALREADY_APPLIED"]
    assert not any("CREATE TABLE demo" in sql for sql, _ in state["executed"])

    mig_file.write_text("BEGIN;\nCREATE TABLE demo (id BIGINT);\nCOMMIT;\n", encoding="utf-8")
    with pytest.raises(MigrationError, match="Checksum mismatch"):
        apply_migrations(
            "postgresql://postgres:pw@example.com:5432/postgres",
            migrations_dir=tmp_path,
        )


def test_apply_migrations_does_not_mask_error_if_unlock_fails(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    (tmp_path / "0001_broken.sql").write_text("BROKEN SQL;", encoding="utf-8")

    class FakeTransaction:
        def __enter__(self) -> FakeTransaction:
            return self

        def __exit__(self, *args: object) -> None:
            return None

    class FakeCursor:
        def __enter__(self) -> FakeCursor:
            return self

        def __exit__(self, *args: object) -> None:
            return None

        def execute(self, sql: str, params: tuple[Any, ...] | None = None) -> None:
            return None

        def fetchone(self) -> tuple[Any, ...]:
            return ("schema_migrations",)

        def fetchall(self) -> list[tuple[str, str]]:
            return []

    class BrokenConn:
        closed = False

        def __enter__(self) -> BrokenConn:
            return self

        def __exit__(self, *args: object) -> None:
            return None

        def transaction(self) -> FakeTransaction:
            return FakeTransaction()

        def cursor(self) -> FakeCursor:
            return FakeCursor()

        def execute(self, sql: str, params: tuple[Any, ...] | None = None) -> None:
            if "BROKEN SQL" in sql:
                raise psycopg.ProgrammingError("syntax error at BROKEN")
            if "pg_advisory_unlock" in sql:
                raise psycopg.OperationalError("connection lost during unlock")

    monkeypatch.setattr("examtithi.migrate.connect_with_retry", lambda *a, **kw: BrokenConn())
    with pytest.raises(psycopg.ProgrammingError, match="syntax error at BROKEN"):
        apply_migrations(
            "postgresql://postgres:pw@example.com:5432/postgres",
            migrations_dir=tmp_path,
        )


def test_cli_db_offline_and_rollback_plan(capsys: pytest.CaptureFixture[str]) -> None:
    assert main(["db"]) == 0
    help_out = capsys.readouterr().out
    assert "migrate" in help_out
    assert "check" in help_out

    assert main(["db", "migrate", "--dry-run", "--offline"]) == 0
    out = capsys.readouterr().out
    assert "PENDING_OFFLINE: 0001_initial_schema" in out

    assert main(["db", "rollback-plan"]) == 0
    rb_out = capsys.readouterr().out
    assert "0001_initial_schema.down.sql" in rb_out

    assert main(["db", "migrate", "--offline"]) == 1
    err = capsys.readouterr().err
    assert "--offline can only be used together with --dry-run" in err
