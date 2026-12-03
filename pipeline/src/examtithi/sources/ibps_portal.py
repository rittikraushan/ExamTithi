"""Parser for Institute of Banking Personnel Selection (IBPS) Portal."""

from __future__ import annotations

from bs4 import BeautifulSoup

from examtithi.sources.base import NoticeItem, Source


class IbpsPortalSource(Source):
    """Scrapes live notice cards from https://www.ibps.in/."""

    source_key = "ibps_portal"
    name = "IBPS Portal"
    category = "banking"
    official_url = "https://www.ibps.in/"
    allowed_domain = "ibps.in"
    page_type = "html_list"
    min_expected_items = 2

    def parse(self, html: str, base_url: str) -> list[NoticeItem]:
        """Extract notice cards from div.custom-card."""
        soup = BeautifulSoup(html, "html.parser")
        cards = soup.select("div.custom-card")
        items: list[NoticeItem] = []
        seen: set[tuple[str, str]] = set()

        for card in cards:
            anchors = card.select("a[href]")
            if not anchors:
                continue

            department: str | None = None
            title = ""
            resolved_url: str | None = None

            if len(anchors) >= 2:
                dept_text = " ".join(anchors[0].get_text(" ", strip=True).split())
                department = dept_text or None
                title_anchor = anchors[-1]
            else:
                title_anchor = anchors[0]

            title = " ".join(title_anchor.get_text(" ", strip=True).split())
            if not title:
                continue

            resolved_url = self.resolve_official_url(
                str(title_anchor.get("href") or ""),
                base_url,
            )
            if resolved_url is None:
                continue

            dedup_key = (resolved_url, title)
            if dedup_key in seen:
                continue
            seen.add(dedup_key)

            evidence: dict[str, str] = {"title_snippet": title[:240]}
            if department:
                evidence["department_snippet"] = department[:120]

            items.append(
                NoticeItem(
                    source_key=self.source_key,
                    title=title,
                    official_url=resolved_url,
                    raw_url=base_url,
                    department=department or "IBPS",
                    summary=department,
                    evidence=evidence,
                )
            )

        return items
