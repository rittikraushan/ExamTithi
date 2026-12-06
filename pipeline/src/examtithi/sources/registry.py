"""Registry of configured ExamTithi official sources."""

from __future__ import annotations

from examtithi.sources.base import Source
from examtithi.sources.bfuhs_recruitment import BfuhsRecruitmentSource
from examtithi.sources.bpsc_notices import BpscNoticesSource
from examtithi.sources.cuet_nta import CuetNtaSource
from examtithi.sources.hpsc_notices import HpscNoticesSource
from examtithi.sources.ibps_portal import IbpsPortalSource
from examtithi.sources.josaa_notices import JosaaNoticesSource
from examtithi.sources.nsp_announcements import NspAnnouncementsSource
from examtithi.sources.nta_portal import NtaPortalSource
from examtithi.sources.pec_notices import PecNoticesSource
from examtithi.sources.pseb_news import PsebNewsSource
from examtithi.sources.pu_datesheets import PuDatesheetsSource
from examtithi.sources.pu_noticeboard import PuNoticeboardSource
from examtithi.sources.rpsc_news import RpscNewsSource

_SOURCES: dict[str, Source] = {
    "bfuhs_recruitment": BfuhsRecruitmentSource(),
    "bpsc_notices": BpscNoticesSource(),
    "cuet_nta": CuetNtaSource(),
    "hpsc_notices": HpscNoticesSource(),
    "ibps_portal": IbpsPortalSource(),
    "josaa_notices": JosaaNoticesSource(),
    "nsp_announcements": NspAnnouncementsSource(),
    "nta_portal": NtaPortalSource(),
    "pec_notices": PecNoticesSource(),
    "pseb_news": PsebNewsSource(),
    "pu_datesheets": PuDatesheetsSource(),
    "pu_noticeboard": PuNoticeboardSource(),
    "rpsc_news": RpscNewsSource(),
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
