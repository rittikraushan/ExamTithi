"""Parser for National Testing Agency (NTA) Main Portal notices."""

from __future__ import annotations

import re

from bs4 import BeautifulSoup

from examtithi.sources.base import NoticeItem, Source

_READ_MORE_RE = re.compile(r"\s*Read\s+More\s*$", re.IGNORECASE)


class NtaPortalSource(Source):
    """Scrapes latest public notices from https://nta.ac.in/."""

    source_key = "nta_portal"
    name = "NTA Main Portal"
    category = "nta"
    official_url = "https://nta.ac.in/"
    allowed_domain = "nta.ac.in"
    allowed_attachment_domains = ("cdnbbsr.s3waas.gov.in",)
    page_type = "html_list"
    min_expected_items = 10
    max_items = 50

    def parse(self, html: str, base_url: str) -> list[NoticeItem]:
        """Extract latest notices from marquee paragraphs."""
        soup = BeautifulSoup(html, "html.parser")
        items: list[NoticeItem] = []
        seen: set[tuple[str, str]] = set()

        for para in soup.select("marquee p"):
            anchor = para.select_one("a[href]")
            if anchor is None:
                continue
            resolved_url = self.resolve_official_url(
                str(anchor.get("href") or ""),
                base_url,
            )
            if resolved_url is None:
                continue

            raw_text = " ".join(para.get_text(" ", strip=True).split())
            title = _READ_MORE_RE.sub("", raw_text).strip()
            if not title:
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
                    department="NTA",
                    summary="NTA Public Notice",
                    evidence={"title_snippet": title[:240]},
                )
            )
            if len(items) >= self.max_items:
                break

        return items
