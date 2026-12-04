"""Tests guaranteeing backups export ONLY non-personal public tables."""

from __future__ import annotations

from pathlib import Path
from types import SimpleNamespace

from examtithi import backup


class _FakeCursor:
    def __init__(self) -> None:
        self.executed_sql: list[str] = []
        self.description: list[SimpleNamespace] = []
        self._rows: list[tuple] = []

    def __enter__(self) -> _FakeCursor:
        return self

    def __exit__(self, *_args: object) -> None:
        return None

    def execute(self, sql: str) -> None:
        self.executed_sql.append(sql)
        if "FROM sources" in sql:
            self.description = [
                SimpleNamespace(name=c)
                for c in (
                    "id", "source_key", "name", "category", "official_url",
                    "allowed_domain", "page_type", "fetch_mode", "is_active", "last_fetched_at",
                )
            ]
            self._rows = [
                (1, "nta_portal", "NTA", "nta", "https://nta.ac.in", "nta.ac.in",
                 "html_list", "gh_actions", True, None)
            ]
        elif "FROM exams" in sql:
            self.description = [
                SimpleNamespace(name=c)
                for c in (
                    "id", "slug", "title", "body_name", "category",
                    "state_code", "official_portal_url",
                )
            ]
            self._rows = []
        elif "FROM raw_documents" in sql:
            self.description = [
                SimpleNamespace(name=c)
                for c in (
                    "id", "source_id", "canonical_url", "raw_url", "content_hash",
                    "title_raw", "mime_type", "status_code", "first_seen_at", "last_seen_at",
                )
            ]
            self._rows = []
        else:
            self.description = [
                SimpleNamespace(name=c)
                for c in (
                    "id", "raw_document_id", "source_id", "exam_id", "event_key",
                    "event_type", "title", "stage", "application_start_date",
                    "application_end_date", "exam_date", "vacancies_summary",
                    "eligibility_summary", "official_url", "confidence", "status",
                    "published_at", "fetched_at",
                )
            ]
            self._rows = []

    def fetchall(self) -> list[tuple]:
        return list(self._rows)


class _FakeConn:
    def __init__(self, cur: _FakeCursor) -> None:
        self._cur = cur

    def __enter__(self) -> _FakeConn:
        return self

    def __exit__(self, *_args: object) -> None:
        return None

    def cursor(self) -> _FakeCursor:
        return self._cur


def test_export_public_tables_excludes_all_personal_tables(monkeypatch, tmp_path: Path) -> None:
    cur = _FakeCursor()
    monkeypatch.setattr(backup, "connect_with_retry", lambda *_a, **_kw: _FakeConn(cur))

    out_file = tmp_path / "public-snapshot.json"
    snapshot = backup.export_public_tables(output_path=out_file)

    assert out_file.is_file()
    assert set(snapshot["tables"]) == {"sources", "exams", "raw_documents", "events"}
    assert snapshot["counts"]["sources"] == 1

    joined_sql = "\n".join(cur.executed_sql).lower()
    for forbidden in backup.FORBIDDEN_PERSONAL_TABLES:
        assert forbidden not in joined_sql
    for pii_col in ("email", "password_hash", "telegram_chat_id", "web_push_subscription"):
        assert pii_col not in joined_sql
