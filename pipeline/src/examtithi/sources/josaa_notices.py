"""Parser for Joint Seat Allocation Authority (JoSAA) Notices page."""

from __future__ import annotations

from bs4 import BeautifulSoup

from examtithi.sources.base import NoticeItem, Source


class JosaaNoticesSource(Source):
    """Scrapes official counselling notices from https://josaa.nic.in/notices/."""

    source_key = "josaa_notices"
    name = "JoSAA Notices"
    category = "nta"
    official_url = "https://josaa.nic.in/notices/"
    allowed_domain = "josaa.nic.in"
    allowed_attachment_domains = ("cdnbbsr.s3waas.gov.in",)
    page_type = "html_list"
    min_expected_items = 1

    def parse(self, html: str, base_url: str) -> list[NoticeItem]:
        """Extract notice rows from main table.doc-table."""
        soup = BeautifulSoup(html, "html.parser")
        rows = soup.select("main table.doc-table tr")
        items: list[NoticeItem] = []

        for row in rows:
            cells = row.select("td")
            if len(cells) < 3:
                continue
            title = " ".join(cells[0].get_text(" ", strip=True).split())
            if not title:
                continue
            session = " ".join(cells[1].get_text(" ", strip=True).split()) or None
            download_text = " ".join(cells[2].get_text(" ", strip=True).split()) or None

            resolved_url: str | None = None
            for anchor in row.select("a[href]"):
                candidate = self.resolve_official_url(str(anchor.get("href") or ""), base_url)
                if candidate is not None:
                    resolved_url = candidate
                    break
            if resolved_url is None:
                continue

            evidence: dict[str, str] = {"title_snippet": title[:240]}
            if session:
                evidence["session"] = session
            if download_text:
                evidence["attachment_info"] = download_text[:120]

            summary_parts = [part for part in (session, download_text) if part]
            items.append(
                NoticeItem(
                    source_key=self.source_key,
                    title=title,
                    official_url=resolved_url,
                    raw_url=base_url,
                    department="JoSAA",
                    published_hint=session,
                    summary=" | ".join(summary_parts) if summary_parts else None,
                    evidence=evidence,
                )
            )

        return items
