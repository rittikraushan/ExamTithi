"""Fixture and health-rule tests for Step 6 Batch 1 sources."""

from __future__ import annotations

from pathlib import Path

from examtithi.classify import classify_notice
from examtithi.sources.bfuhs_recruitment import BfuhsRecruitmentSource
from examtithi.sources.josaa_notices import JosaaNoticesSource
from examtithi.sources.pu_datesheets import PuDatesheetsSource
from examtithi.sources.registry import list_sources

FIXTURES_DIR = Path(__file__).resolve().parent / "fixtures"


def test_pu_datesheets_parses_real_html_fixture() -> None:
    src = PuDatesheetsSource()
    html = (FIXTURES_DIR / "pu_datesheets.html").read_text(encoding="utf-8")
    items = src.parse(html, src.official_url)

    assert len(items) == 31
    ok, warning = src.check_min_items_health(items)
    assert ok is True
    assert warning is None

    urls = [item.official_url for item in items]
    assert all(url.startswith("https://exams.puchd.ac.in/datesheet/") for url in urls)
    assert not any("show-noticeboard.php" in url for url in urls)

    stages = {classify_notice(item.title, item.summary).stage for item in items}
    assert "exam_date" in stages
    assert "correction_extension" in stages


def test_josaa_notices_parses_real_html_fixture() -> None:
    src = JosaaNoticesSource()
    html = (FIXTURES_DIR / "josaa_notices.html").read_text(encoding="utf-8")
    items = src.parse(html, src.official_url)

    assert len(items) == 1
    ok, warning = src.check_min_items_health(items)
    assert ok is True
    assert warning is None

    assert items[0].title == "Public Notice for PAF"
    assert items[0].official_url.startswith("https://cdnbbsr.s3waas.gov.in/")
    assert items[0].published_hint == "2026"
    assert classify_notice(items[0].title, items[0].summary).stage == "notification"


def test_bfuhs_recruitment_parses_real_html_fixture() -> None:
    src = BfuhsRecruitmentSource()
    html = (FIXTURES_DIR / "bfuhs_recruitment.html").read_text(encoding="utf-8")
    items = src.parse(html, src.official_url)

    assert len(items) == 50
    ok, warning = src.check_min_items_health(items)
    assert ok is True
    assert warning is None

    assert items[0].published_hint == "19-11-2026"
    assert "Guest Faculty" in items[0].title
    assert items[0].official_url.startswith("https://bfuhs.ggsmch.org/")
    assert src.resolve_official_url("https://evil.example.com/a.pdf", src.official_url) is None


def test_all_registered_sources_have_fixtures_and_min_items_health_rules() -> None:
    sources = list_sources()
    keys = {src.source_key for src in sources}
    assert {
        "bfuhs_recruitment",
        "josaa_notices",
        "pec_notices",
        "pu_datesheets",
    }.issubset(keys)

    for src in sources:
        fixture_path = FIXTURES_DIR / f"{src.source_key}.html"
        assert fixture_path.exists(), f"Missing fixture for {src.source_key}"
        items = src.parse(fixture_path.read_text(encoding="utf-8"), src.official_url)
        ok, warning = src.check_min_items_health(items)
        assert ok is True, f"{src.source_key} failed health check: {warning}"

        empty_ok, empty_warn = src.check_min_items_health([])
        assert empty_ok is False
        assert empty_warn is not None
        assert src.source_key in empty_warn
