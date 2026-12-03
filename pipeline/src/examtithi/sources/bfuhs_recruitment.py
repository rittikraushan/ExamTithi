"""Parser for Baba Farid University of Health Sciences (BFUHS) Recruitment page."""

from __future__ import annotations

from bs4 import BeautifulSoup

from examtithi.sources.base import NoticeItem, Source


class BfuhsRecruitmentSource(Source):
    """Scrapes recruitment notices from https://bfuhs.ggsmch.org/university-recruitment/."""

    source_key = "bfuhs_recruitment"
    name = "BFUHS Faridkot Recruitment"
    category = "university"
    official_url = "https://bfuhs.ggsmch.org/university-recruitment/"
    allowed_domain = "bfuhs.ggsmch.org"
    allowed_attachment_domains = ("bfuhsonline.ac.in",)
    page_type = "html_list"
    min_expected_items = 10
    max_items = 50

    def parse(self, html: str, base_url: str) -> list[NoticeItem]:
        """Extract recent recruitment circulars from the primary .entry-content table."""
        soup = BeautifulSoup(html, "html.parser")
        table = None
        for candidate in soup.select(".entry-content table"):
            headers = [
                " ".join(th.get_text(" ", strip=True).split()).lower()
                for th in candidate.select("th")
            ]
            if "date" in headers and "notice" in headers:
                table = candidate
                break

        if table is None:
            return []

        items: list[NoticeItem] = []
        for row in table.select("tr"):
            cells = row.select("td")
            if len(cells) < 2:
                continue
            date_text = " ".join(cells[0].get_text(" ", strip=True).split()) or None
            notice_cell = cells[1]
            title = " ".join(notice_cell.get_text(" ", strip=True).split())
            if not title:
                continue

            resolved_url: str | None = None
            anchor = notice_cell.select_one("a[href]")
            if anchor is not None:
                resolved_url = self.resolve_official_url(
                    str(anchor.get("href") or ""),
                    base_url,
                )
            if resolved_url is None:
                resolved_url = self.official_url

            evidence: dict[str, str] = {"title_snippet": title[:240]}
            if date_text:
                evidence["published_date"] = date_text

            items.append(
                NoticeItem(
                    source_key=self.source_key,
                    title=title,
                    official_url=resolved_url,
                    raw_url=base_url,
                    department="BFUHS Faridkot",
                    published_hint=date_text,
                    summary=f"Published {date_text}" if date_text else None,
                    evidence=evidence,
                )
            )
            if len(items) >= self.max_items:
                break

        return items
