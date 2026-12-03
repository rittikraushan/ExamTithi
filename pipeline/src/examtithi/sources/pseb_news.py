"""Parser for Punjab School Education Board (PSEB) All News & Updates."""

from __future__ import annotations

from bs4 import BeautifulSoup

from examtithi.sources.base import NoticeItem, Source


class PsebNewsSource(Source):
    """Scrapes official circulars from https://www.pseb.ac.in/allnewsandupdates.

    Note: pseb.ac.in/robots.txt declares `Content-Signal: ai-train=no`, so this
    source uses deterministic no-LLM rules only.
    """

    source_key = "pseb_news"
    name = "PSEB All News & Updates"
    category = "board"
    official_url = "https://www.pseb.ac.in/allnewsandupdates"
    allowed_domain = "pseb.ac.in"
    page_type = "html_list"
    min_expected_items = 10
    max_items = 50

    def parse(self, html: str, base_url: str) -> list[NoticeItem]:
        """Extract recent news/circular rows from the primary Date/Title/Link table."""
        soup = BeautifulSoup(html, "html.parser")
        table = soup.select_one("table")
        if table is None:
            return []

        items: list[NoticeItem] = []
        for row in table.select("tr"):
            cells = row.select("td")
            if len(cells) < 3:
                continue
            date_text = " ".join(cells[0].get_text(" ", strip=True).split()) or None
            title = " ".join(cells[1].get_text(" ", strip=True).split())
            if not title:
                continue

            resolved_url: str | None = None
            for anchor in row.select("a[href]"):
                candidate = self.resolve_official_url(
                    str(anchor.get("href") or ""),
                    base_url,
                )
                if candidate is not None:
                    resolved_url = candidate
                    break
            if resolved_url is None:
                resolved_url = self.official_url

            evidence: dict[str, str] = {"title_snippet": title[:240], "llm_allowed": "false"}
            if date_text:
                evidence["published_date"] = date_text

            items.append(
                NoticeItem(
                    source_key=self.source_key,
                    title=title,
                    official_url=resolved_url,
                    raw_url=base_url,
                    department="PSEB",
                    published_hint=date_text,
                    summary=f"Published {date_text}" if date_text else None,
                    evidence=evidence,
                )
            )
            if len(items) >= self.max_items:
                break

        return items
