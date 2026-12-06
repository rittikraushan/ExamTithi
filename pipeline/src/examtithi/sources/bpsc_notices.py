"""Parser for Bihar Public Service Commission (BPSC) official notices."""

from __future__ import annotations

from bs4 import BeautifulSoup

from examtithi.sources.base import NoticeItem, Source


class BpscNoticesSource(Source):
    """Scrapes official notices from https://bpsc.bihar.gov.in/."""

    source_key = "bpsc_notices"
    name = "BPSC Notices & Announcements"
    category = "state_psc"
    official_url = "https://bpsc.bihar.gov.in/"
    allowed_domain = "bpsc.bihar.gov.in"
    page_type = "html_list"
    min_expected_items = 5
    max_items = 50

    def parse(self, html: str, base_url: str) -> list[NoticeItem]:
        """Extract notice PDF links from BPSC's homepage notices list."""
        soup = BeautifulSoup(html, "html.parser")
        items: list[NoticeItem] = []
        seen_urls: set[str] = set()

        for anchor in soup.select("a[href]"):
            href = str(anchor.get("href") or "").strip()
            if ".pdf" not in href.lower() or "wp-content/uploads" not in href.lower():
                continue

            title = " ".join(anchor.get_text(" ", strip=True).split())
            if len(title) < 12:
                continue

            resolved = self.resolve_official_url(href, base_url)
            if resolved is None or resolved in seen_urls:
                continue
            seen_urls.add(resolved)

            items.append(
                NoticeItem(
                    source_key=self.source_key,
                    title=title,
                    official_url=resolved,
                    raw_url=base_url,
                    department="BPSC (Bihar)",
                    evidence={"title_snippet": title[:240]},
                )
            )
            if len(items) >= self.max_items:
                break

        return items
