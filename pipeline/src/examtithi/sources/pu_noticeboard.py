"""Parser for Panjab University (PU) Examinations Notice Board."""

from __future__ import annotations

from bs4 import BeautifulSoup

from examtithi.sources.base import NoticeItem, Source


class PuNoticeboardSource(Source):
    """Scrapes official notices from https://exams.puchd.ac.in/show-noticeboard.php?nbid=1."""

    source_key = "pu_noticeboard"
    name = "Panjab University Exam Notice Board"
    category = "university"
    official_url = "https://exams.puchd.ac.in/show-noticeboard.php?nbid=1"
    allowed_domain = "puchd.ac.in"
    page_type = "html_list"
    min_expected_items = 10
    max_items = 50

    def parse(self, html: str, base_url: str) -> list[NoticeItem]:
        """Extract noticeboard links from #inhalt .innen."""
        soup = BeautifulSoup(html, "html.parser")
        items: list[NoticeItem] = []
        seen: set[tuple[str, str]] = set()

        for link in soup.select("#inhalt .innen a[href]"):
            href = str(link.get("href") or "").strip()
            if "includes/noticeboard/" not in href and "&id=" not in href:
                continue
            title = " ".join(link.get_text(" ", strip=True).split())
            if not title:
                continue
            resolved_url = self.resolve_official_url(href, base_url)
            if resolved_url is None:
                continue

            dedup_key = (resolved_url, title)
            if dedup_key in seen:
                continue
            seen.add(dedup_key)

            items.append(
                NoticeItem(
                    source_key=self.source_key,
                    title=title,
                    official_url=resolved_url,
                    raw_url=base_url,
                    department="Panjab University Examinations",
                    summary="Panjab University Exam Notice",
                    evidence={"title_snippet": title[:240]},
                )
            )
            if len(items) >= self.max_items:
                break

        return items
