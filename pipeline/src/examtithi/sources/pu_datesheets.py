"""Parser for Panjab University (PU) Exam Datesheets page."""

from __future__ import annotations

from bs4 import BeautifulSoup

from examtithi.sources.base import NoticeItem, Source


class PuDatesheetsSource(Source):
    """Scrapes official datesheet PDFs from https://exams.puchd.ac.in/datesheet.php."""

    source_key = "pu_datesheets"
    name = "Panjab University Datesheets"
    category = "university"
    official_url = "https://exams.puchd.ac.in/datesheet.php"
    allowed_domain = "puchd.ac.in"
    page_type = "html_list"
    min_expected_items = 10

    def parse(self, html: str, base_url: str) -> list[NoticeItem]:
        """Extract datesheet PDF links from #inhalt .innen.termine ul > li."""
        soup = BeautifulSoup(html, "html.parser")
        links = soup.select('#inhalt .innen.termine ul > li > a[href^="datesheet/"]')
        items: list[NoticeItem] = []

        for link in links:
            title = " ".join(link.get_text(" ", strip=True).split())
            if not title:
                continue
            resolved_url = self.resolve_official_url(str(link.get("href") or ""), base_url)
            if resolved_url is None:
                continue
            items.append(
                NoticeItem(
                    source_key=self.source_key,
                    title=title,
                    official_url=resolved_url,
                    raw_url=base_url,
                    department="Panjab University Examinations",
                    summary="Panjab University Datesheet",
                    evidence={
                        "title_snippet": title[:240],
                        "href_raw": str(link.get("href") or "")[:200],
                    },
                )
            )

        return items
