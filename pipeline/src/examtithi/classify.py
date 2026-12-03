"""Rule-based English and Hindi notice stage classification."""

from __future__ import annotations

import re
from dataclasses import dataclass

from examtithi.normalize import normalize_whitespace

VALID_STAGES: frozenset[str] = frozenset(
    {
        "notification",
        "application_window",
        "admit_card",
        "exam_date",
        "answer_key",
        "result",
        "counselling",
        "correction_extension",
        "other",
    }
)


@dataclass(frozen=True)
class ClassificationResult:
    """Result of classifying a notice title/summary into an event stage."""

    stage: str
    matched_rule: str | None
    matched_keywords: tuple[str, ...]
    confidence: float


@dataclass(frozen=True)
class _StageRule:
    stage: str
    confidence: float
    en_phrases: tuple[str, ...]
    hi_phrases: tuple[str, ...]


_RULES: tuple[_StageRule, ...] = (
    _StageRule(
        stage="correction_extension",
        confidence=0.85,
        en_phrases=(
            "last date extended",
            "date extended",
            "date extend",
            "dates extended",
            "extension of date",
            "extension of the date",
            "extension of the dates",
            "extension of last date",
            "corrigendum",
            "addendum",
            "correction window",
            "edit window",
            "postponed",
            "rescheduled",
            "revised date",
            "revised schedule",
        ),
        hi_phrases=(
            "अंतिम तिथि बढ़ा",
            "तिथि बढ़ाई",
            "तिथि विस्तार",
            "संशोधन",
            "त्रुटि सुधार",
            "स्थगित",
            "पुनर्निर्धारित",
            "बढ़ा दी गई",
        ),
    ),
    _StageRule(
        stage="admit_card",
        confidence=0.85,
        en_phrases=(
            "admit card",
            "admit cards",
            "e-admit",
            "hall ticket",
            "call letter",
            "intimation slip",
            "city intimation",
        ),
        hi_phrases=(
            "प्रवेश पत्र",
            "एडमिट कार्ड",
            "हॉल टिकट",
            "बुलावा पत्र",
        ),
    ),
    _StageRule(
        stage="answer_key",
        confidence=0.85,
        en_phrases=(
            "answer key",
            "provisional key",
            "final key",
            "response sheet",
            "challenge key",
            "key objection",
        ),
        hi_phrases=(
            "उत्तर कुंजी",
            "आंसर की",
            "प्रतिक्रिया पत्रक",
        ),
    ),
    _StageRule(
        stage="result",
        confidence=0.85,
        en_phrases=(
            "declaration of result",
            "exam result",
            "final result",
            "result",
            "merit list",
            "shortlisted",
            "cut off",
            "cutoff",
            "scorecard",
            "score card",
            "selected candidates",
        ),
        hi_phrases=(
            "परीक्षा परिणाम",
            "परिणाम",
            "रिजल्ट",
            "मेरिट सूची",
            "चयन सूची",
            "कट ऑफ",
            "अंकतालिका",
        ),
    ),
    _StageRule(
        stage="counselling",
        confidence=0.80,
        en_phrases=(
            "counselling",
            "counseling",
            "seat allotment",
            "seat allocation",
            "choice filling",
            "document verification",
            "spot round",
            "mop-up",
        ),
        hi_phrases=(
            "काउंसलिंग",
            "सीट आवंटन",
            "दस्तावेज़ सत्यापन",
            "दस्तावेज सत्यापन",
        ),
    ),
    _StageRule(
        stage="exam_date",
        confidence=0.80,
        en_phrases=(
            "exam date",
            "examination date",
            "date sheet",
            "datesheet",
            "timetable",
            "time table",
            "exam schedule",
            "examination schedule",
            "end-term examination",
            "mid-term examination",
            "schedule of examination",
            "mock test",
        ),
        hi_phrases=(
            "परीक्षा तिथि",
            "परीक्षा कार्यक्रम",
            "डेट शीट",
            "समय सारिणी",
            "परीक्षा का आयोजन",
        ),
    ),
    _StageRule(
        stage="application_window",
        confidence=0.80,
        en_phrases=(
            "apply online",
            "online application",
            "application form",
            "registration open",
            "inviting applications",
            "last date to apply",
            "submission of application",
            "online registration",
            "recruitment",
        ),
        hi_phrases=(
            "ऑनलाइन आवेदन",
            "आवेदन पत्र",
            "पंजीकरण",
            "भर्ती",
            "आवेदन आमंत्रित",
        ),
    ),
    _StageRule(
        stage="notification",
        confidence=0.70,
        en_phrases=(
            "notification",
            "public notice",
            "information bulletin",
            "brochure",
            "prospectus",
            "circular",
            "guidelines",
            "instructions",
            "convocation",
            "scholarship",
            "branch change",
            "notice regarding",
            "notice for",
        ),
        hi_phrases=(
            "अधिसूचना",
            "सूचना",
            "विज्ञापन",
            "विज्ञप्ति",
            "परिपत्र",
            "दिशानिर्देश",
        ),
    ),
)

_EN_PATTERNS: dict[str, re.Pattern[str]] = {
    phrase: re.compile(rf"(?<![a-z0-9]){re.escape(phrase)}(?![a-z0-9])")
    for rule in _RULES
    for phrase in rule.en_phrases
}


def classify_notice(title: str, summary: str | None = None) -> ClassificationResult:
    """Classify a notice into one of the database-supported event stages."""
    combined = normalize_whitespace(f"{title} {summary or ''}").lower()
    if not combined:
        return ClassificationResult(
            stage="other",
            matched_rule=None,
            matched_keywords=(),
            confidence=0.50,
        )

    for rule in _RULES:
        hits: list[str] = []
        for phrase in rule.en_phrases:
            if _EN_PATTERNS[phrase].search(combined):
                hits.append(phrase)
        for phrase in rule.hi_phrases:
            if normalize_whitespace(phrase).lower() in combined:
                hits.append(phrase)
        if hits:
            return ClassificationResult(
                stage=rule.stage,
                matched_rule=f"rule:{rule.stage}",
                matched_keywords=tuple(hits),
                confidence=rule.confidence,
            )

    return ClassificationResult(
        stage="other",
        matched_rule=None,
        matched_keywords=(),
        confidence=0.50,
    )
