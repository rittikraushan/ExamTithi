"""Unit tests for examtithi.db."""

from __future__ import annotations

import psycopg
import pytest

from examtithi.db import (
    EXPECTED_TABLES,
    DatabaseConfigError,
    DatabaseConnectionError,
    check_connection,
    connect_with_retry,
    get_database_url,
    normalize_connection_params,
    redact_database_url,
)


def test_redact_database_url_masks_password() -> None:
    raw = "postgresql://postgres.proj:SuperSecret123@aws-0-ap-south-1.pooler.supabase.com:5432/postgres"
    redacted = redact_database_url(raw)
    assert "SuperSecret123" not in redacted
    assert "postgres.proj:***@" in redacted
    assert "aws-0-ap-south-1.pooler.supabase.com:5432/postgres" in redacted


def test_redact_database_url_without_password_and_ipv6() -> None:
    no_pw = "postgresql://postgres@localhost:5432/postgres"
    assert redact_database_url(no_pw) == no_pw
    ipv6 = "postgresql://user:pw123@[::1]:5432/postgres"
    assert redact_database_url(ipv6) == "postgresql://user:***@[::1]:5432/postgres"


def test_get_database_url_missing_raises_config_error(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setattr("examtithi.db.load_env", lambda env_path=None: None)
    with pytest.raises(DatabaseConfigError, match="DATABASE_URL is not set"):
        get_database_url()


def test_get_database_url_rejects_non_postgres_scheme() -> None:
    with pytest.raises(DatabaseConfigError, match="postgres:// or postgresql://"):
        get_database_url("mysql://user:pw@example.com:3306/app")


def test_normalize_connection_params_ssl_and_supavisor_modes() -> None:
    url, kwargs = normalize_connection_params(
        "postgresql://postgres.ref:pw@aws-0-ap-south-1.pooler.supabase.com:5432/postgres",
        for_migrations=True,
    )
    assert "sslmode=require" in url
    assert "prepare_threshold" not in kwargs

    local_url, local_kwargs = normalize_connection_params(
        "postgresql://postgres:pw@localhost:5432/postgres",
        for_migrations=True,
    )
    assert "sslmode=" not in local_url
    assert local_kwargs == {"connect_timeout": 10}

    tx_url, tx_kwargs = normalize_connection_params(
        "postgresql://postgres.ref:pw@aws-0-ap-south-1.pooler.supabase.com:6543/postgres",
        for_migrations=False,
    )
    assert "sslmode=require" in tx_url
    assert tx_kwargs["prepare_threshold"] is None

    with pytest.raises(DatabaseConfigError, match="Session Mode \\(port 5432\\)"):
        normalize_connection_params(
            "postgresql://postgres.ref:pw@aws-0-ap-south-1.pooler.supabase.com:6543/postgres",
            for_migrations=True,
        )


def test_connect_with_retry_recovers_after_transient_failures() -> None:
    attempts = 0
    sleeps: list[float] = []
    sentinel = object()

    def fake_connect(url: str, **kwargs: object) -> object:
        nonlocal attempts
        attempts += 1
        if attempts < 3:
            raise psycopg.OperationalError("connection timed out")
        return sentinel

    conn = connect_with_retry(
        "postgresql://user:pw@example.com:5432/postgres",
        max_attempts=4,
        base_delay=1.0,
        connect_fn=fake_connect,
        sleep_fn=sleeps.append,
    )
    assert conn is sentinel
    assert attempts == 3
    assert sleeps == [1.0, 2.0]


def test_connect_with_retry_stops_on_auth_failure_and_redacts_secret() -> None:
    attempts = 0
    sleeps: list[float] = []

    def fake_connect(url: str, **kwargs: object) -> object:
        nonlocal attempts
        attempts += 1
        raise psycopg.OperationalError("password authentication failed for user")

    with pytest.raises(DatabaseConnectionError) as exc_info:
        connect_with_retry(
            "postgresql://user:TopSecretPass@example.com:5432/postgres",
            max_attempts=5,
            connect_fn=fake_connect,
            sleep_fn=sleeps.append,
        )
    assert attempts == 1
    assert sleeps == []
    assert "TopSecretPass" not in str(exc_info.value)
    assert "user:***@example.com" in str(exc_info.value)


def test_check_connection_reports_tables(monkeypatch: pytest.MonkeyPatch) -> None:
    class FakeCursor:
        def __init__(self) -> None:
            self._last_sql = ""

        def __enter__(self) -> FakeCursor:
            return self

        def __exit__(self, *args: object) -> None:
            return None

        def execute(self, sql: str) -> None:
            self._last_sql = sql

        def fetchone(self) -> tuple[str, str, str]:
            return ("postgres", "postgres.ref", "PostgreSQL 17.0")

        def fetchall(self) -> list[tuple[str]]:
            return [("events",), ("sources",)]

    class FakeConn:
        def __enter__(self) -> FakeConn:
            return self

        def __exit__(self, *args: object) -> None:
            return None

        def cursor(self) -> FakeCursor:
            return FakeCursor()

    monkeypatch.setattr("examtithi.db.connect_with_retry", lambda *a, **kw: FakeConn())
    info = check_connection("postgresql://postgres:pw@example.com:5432/postgres")
    assert info["database"] == "postgres"
    assert info["expected_tables_present"] == ["sources", "events"]
    assert len(info["missing_tables"]) == len(EXPECTED_TABLES) - 2
