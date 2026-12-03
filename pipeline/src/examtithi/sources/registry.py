"""Registry of configured ExamTithi official sources."""

from __future__ import annotations

from examtithi.sources.base import Source
from examtithi.sources.bfuhs_recruitment import BfuhsRecruitmentSource
from examtithi.sources.josaa_notices import JosaaNoticesSource
from examtithi.sources.pec_notices import PecNoticesSource
from examtithi.sources.pu_datesheets import PuDatesheetsSource

_SOURCES: dict[str, Source] = {
    "bfuhs_recruitment": BfuhsRecruitmentSource(),
    "josaa_notices": JosaaNoticesSource(),
    "pec_notices": PecNoticesSource(),
    "pu_datesheets": PuDatesheetsSource(),
}


def list_sources() -> list[Source]:
    """Return all registered source instances sorted by source_key."""
    return [_SOURCES[key] for key in sorted(_SOURCES)]


def get_source(source_key: str) -> Source:
    """Look up a registered source by key or raise KeyError with helpful context."""
    if source_key not in _SOURCES:
        available = ", ".join(sorted(_SOURCES)) or "none"
        raise KeyError(f"Unknown source {source_key!r}. Available sources: {available}")
    return _SOURCES[source_key]
