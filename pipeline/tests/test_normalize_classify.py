"""Tests for URL canonicalization, hashing, and English/Hindi notice classification."""

from __future__ import annotations

from pathlib import Path

import pytest

from examtithi.classify import VALID_STAGES, classify_notice
from examtithi.normalize import canonicalize_url, compute_content_hash, compute_event_key
from examtithi.sources.pec_notices import PecNoticesSource

FIXTURE_PATH = Path(__file__).resolve().parent / "fixtures" / "pec_notices.html"


def test_canonicalize_url_normalizes_host_ports_tracking_and_fragments() -> None:
    raw = "HTTPS://PEC.AC.IN:443//sites/default/files/Notice.PDF?utm_source=x&id=42&fbclid=abc#page=2"
    assert canonicalize_url(raw) == "https://pec.ac.in/sites/default/files/Notice.PDF?id=42"

    raw_http = "http://exams.puchd.ac.in:80/datesheet.php?b=2&a=1&utm_medium=email"
    assert canonicalize_url(raw_http) == "http://exams.puchd.ac.in/datesheet.php?a=1&b=2"


def test_compute_content_hash_normalizes_whitespace_and_detects_changes() -> None:
    h1 = compute_content_hash(
        source_key="pec_notices",
        canonical_url="https://pec.ac.in/sites/default/files/Notice_23-11-26.pdf",
        title="Notice   regarding   End-Term\nExamination",
        department="Dean Academic Affairs",
        attachment_size="4.44 MB",
    )
    h2 = compute_content_hash(
        source_key="pec_notices",
        canonical_url="https://pec.ac.in/sites/default/files/Notice_23-11-26.pdf",
        title="Notice regarding End-Term Examination",
        department="Dean Academic Affairs",
        attachment_size="4.44 MB",
    )
    h3 = compute_content_hash(
        source_key="pec_notices",
        canonical_url="https://pec.ac.in/sites/default/files/Notice_23-11-26.pdf",
        title="Date Extended: Notice regarding End-Term Examination",
        department="Dean Academic Affairs",
        attachment_size="4.44 MB",
    )
    assert h1 == h2
    assert h1 != h3

    k_new = compute_event_key(
        source_key="pec_notices",
        canonical_url="https://pec.ac.in/a.pdf",
        content_hash=h1,
        stage="exam_date",
        event_type="new",
    )
    k_upd = compute_event_key(
        source_key="pec_notices",
        canonical_url="https://pec.ac.in/a.pdf",
        content_hash=h3,
        stage="correction_extension",
        event_type="updated",
    )
    assert k_new != k_upd


@pytest.mark.parametrize(
    ("title", "expected_stage"),
    [
        # English rules
        ("Corrigendum: Last date extended for online application", "correction_extension"),
        ("Download E-Admit Card for Tier-I Examination 2026", "admit_card"),
        ("Provisional Answer Key and Objection Window", "answer_key"),
        ("Declaration of Final Result and Merit List", "result"),
        ("JoSAA Counselling Round 1 Seat Allotment Schedule", "counselling"),
        ("Date Sheet for B.Tech End-Term Examination Dec 2026", "exam_date"),
        ("Inviting Applications for Assistant Professor Recruitment", "application_window"),
        ("Public Notice: Guidelines for Convocation 2026", "notification"),
        ("Expert Talk on Wastewater Treatment under DST-PURSE", "other"),
        # Hindi rules
        ("ऑनलाइन आवेदन की अंतिम तिथि बढ़ा दी गई है", "correction_extension"),
        ("परीक्षा के लिए प्रवेश पत्र (एडमिट कार्ड) जारी", "admit_card"),
        ("प्रोविजनल उत्तर कुंजी पर आपत्ति आमंत्रित", "answer_key"),
        ("मुख्य परीक्षा परिणाम एवं मेरिट सूची घोषित", "result"),
        ("सीट आवंटन एवं दस्तावेज़ सत्यापन काउंसलिंग कार्यक्रम", "counselling"),
        ("परीक्षा तिथि एवं समय सारिणी जारी", "exam_date"),
        ("नई भर्ती के लिए ऑनलाइन आवेदन पत्र आमंत्रित", "application_window"),
        ("छात्रवृत्ति संबंधी आवश्यक सूचना एवं परिपत्र", "notification"),
    ],
)
def test_classify_notice_english_and_hindi_rules(title: str, expected_stage: str) -> None:
    res = classify_notice(title)
    assert res.stage in VALID_STAGES
    assert res.stage == expected_stage
    if expected_stage != "other":
        assert res.matched_keywords


def test_classify_real_pec_notices_fixture_titles() -> None:
    html = FIXTURE_PATH.read_text(encoding="utf-8")
    items = PecNoticesSource().parse(html, "https://pec.ac.in/notices")
    by_title = {item.title: classify_notice(item.title, item.summary) for item in items}

    end_term = next(t for t in by_title if "End-Term Examination" in t)
    assert by_title[end_term].stage == "exam_date"

    convocation = next(t for t in by_title if "Convocation 2026" in t)
    assert by_title[convocation].stage == "notification"

    scholarship = next(t for t in by_title if "scholarship schemes" in t)
    assert by_title[scholarship].stage == "notification"

    branch_change = next(t for t in by_title if "Branch Change Notice" in t)
    assert by_title[branch_change].stage == "notification"

    expert_talk = next(t for t in by_title if "Expert Talk" in t)
    assert by_title[expert_talk].stage == "other"
