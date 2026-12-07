"""Parser for Haryana Public Service Commission (HPSC) advertisements & announcements."""

from __future__ import annotations

import re

from bs4 import BeautifulSoup

from examtithi.sources.base import NoticeItem, Source

_DATE_IN_TITLE_RE = re.compile(r"\b(\d{2}\.\d{2}\.\d{4})\b")


class HpscNoticesSource(Source):
    """Scrapes advertisements, announcements, and results from hpsc.gov.in."""

    source_key = "hpsc_notices"
    name = "HPSC Advertisements & Announcements"
    category = "state_psc"
    official_url = "https://hpsc.gov.in/en-us/Instructions"
    allowed_domain = "hpsc.gov.in"
    page_type = "html_list"
    fetch_mode = "self_hosted"
    min_expected_items = 10
    max_items = 50

    def parse(self, html: str, base_url: str) -> list[NoticeItem]:
        """Extract recent HPSC PDF notices from table rows."""
        soup = BeautifulSoup(html, "html.parser")
        items: list[NoticeItem] = []
        seen_urls: set[str] = set()

        for anchor in soup.select("td a[href], table a[href]"):
            href = str(anchor.get("href") or "").strip()
            if ".pdf" not in href.lower() or "/portals/" not in href.lower():
                continue

            title = " ".join(anchor.get_text(" ", strip=True).split())
            if len(title) < 10:
                continue

            resolved = self.resolve_official_url(href, base_url)
            if resolved is None or resolved in seen_urls:
                continue
            seen_urls.add(resolved)

            date_match = _DATE_IN_TITLE_RE.search(title)
            published_hint = date_match.group(1) if date_match else None
            evidence: dict[str, str] = {"title_snippet": title[:240]}
            if published_hint:
                evidence["published_date"] = published_hint

            items.append(
                NoticeItem(
                    source_key=self.source_key,
                    title=title,
                    official_url=resolved,
                    raw_url=base_url,
                    department="HPSC (Haryana)",
                    published_hint=published_hint,
                    summary=f"Dated {published_hint}" if published_hint else None,
                    evidence=evidence,
                )
            )
            if len(items) >= self.max_items:
                break

        return items
