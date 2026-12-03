"""PostgreSQL connection helpers with Supabase Supavisor and retry support."""

from __future__ import annotations

import os
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

import psycopg
from dotenv import find_dotenv, load_dotenv

EXPECTED_TABLES: tuple[str, ...] = (
    "schema_migrations",
    "sources",
    "exams",
    "raw_documents",
    "events",
    "users",
    "review_queue",
    "scraper_runs",
    "subscriptions",
    "notification_outbox",
    "audit_log",
)

_LOCAL_HOSTS = frozenset({"localhost", "127.0.0.1", "::1"})
_VALID_SCHEMES = frozenset({"postgres", "postgresql"})


class DatabaseError(RuntimeError):
    """Base error for ExamTithi database configuration and connection failures."""


class DatabaseConfigError(DatabaseError):
    """Raised when DATABASE_URL is missing, malformed, or uses the wrong pooler mode."""


class DatabaseConnectionError(DatabaseError):
    """Raised when PostgreSQL remains unreachable after retries."""


def load_env(env_path: Path | None = None) -> Path | None:
    """Load environment variables from a local .env file without overriding existing values."""
    if env_path is not None:
        if env_path.is_file():
            load_dotenv(env_path, override=False)
            return env_path
        return None

    discovered = find_dotenv(usecwd=True)
    if discovered:
        load_dotenv(discovered, override=False)
        return Path(discovered)
    return None


def redact_database_url(url: str) -> str:
    """Return a copy of a PostgreSQL connection URI with any password masked."""
    try:
        parsed = urlsplit(url)
    except ValueError:
        return "<invalid-database-url>"
    if parsed.password is None:
        return url

    host = parsed.hostname or ""
    if ":" in host and not host.startswith("["):
        host = f"[{host}]"
    try:
        port_part = f":{parsed.port}" if parsed.port is not None else ""
    except ValueError:
        port_part = ""
    user_part = f"{parsed.username}:***" if parsed.username is not None else "***"
    netloc = f"{user_part}@{host}{port_part}"
    return urlunsplit((parsed.scheme, netloc, parsed.path, parsed.query, parsed.fragment))


def is_local_host(hostname: str | None) -> bool:
    """Return True when the database host points to loopback."""
    return (hostname or "").lower() in _LOCAL_HOSTS


def get_database_url(database_url: str | None = None) -> str:
    """Resolve and validate DATABASE_URL from argument or environment."""
    if database_url is None:
        load_env()
        raw = os.environ.get("DATABASE_URL", "").strip()
    else:
        raw = database_url.strip()

    if not raw:
        raise DatabaseConfigError(
            "DATABASE_URL is not set. Copy .env.example to .env and configure your "
            "Supabase Supavisor Session Mode (port 5432) connection string."
        )

    try:
        parsed = urlsplit(raw)
    except ValueError as exc:
        raise DatabaseConfigError("DATABASE_URL is not a valid URI.") from exc

    if parsed.scheme.lower() not in _VALID_SCHEMES or not parsed.hostname:
        raise DatabaseConfigError(
            "DATABASE_URL must be a postgres:// or postgresql:// URI with a valid host."
        )
    return raw


def normalize_connection_params(
    url: str,
    *,
    for_migrations: bool = False,
    autocommit: bool = False,
) -> tuple[str, dict[str, Any]]:
    """Apply Supabase Supavisor safeguards, TLS defaults, and psycopg kwargs."""
    try:
        parsed = urlsplit(url)
        port = parsed.port
    except ValueError as exc:
        raise DatabaseConfigError(
            f"Malformed port in DATABASE_URL ({redact_database_url(url)})."
        ) from exc

    if for_migrations and port == 6543:
        raise DatabaseConfigError(
            "Migrations require Supabase Supavisor Session Mode (port 5432), not "
            "Transaction Mode (port 6543). Update DATABASE_URL to port 5432 for `db migrate`."
        )

    query_pairs = parse_qsl(parsed.query, keep_blank_values=True)
    has_sslmode = any(key.lower() == "sslmode" for key, _ in query_pairs)
    if not is_local_host(parsed.hostname) and not has_sslmode:
        query_pairs.append(("sslmode", "require"))

    normalized_url = urlunsplit(
        (parsed.scheme, parsed.netloc, parsed.path, urlencode(query_pairs), parsed.fragment)
    )
    kwargs: dict[str, Any] = {"connect_timeout": 10}
    if autocommit:
        kwargs["autocommit"] = True
    if not for_migrations and port == 6543:
        kwargs["prepare_threshold"] = None
    return normalized_url, kwargs


def _is_auth_failure(exc: Exception) -> bool:
    message = str(exc).lower()
    return "password authentication failed" in message or "no password supplied" in message


def connect_with_retry(
    database_url: str | None = None,
    *,
    for_migrations: bool = False,
    autocommit: bool = False,
    max_attempts: int = 5,
    base_delay: float = 1.0,
    max_delay: float = 16.0,
    connect_fn: Callable[..., Any] = psycopg.connect,
    sleep_fn: Callable[[float], None] = time.sleep,
) -> Any:
    """Connect to PostgreSQL with exponential backoff for cold starts or paused DBs."""
    if max_attempts < 1:
        raise ValueError("max_attempts must be at least 1")

    resolved_url = get_database_url(database_url)
    normalized_url, kwargs = normalize_connection_params(
        resolved_url,
        for_migrations=for_migrations,
        autocommit=autocommit,
    )
    safe_url = redact_database_url(normalized_url)

    last_error: Exception | None = None
    for attempt in range(1, max_attempts + 1):
        try:
            return connect_fn(normalized_url, **kwargs)
        except (psycopg.OperationalError, TimeoutError, OSError) as exc:
            last_error = exc
            if _is_auth_failure(exc) or attempt == max_attempts:
                break
            delay = min(base_delay * (2 ** (attempt - 1)), max_delay)
            if delay > 0:
                sleep_fn(delay)

    raise DatabaseConnectionError(
        f"Could not connect to PostgreSQL ({safe_url}) after {attempt} attempt(s): {last_error}. "
        "If using the Supabase free plan, verify in the Supabase Dashboard that your project "
        "has not auto-paused after 7 days of inactivity."
    ) from last_error


def check_connection(database_url: str | None = None) -> dict[str, Any]:
    """Run a lightweight connectivity check and inspect public ExamTithi tables."""
    with connect_with_retry(database_url, for_migrations=False) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT current_database(), current_user, version()")
            row = cur.fetchone()
            cur.execute(
                "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename"
            )
            public_tables = [record[0] for record in cur.fetchall()]

    present_expected = [name for name in EXPECTED_TABLES if name in public_tables]
    missing_expected = [name for name in EXPECTED_TABLES if name not in public_tables]
    return {
        "database": row[0] if row else None,
        "user": row[1] if row else None,
        "server_version": row[2] if row else None,
        "public_tables": public_tables,
        "expected_tables_present": present_expected,
        "missing_tables": missing_expected,
    }
