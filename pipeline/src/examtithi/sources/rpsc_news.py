"""Parser for Rajasthan Public Service Commission (RPSC) News & Events."""

from __future__ import annotations

import re

from bs4 import BeautifulSoup

from examtithi.sources.base import NoticeItem, Source

_LEADING_DATE_RE = re.compile(r"^(\d{2}/\d{2}/\d{4})\s+(.+)$")


class RpscNewsSource(Source):
    """Scrapes official news, press notes, and exam notices from rpsc.rajasthan.gov.in."""

    source_key = "rpsc_news"
    name = "RPSC News & Press Notes"
    category = "state_psc"
    official_url = "https://rpsc.rajasthan.gov.in/news"
    allowed_domain = "rpsc.rajasthan.gov.in"
    page_type = "html_list"
    fetch_mode = "self_hosted"
    min_expected_items = 10
    max_items = 25

    def parse(self, html: str, base_url: str) -> list[NoticeItem]:
        """Extract recent RPSC PDF notices from the News & Events page."""
        soup = BeautifulSoup(html, "html.parser")
        items: list[NoticeItem] = []
        seen_urls: set[str] = set()

        for anchor in soup.select("a[href]"):
            href = str(anchor.get("href") or "").strip()
            lower_href = href.lower()
            if ".pdf" not in lower_href or "/static/news/" not in lower_href:
                continue

            raw_text = " ".join(anchor.get_text(" ", strip=True).split())
            if len(raw_text) < 12:
                continue

            resolved = self.resolve_official_url(href, base_url)
            if resolved is None or resolved in seen_urls:
                continue
            seen_urls.add(resolved)

            published_hint: str | None = None
            title = raw_text
            match = _LEADING_DATE_RE.match(raw_text)
            if match:
                published_hint = match.group(1)
                title = match.group(2).strip()

            evidence: dict[str, str] = {"title_snippet": title[:240]}
            if published_hint:
                evidence["published_date"] = published_hint

            items.append(
                NoticeItem(
                    source_key=self.source_key,
                    title=title,
                    official_url=resolved,
                    raw_url=base_url,
                    department="RPSC (Rajasthan)",
                    published_hint=published_hint,
                    summary=f"Published {published_hint}" if published_hint else None,
                    evidence=evidence,
                )
            )
            if len(items) >= self.max_items:
                break

        return items
