"""Lightweight Sentry envelope error reporting for the Python pipeline."""

from __future__ import annotations

import json
import os
import traceback
import uuid
from datetime import UTC, datetime
from urllib.parse import urlparse

import httpx


def parse_sentry_dsn(dsn: str | None) -> tuple[str, str] | None:
    """Return `(envelope_url, public_key)` from a Sentry DSN, or None."""
    raw = (dsn or "").strip()
    if not raw:
        return None
    try:
        parsed = urlparse(raw)
        project_id = parsed.path.strip("/")
        if not parsed.scheme or not parsed.netloc or not parsed.username or not project_id:
            return None
        host = parsed.hostname or ""
        port_part = f":{parsed.port}" if parsed.port else ""
        endpoint = f"{parsed.scheme}://{host}{port_part}/api/{project_id}/envelope/"
        return endpoint, parsed.username
    except ValueError:
        return None


def report_error_to_sentry(
    exc: BaseException,
    *,
    context: dict[str, object] | None = None,
    dsn: str | None = None,
    transport: httpx.BaseTransport | None = None,
) -> bool:
    """Send a sanitized exception event to Sentry when SENTRY_DSN is configured."""
    raw_dsn = dsn if dsn is not None else os.environ.get("SENTRY_DSN", "")
    parsed = parse_sentry_dsn(raw_dsn)
    if parsed is None:
        return False

    endpoint, public_key = parsed
    event_id = uuid.uuid4().hex
    header = json.dumps(
        {
            "event_id": event_id,
            "sent_at": datetime.now(UTC).isoformat(),
            "dsn": raw_dsn.strip(),
        }
    )
    item_header = json.dumps({"type": "event"})
    payload = json.dumps(
        {
            "event_id": event_id,
            "timestamp": int(datetime.now(UTC).timestamp()),
            "platform": "python",
            "level": "error",
            "message": f"{type(exc).__name__}: {exc}"[:500],
            "extra": {
                **(context or {}),
                "traceback": "".join(traceback.format_exception(exc))[-2000:],
            },
        },
        default=str,
    )

    kwargs: dict[str, object] = {"timeout": 5.0}
    if transport is not None:
        kwargs["transport"] = transport

    try:
        with httpx.Client(**kwargs) as client:  # type: ignore[arg-type]
            resp = client.post(
                endpoint,
                content=f"{header}\n{item_header}\n{payload}\n",
                headers={
                    "Content-Type": "application/x-sentry-envelope",
                    "X-Sentry-Auth": (
                        f"Sentry sentry_version=7, sentry_key={public_key}, "
                        "sentry_client=examtithi-pipeline/0.1"
                    ),
                },
            )
            return resp.status_code in (200, 202)
    except httpx.HTTPError:
        return False
