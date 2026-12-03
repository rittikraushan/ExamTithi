"""Base abstractions and URL validation helpers for ExamTithi sources."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from urllib.parse import urljoin, urlsplit

from examtithi.fetcher import FetchResult, PoliteFetcher

_BLOCKED_SCHEMES = ("javascript:", "mailto:", "tel:", "data:", "#")


def is_allowed_domain(url: str, allowed_domain: str) -> bool:
    """Return True when url is http(s) on allowed_domain or one of its subdomains."""
    parsed = urlsplit(url)
    if parsed.scheme.lower() not in {"http", "https"} or not parsed.hostname:
        return False
    host = parsed.hostname.lower().rstrip(".")
    allowed = allowed_domain.lower().lstrip(".")
    return host == allowed or host.endswith(f".{allowed}")


@dataclass(frozen=True)
class NoticeItem:
    """Short extracted metadata for one official exam notice (no full-page mirroring)."""

    source_key: str
    title: str
    official_url: str
    raw_url: str
    department: str | None = None
    attachment_size: str | None = None
    published_hint: str | None = None
    summary: str | None = None
    evidence: dict[str, str] = field(default_factory=dict)


class Source(ABC):
    """Abstract base class implemented by every official exam source parser."""

    source_key: str
    name: str
    category: str
    official_url: str
    allowed_domain: str
    page_type: str
    min_expected_items: int = 1
    fetch_mode: str = "gh_actions"
    allowed_attachment_domains: tuple[str, ...] = ()

    def resolve_official_url(self, href: str, base_url: str) -> str | None:
        """Resolve a relative notice/PDF href and verify it stays within allowed domains."""
        cleaned = (href or "").strip()
        if not cleaned or cleaned.lower().startswith(_BLOCKED_SCHEMES):
            return None
        resolved = urljoin(base_url, cleaned)
        allowed = (self.allowed_domain, *self.allowed_attachment_domains)
        if not any(is_allowed_domain(resolved, domain) for domain in allowed):
            return None
        return resolved

    def check_min_items_health(self, items: list[NoticeItem]) -> tuple[bool, str | None]:
        """Verify parsed item count meets min_expected_items."""
        if len(items) < self.min_expected_items:
            return False, (
                f"{self.source_key}: parsed {len(items)} items, "
                f"expected at least {self.min_expected_items}"
            )
        return True, None

    @abstractmethod
    def parse(self, html: str, base_url: str) -> list[NoticeItem]:
        """Parse fetched HTML/XML into structured NoticeItem records."""

    def fetch_and_parse(
        self,
        fetcher: PoliteFetcher,
        *,
        etag: str | None = None,
        last_modified: str | None = None,
    ) -> tuple[FetchResult, list[NoticeItem]]:
        """Fetch the source URL politely and parse notices unless 304 Not Modified."""
        result = fetcher.fetch(
            self.official_url,
            etag=etag,
            last_modified=last_modified,
        )
        if result.not_modified:
            return result, []
        items = self.parse(result.text, result.final_url)
        return result, items
