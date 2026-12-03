"""Fixture and health-rule tests for Step 6 Batch 2 sources."""

from __future__ import annotations

from pathlib import Path

from examtithi.classify import classify_notice
from examtithi.sources.ibps_portal import IbpsPortalSource
from examtithi.sources.nta_portal import NtaPortalSource
from examtithi.sources.pseb_news import PsebNewsSource

FIXTURES_DIR = Path(__file__).resolve().parent / "fixtures"


def test_ibps_portal_parses_real_html_fixture() -> None:
    src = IbpsPortalSource()
    html = (FIXTURES_DIR / "ibps_portal.html").read_text(encoding="utf-8")
    items = src.parse(html, src.official_url)

    assert len(items) == 4
    ok, warning = src.check_min_items_health(items)
    assert ok is True
    assert warning is None

    titles = [item.title for item in items]
    assert any("Interview Call Letter" in t for t in titles)
    assert all("ibps.in" in item.official_url for item in items)


def test_pseb_news_parses_real_html_fixture() -> None:
    src = PsebNewsSource()
    html = (FIXTURES_DIR / "pseb_news.html").read_text(encoding="utf-8")
    items = src.parse(html, src.official_url)

    assert len(items) == 50
    ok, warning = src.check_min_items_health(items)
    assert ok is True
    assert warning is None

    assert items[0].published_hint == "30-11-2026"
    assert items[0].evidence.get("llm_allowed") == "false"
    assert all("pseb.ac.in" in item.official_url for item in items)

    stages = {classify_notice(item.title, item.summary).stage for item in items}
    assert "correction_extension" in stages


def test_nta_portal_parses_real_html_fixture() -> None:
    src = NtaPortalSource()
    html = (FIXTURES_DIR / "nta_portal.html").read_text(encoding="utf-8")
    items = src.parse(html, src.official_url)

    assert len(items) == 50
    ok, warning = src.check_min_items_health(items)
    assert ok is True
    assert warning is None

    assert not any(item.title.endswith("Read More") for item in items)
    assert any(
        classify_notice(item.title).stage == "correction_extension" for item in items
    )
    assert any(classify_notice(item.title).stage == "admit_card" for item in items)
