"""Parser for National Scholarship Portal (NSP) Student Announcements."""

from __future__ import annotations

import re

from bs4 import BeautifulSoup

from examtithi.sources.base import NoticeItem, Source

_JSESSIONID_RE = re.compile(r";jsessionid=[^?#]+", re.IGNORECASE)


class NspAnnouncementsSource(Source):
    """Scrapes student announcements from https://scholarships.gov.in/student-announcements."""

    source_key = "nsp_announcements"
    name = "National Scholarship Portal Announcements"
    category = "scholarship"
    official_url = "https://scholarships.gov.in/student-announcements"
    allowed_domain = "scholarships.gov.in"
    page_type = "html_list"
    min_expected_items = 5

    def parse(self, html: str, base_url: str) -> list[NoticeItem]:
        """Extract student announcement items from main list/paragraphs."""
        soup = BeautifulSoup(html, "html.parser")
        root = soup.select_one("main") or soup.body
        if root is None:
            return []

        items: list[NoticeItem] = []
        seen_titles: set[str] = set()

        for para in root.select("li p, p.mb-4"):
            title = " ".join(para.get_text(" ", strip=True).split())
            if len(title) < 20 or title in seen_titles:
                continue
            seen_titles.add(title)

            resolved_url: str | None = None
            for anchor in para.select("a[href]"):
                href = _JSESSIONID_RE.sub("", str(anchor.get("href") or ""))
                candidate = self.resolve_official_url(href, base_url)
                if candidate is not None:
                    resolved_url = candidate
                    break
            if resolved_url is None:
                resolved_url = self.official_url

            items.append(
                NoticeItem(
                    source_key=self.source_key,
                    title=title,
                    official_url=resolved_url,
                    raw_url=base_url,
                    department="National Scholarship Portal",
                    summary="NSP Student Announcement",
                    evidence={"title_snippet": title[:240]},
                )
            )

        return items
