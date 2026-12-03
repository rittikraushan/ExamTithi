"""Numbered SQL migration discovery and transactional runner for ExamTithi."""

from __future__ import annotations

import hashlib
import os
import re
from contextlib import suppress
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import psycopg

from examtithi.db import DatabaseError, connect_with_retry

ADVISORY_LOCK_ID = 7283910421
_MIGRATION_FILENAME_RE = re.compile(r"^(\d{4})_([a-z0-9_]+)\.sql$")
_LEADING_BEGIN_RE = re.compile(r"^\s*(?:--[^\n]*\n|\s)*BEGIN\s*;\s*", re.IGNORECASE)
_TRAILING_COMMIT_RE = re.compile(r"\s*COMMIT\s*;\s*(?:--[^\n]*\n|\s)*$", re.IGNORECASE)


class MigrationError(DatabaseError):
    """Raised when migration discovery, checksum verification, or execution fails."""


@dataclass(frozen=True)
class MigrationFile:
    """Metadata and SQL payload for a single numbered up migration."""

    version: str
    number: int
    path: Path
    checksum_sha256: str
    sql: str


def default_migrations_dir() -> Path:
    """Locate the SQL migrations directory across editable and installed layouts."""
    override = os.environ.get("EXAMTITHI_MIGRATIONS_DIR", "").strip()
    if override:
        return Path(override)

    package_relative = Path(__file__).resolve().parents[2] / "migrations"
    if package_relative.is_dir():
        return package_relative

    cwd_relative = Path.cwd() / "pipeline" / "migrations"
    if cwd_relative.is_dir():
        return cwd_relative

    return package_relative


def compute_checksum(sql: str) -> str:
    """Compute a line-ending-normalized SHA-256 checksum for a migration script."""
    normalized = sql.replace("\r\n", "\n").replace("\r", "\n")
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()


def strip_outer_transaction(sql: str) -> str:
    """Remove top-level BEGIN; ... COMMIT; wrappers so migration + tracking share one tx."""
    body = _LEADING_BEGIN_RE.sub("", sql, count=1)
    body = _TRAILING_COMMIT_RE.sub("", body, count=1)
    return body.strip()


def discover_migrations(migrations_dir: Path | None = None) -> list[MigrationFile]:
    """Discover and validate ordered NNNN_name.sql migration scripts."""
    target_dir = migrations_dir or default_migrations_dir()
    if not target_dir.is_dir():
        raise MigrationError(f"Migrations directory does not exist: {target_dir}")

    discovered: list[MigrationFile] = []
    seen_numbers: dict[int, str] = {}

    for path in sorted(target_dir.iterdir()):
        if not path.is_file() or path.suffix != ".sql" or path.name.endswith(".down.sql"):
            continue
        match = _MIGRATION_FILENAME_RE.fullmatch(path.name)
        if not match:
            raise MigrationError(
                f"Invalid migration filename {path.name!r}; expected NNNN_lowercase_name.sql."
            )
        number = int(match.group(1))
        version = path.stem
        if number in seen_numbers:
            raise MigrationError(
                f"Duplicate migration number {number:04d}: "
                f"{seen_numbers[number]} and {version}."
            )
        seen_numbers[number] = version
        sql = path.read_text(encoding="utf-8")
        if not sql.strip():
            raise MigrationError(f"Migration file is empty: {path.name}")
        discovered.append(
            MigrationFile(
                version=version,
                number=number,
                path=path,
                checksum_sha256=compute_checksum(sql),
                sql=sql,
            )
        )

    if not discovered:
        raise MigrationError(f"No migration files found in {target_dir}")

    return sorted(discovered, key=lambda item: (item.number, item.version))


def _load_applied_versions(conn: Any) -> dict[str, str]:
    with conn.cursor() as cur:
        cur.execute("SELECT to_regclass('public.schema_migrations')")
        row = cur.fetchone()
        if not row or row[0] is None:
            return {}
        cur.execute("SELECT version, checksum_sha256 FROM schema_migrations ORDER BY version")
        return {version: checksum for version, checksum in cur.fetchall()}


def _verify_checksum_match(migration: MigrationFile, recorded_checksum: str) -> None:
    if recorded_checksum != migration.checksum_sha256:
        raise MigrationError(
            f"Checksum mismatch for already-applied migration {migration.version!r}: "
            f"database has {recorded_checksum[:12]}..., local file has "
            f"{migration.checksum_sha256[:12]}.... Do not edit applied migrations; "
            "create a new numbered migration instead."
        )


def apply_migrations(
    database_url: str | None = None,
    *,
    migrations_dir: Path | None = None,
    dry_run: bool = False,
    offline: bool = False,
) -> list[dict[str, str]]:
    """Apply pending migrations inside atomic transactions under an advisory lock."""
    if offline and not dry_run:
        raise MigrationError("--offline can only be used together with --dry-run.")

    migrations = discover_migrations(migrations_dir)

    if dry_run and offline:
        return [
            {
                "version": migration.version,
                "status": "PENDING_OFFLINE",
                "checksum": migration.checksum_sha256,
            }
            for migration in migrations
        ]

    results: list[dict[str, str]] = []
    # Run migrations with autocommit=True so advisory locks remain session-scoped
    # and each `with conn.transaction():` commits or rolls back independently.
    with connect_with_retry(database_url, for_migrations=True, autocommit=True) as conn:
        if dry_run:
            applied = _load_applied_versions(conn)
            for migration in migrations:
                if migration.version in applied:
                    _verify_checksum_match(migration, applied[migration.version])
                    status = "APPLIED"
                else:
                    status = "PENDING"
                results.append(
                    {
                        "version": migration.version,
                        "status": status,
                        "checksum": migration.checksum_sha256,
                    }
                )
            return results

        conn.execute("SELECT pg_advisory_lock(%s)", (ADVISORY_LOCK_ID,))
        try:
            with conn.transaction():
                conn.execute(
                    """
                    CREATE TABLE IF NOT EXISTS schema_migrations (
                        version TEXT PRIMARY KEY,
                        checksum_sha256 TEXT NOT NULL,
                        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                    );
                    ALTER TABLE schema_migrations ENABLE ROW LEVEL SECURITY;
                    """
                )

            applied = _load_applied_versions(conn)
            for migration in migrations:
                if migration.version in applied:
                    _verify_checksum_match(migration, applied[migration.version])
                    results.append(
                        {
                            "version": migration.version,
                            "status": "ALREADY_APPLIED",
                            "checksum": migration.checksum_sha256,
                        }
                    )
                    continue

                body_sql = strip_outer_transaction(migration.sql)
                with conn.transaction():
                    conn.execute(body_sql)
                    conn.execute(
                        "INSERT INTO schema_migrations (version, checksum_sha256) VALUES (%s, %s)",
                        (migration.version, migration.checksum_sha256),
                    )
                results.append(
                    {
                        "version": migration.version,
                        "status": "APPLIED",
                        "checksum": migration.checksum_sha256,
                    }
                )
        finally:
            if not getattr(conn, "closed", False):
                with suppress(psycopg.Error):
                    conn.execute("SELECT pg_advisory_unlock(%s)", (ADVISORY_LOCK_ID,))

    return results
