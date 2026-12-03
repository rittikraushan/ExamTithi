"""Parser for Punjab Engineering College (PEC) E-Notices page."""

from __future__ import annotations

from bs4 import BeautifulSoup

from examtithi.sources.base import NoticeItem, Source


class PecNoticesSource(Source):
    """Scrapes official notices from https://pec.ac.in/notices."""

    source_key = "pec_notices"
    name = "PEC Chandigarh E-Notices"
    category = "university"
    official_url = "https://pec.ac.in/notices"
    allowed_domain = "pec.ac.in"
    page_type = "html_list"
    min_expected_items = 5

    def parse(self, html: str, base_url: str) -> list[NoticeItem]:
        """Extract notice rows strictly from the Drupal views-table outer rows."""
        soup = BeautifulSoup(html, "html.parser")
        rows = soup.select("div.view-content > table.views-view-table > tbody > tr")
        items: list[NoticeItem] = []

        for row in rows:
            body_cell = row.select_one("td.views-field-body")
            if body_cell is None:
                continue
            title = " ".join(body_cell.get_text(" ", strip=True).split())
            if not title:
                continue

            dept_cell = row.select_one("td.views-field-field-category")
            department = (
                " ".join(dept_cell.get_text(" ", strip=True).split())
                if dept_cell is not None
                else None
            ) or None

            attach_cell = row.select_one("td.views-field-field-file-upload")
            resolved_url: str | None = None
            attachment_size: str | None = None

            if attach_cell is not None:
                link = attach_cell.select_one("a[href]")
                if link is not None:
                    href = str(link.get("href") or "")
                    resolved_url = self.resolve_official_url(href, base_url)
                    size_cells = attach_cell.select("tbody tr td")
                    if len(size_cells) >= 2:
                        size_text = " ".join(size_cells[1].get_text(" ", strip=True).split())
                        attachment_size = size_text or None

            if resolved_url is None:
                body_link = body_cell.select_one("a[href]")
                if body_link is not None:
                    resolved_url = self.resolve_official_url(
                        str(body_link.get("href") or ""),
                        base_url,
                    )

            if resolved_url is None:
                resolved_url = self.official_url

            evidence: dict[str, str] = {"title_snippet": title[:240]}
            if department:
                evidence["department_snippet"] = department[:120]
            if attachment_size:
                evidence["attachment_size"] = attachment_size

            summary_parts = [p for p in (department, attachment_size) if p]
            summary = " | ".join(summary_parts) if summary_parts else None

            items.append(
                NoticeItem(
                    source_key=self.source_key,
                    title=title,
                    official_url=resolved_url,
                    raw_url=base_url,
                    department=department,
                    attachment_size=attachment_size,
                    summary=summary,
                    evidence=evidence,
                )
            )

        return items
