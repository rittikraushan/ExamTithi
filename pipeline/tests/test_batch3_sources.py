"""Fixture and health-rule tests for Step 6 Batch 3 sources."""

from __future__ import annotations

from pathlib import Path

from examtithi.classify import classify_notice
from examtithi.sources.cuet_nta import CuetNtaSource
from examtithi.sources.nsp_announcements import NspAnnouncementsSource
from examtithi.sources.pu_noticeboard import PuNoticeboardSource

FIXTURES_DIR = Path(__file__).resolve().parent / "fixtures"


def test_cuet_nta_parses_real_html_fixture() -> None:
    src = CuetNtaSource()
    html = (FIXTURES_DIR / "cuet_nta.html").read_text(encoding="utf-8")
    items = src.parse(html, src.official_url)

    assert len(items) == 11
    ok, warning = src.check_min_items_health(items)
    assert ok is True
    assert warning is None

    stages = {classify_notice(item.title, item.summary).stage for item in items}
    assert "result" in stages
    assert "answer_key" in stages
    assert "admit_card" in stages


def test_nsp_announcements_parses_real_html_fixture() -> None:
    src = NspAnnouncementsSource()
    html = (FIXTURES_DIR / "nsp_announcements.html").read_text(encoding="utf-8")
    items = src.parse(html, src.official_url)

    assert len(items) >= 10
    ok, warning = src.check_min_items_health(items)
    assert ok is True
    assert warning is None

    assert not any("jsessionid" in item.official_url.lower() for item in items)
    assert all("scholarships.gov.in" in item.official_url for item in items)


def test_pu_noticeboard_parses_real_html_fixture() -> None:
    src = PuNoticeboardSource()
    html = (FIXTURES_DIR / "pu_noticeboard.html").read_text(encoding="utf-8")
    items = src.parse(html, src.official_url)

    assert len(items) == 50
    ok, warning = src.check_min_items_health(items)
    assert ok is True
    assert warning is None

    assert all("puchd.ac.in" in item.official_url for item in items)
    stages = {classify_notice(item.title, item.summary).stage for item in items}
    assert "result" in stages
    assert "answer_key" in stages
