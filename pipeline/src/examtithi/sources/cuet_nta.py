"""Parser for Common University Entrance Test (CUET UG) NTA Portal."""

from __future__ import annotations

from bs4 import BeautifulSoup

from examtithi.sources.base import NoticeItem, Source


class CuetNtaSource(Source):
    """Scrapes public notices from https://cuet.nta.nic.in/."""

    source_key = "cuet_nta"
    name = "CUET (UG) NTA Portal"
    category = "nta"
    official_url = "https://cuet.nta.nic.in/"
    allowed_domain = "cuet.nta.nic.in"
    allowed_attachment_domains = ("cdnbbsr.s3waas.gov.in",)
    page_type = "html_list"
    min_expected_items = 5

    def parse(self, html: str, base_url: str) -> list[NoticeItem]:
        """Extract public notices from .gen-list ul li."""
        soup = BeautifulSoup(html, "html.parser")
        items: list[NoticeItem] = []
        seen: set[tuple[str, str]] = set()

        for link in soup.select(".gen-list ul li a[href]"):
            title = " ".join(link.get_text(" ", strip=True).split())
            if not title:
                continue
            resolved_url = self.resolve_official_url(
                str(link.get("href") or ""),
                base_url,
            )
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
                    department="NTA CUET",
                    summary="CUET (UG) Public Notice",
                    evidence={"title_snippet": title[:240]},
                )
            )

        return items
