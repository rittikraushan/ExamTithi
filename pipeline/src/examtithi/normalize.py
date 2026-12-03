"""URL canonicalization, text normalization, and deterministic hashing for ExamTithi."""

from __future__ import annotations

import hashlib
import re
import unicodedata
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

_TRACKING_PARAM_PREFIXES = ("utm_",)
_TRACKING_PARAM_NAMES = frozenset(
    {
        "fbclid",
        "gclid",
        "yclid",
        "mc_cid",
        "mc_eid",
        "_ga",
        "ref",
    }
)
_MULTI_SLASH_RE = re.compile(r"/{2,}")


def normalize_whitespace(text: str) -> str:
    """Normalize Unicode to NFC and collapse repeated whitespace."""
    nfc = unicodedata.normalize("NFC", text or "")
    return " ".join(nfc.split())


def canonicalize_url(url: str) -> str:
    """Return a canonical URL suitable for deduplication and change tracking.

    - Lowercases scheme and host.
    - Strips default ports (:80 for http, :443 for https).
    - Collapses repeated slashes in path and ensures at least '/'.
    - Drops fragments (#...).
    - Strips common tracking query params and sorts remaining params.
    """
    cleaned = (url or "").strip()
    if not cleaned:
        return ""

    parts = urlsplit(cleaned)
    scheme = parts.scheme.lower()
    host = (parts.hostname or "").lower().rstrip(".")
    port = parts.port

    if port is not None and (
        (scheme == "http" and port == 80) or (scheme == "https" and port == 443)
    ):
        port = None

    if host:
        netloc = f"[{host}]" if ":" in host else host
        if port is not None:
            netloc = f"{netloc}:{port}"
    else:
        netloc = parts.netloc.lower()

    path = _MULTI_SLASH_RE.sub("/", parts.path or "/")
    if not path.startswith("/"):
        path = f"/{path}"

    kept_params = [
        (k, v)
        for k, v in parse_qsl(parts.query, keep_blank_values=False)
        if not (
            k.lower().startswith(_TRACKING_PARAM_PREFIXES)
            or k.lower() in _TRACKING_PARAM_NAMES
        )
    ]
    kept_params.sort(key=lambda pair: (pair[0], pair[1]))
    query = urlencode(kept_params, doseq=True)

    return urlunsplit((scheme, netloc, path, query, ""))


def compute_content_hash(
    *,
    source_key: str,
    canonical_url: str,
    title: str,
    department: str | None = None,
    attachment_size: str | None = None,
) -> str:
    """Compute a deterministic SHA-256 digest over normalized notice fields."""
    norm_title = normalize_whitespace(title)
    norm_dept = normalize_whitespace(department or "")
    norm_size = normalize_whitespace(attachment_size or "")
    payload = f"{source_key}\n{canonical_url}\n{norm_title}\n{norm_dept}\n{norm_size}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def compute_event_key(
    *,
    source_key: str,
    canonical_url: str,
    content_hash: str,
    stage: str,
    event_type: str,
) -> str:
    """Compute a deterministic deduplication key for an event row."""
    payload = f"{source_key}:{canonical_url}:{content_hash}:{stage}:{event_type}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()
