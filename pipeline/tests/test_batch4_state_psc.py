"""Fixture and health-rule tests for State PSC sources (BPSC, HPSC, RPSC)."""

from __future__ import annotations

from pathlib import Path

from examtithi.sources.bpsc_notices import BpscNoticesSource
from examtithi.sources.hpsc_notices import HpscNoticesSource
from examtithi.sources.rpsc_news import RpscNewsSource

FIXTURES_DIR = Path(__file__).resolve().parent / "fixtures"


def test_bpsc_notices_parses_real_html_fixture() -> None:
    src = BpscNoticesSource()
    html = (FIXTURES_DIR / "bpsc_notices.html").read_text(encoding="utf-8")
    items = src.parse(html, src.official_url)

    assert len(items) >= 5
    ok, warning = src.check_min_items_health(items)
    assert ok is True
    assert warning is None
    assert all("bpsc.bihar.gov.in" in item.official_url for item in items)


def test_hpsc_notices_parses_real_html_fixture() -> None:
    src = HpscNoticesSource()
    html = (FIXTURES_DIR / "hpsc_notices.html").read_text(encoding="utf-8")
    items = src.parse(html, src.official_url)

    assert len(items) == 50
    ok, warning = src.check_min_items_health(items)
    assert ok is True
    assert warning is None
    assert all("hpsc.gov.in" in item.official_url for item in items)


def test_rpsc_news_parses_real_html_fixture() -> None:
    src = RpscNewsSource()
    html = (FIXTURES_DIR / "rpsc_news.html").read_text(encoding="utf-8")
    items = src.parse(html, src.official_url)

    assert len(items) == 25
    ok, warning = src.check_min_items_health(items)
    assert ok is True
    assert warning is None
    assert all("rpsc.rajasthan.gov.in" in item.official_url for item in items)
    assert any(item.published_hint is not None for item in items)
