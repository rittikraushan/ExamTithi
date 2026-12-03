"""Polite HTTP fetcher with timeouts, retries, per-domain delay, size caps, and ETag support."""

from __future__ import annotations

import hashlib
import os
import ssl
import time
from collections.abc import Callable
from dataclasses import dataclass
from urllib.parse import urlsplit

import certifi
import httpx

from examtithi.db import load_env

DEFAULT_USER_AGENT = "ExamTithiBot/0.1 (+https://github.com/rittikraushan/ExamTithi)"
DEFAULT_TIMEOUT_SECONDS = 15.0
DEFAULT_MAX_BYTES = 2 * 1024 * 1024  # 2 MiB
DEFAULT_PER_DOMAIN_DELAY = 1.5
RETRYABLE_STATUS_CODES = frozenset({429, 500, 502, 503, 504})


class FetchError(RuntimeError):
    """Base error for HTTP fetching failures."""


class FetchTimeoutError(FetchError):
    """Raised when a remote server times out across all retry attempts."""


class FetchNetworkError(FetchError):
    """Raised on DNS, TLS, or transport failures across all retry attempts."""


class FetchHttpError(FetchError):
    """Raised when the remote server returns a non-success HTTP status."""

    def __init__(self, url: str, status_code: int, message: str | None = None) -> None:
        self.url = url
        self.status_code = status_code
        super().__init__(message or f"HTTP {status_code} while fetching {url}")


class FetchSizeLimitError(FetchError):
    """Raised when a response exceeds max_bytes."""


@dataclass(frozen=True)
class FetchResult:
    """Result returned by PoliteFetcher.fetch."""

    url: str
    final_url: str
    status_code: int
    not_modified: bool
    content: bytes
    text: str
    content_type: str
    etag: str | None
    last_modified: str | None
    content_hash: str


def default_user_agent() -> str:
    """Resolve the bot User-Agent from environment or safe default."""
    load_env()
    configured = os.environ.get("EXAMTITHI_USER_AGENT", "").strip()
    return configured or DEFAULT_USER_AGENT


class PoliteFetcher:
    """HTTP GET fetcher enforcing ethical crawling limits and conditional requests."""

    def __init__(
        self,
        *,
        user_agent: str | None = None,
        timeout: float = DEFAULT_TIMEOUT_SECONDS,
        max_bytes: int = DEFAULT_MAX_BYTES,
        per_domain_delay: float = DEFAULT_PER_DOMAIN_DELAY,
        max_attempts: int = 3,
        base_delay: float = 1.0,
        max_retry_delay: float = 16.0,
        transport: httpx.BaseTransport | None = None,
        clock_fn: Callable[[], float] = time.monotonic,
        sleep_fn: Callable[[float], None] = time.sleep,
    ) -> None:
        if timeout <= 0:
            raise ValueError("timeout must be positive")
        if max_bytes <= 0:
            raise ValueError("max_bytes must be positive")
        if per_domain_delay < 0:
            raise ValueError("per_domain_delay cannot be negative")
        if max_attempts < 1:
            raise ValueError("max_attempts must be at least 1")

        self.user_agent = user_agent or default_user_agent()
        self.timeout = timeout
        self.max_bytes = max_bytes
        self.per_domain_delay = per_domain_delay
        self.max_attempts = max_attempts
        self.base_delay = base_delay
        self.max_retry_delay = max_retry_delay
        self._transport = transport
        self._clock = clock_fn
        self._sleep = sleep_fn
        self._last_domain_request: dict[str, float] = {}

    def _build_client(self) -> httpx.Client:
        ssl_context = ssl.create_default_context(cafile=certifi.where())
        kwargs: dict[str, object] = {
            "timeout": httpx.Timeout(self.timeout),
            "follow_redirects": True,
            "headers": {
                "User-Agent": self.user_agent,
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            },
        }
        if self._transport is not None:
            kwargs["transport"] = self._transport
        else:
            kwargs["verify"] = ssl_context
        return httpx.Client(**kwargs)  # type: ignore[arg-type]

    def _respect_domain_delay(self, url: str) -> None:
        if self.per_domain_delay <= 0:
            return
        domain = (urlsplit(url).hostname or "").lower()
        if not domain:
            return
        last_seen = self._last_domain_request.get(domain)
        if last_seen is not None:
            elapsed = self._clock() - last_seen
            remaining = self.per_domain_delay - elapsed
            if remaining > 0:
                self._sleep(remaining)
        self._last_domain_request[domain] = self._clock()

    def _retry_delay(self, attempt: int, retry_after_header: str | None = None) -> float:
        backoff = min(self.base_delay * (2 ** (attempt - 1)), self.max_retry_delay)
        if retry_after_header:
            try:
                parsed = float(retry_after_header.strip())
                if 0 < parsed <= self.max_retry_delay:
                    return max(backoff, parsed)
            except ValueError:
                pass
        return backoff

    def fetch(
        self,
        url: str,
        *,
        etag: str | None = None,
        last_modified: str | None = None,
    ) -> FetchResult:
        """Fetch a URL politely, enforcing size limits, retries, and conditional headers."""
        parsed = urlsplit(url)
        if parsed.scheme.lower() not in {"http", "https"} or not parsed.hostname:
            raise FetchError(f"Unsupported or invalid URL: {url}")

        req_headers: dict[str, str] = {}
        if etag:
            req_headers["If-None-Match"] = etag
        if last_modified:
            req_headers["If-Modified-Since"] = last_modified

        last_exc: Exception | None = None
        with self._build_client() as client:
            for attempt in range(1, self.max_attempts + 1):
                self._respect_domain_delay(url)
                try:
                    with client.stream("GET", url, headers=req_headers) as resp:
                        if resp.status_code == 304:
                            return FetchResult(
                                url=url,
                                final_url=str(resp.url),
                                status_code=304,
                                not_modified=True,
                                content=b"",
                                text="",
                                content_type=resp.headers.get("content-type", ""),
                                etag=resp.headers.get("etag") or etag,
                                last_modified=resp.headers.get("last-modified") or last_modified,
                                content_hash="",
                            )

                        if resp.status_code in RETRYABLE_STATUS_CODES:
                            err = FetchHttpError(url, resp.status_code)
                            last_exc = err
                            if attempt == self.max_attempts:
                                raise err
                            self._sleep(
                                self._retry_delay(attempt, resp.headers.get("retry-after"))
                            )
                            continue

                        if resp.status_code >= 400:
                            raise FetchHttpError(url, resp.status_code)

                        raw_len = resp.headers.get("content-length")
                        if raw_len is not None:
                            try:
                                if int(raw_len) > self.max_bytes:
                                    raise FetchSizeLimitError(
                                        f"Response Content-Length ({raw_len} bytes) exceeds "
                                        f"limit ({self.max_bytes} bytes) for {url}"
                                    )
                            except ValueError:
                                pass

                        chunks: list[bytes] = []
                        total = 0
                        for chunk in resp.iter_bytes():
                            total += len(chunk)
                            if total > self.max_bytes:
                                raise FetchSizeLimitError(
                                    f"Response body exceeded {self.max_bytes} bytes for {url}"
                                )
                            chunks.append(chunk)

                        content = b"".join(chunks)
                        encoding = resp.encoding or "utf-8"
                        text = content.decode(encoding, errors="replace")
                        return FetchResult(
                            url=url,
                            final_url=str(resp.url),
                            status_code=resp.status_code,
                            not_modified=False,
                            content=content,
                            text=text,
                            content_type=resp.headers.get("content-type", ""),
                            etag=resp.headers.get("etag"),
                            last_modified=resp.headers.get("last-modified"),
                            content_hash=hashlib.sha256(content).hexdigest(),
                        )
                except (FetchHttpError, FetchSizeLimitError):
                    raise
                except httpx.TimeoutException as exc:
                    last_exc = FetchTimeoutError(f"Timed out fetching {url}: {exc}")
                    if attempt == self.max_attempts:
                        raise last_exc from exc
                    self._sleep(self._retry_delay(attempt))
                except httpx.HTTPError as exc:
                    last_exc = FetchNetworkError(f"Network error fetching {url}: {exc}")
                    if attempt == self.max_attempts:
                        raise last_exc from exc
                    self._sleep(self._retry_delay(attempt))

        raise FetchNetworkError(f"Failed fetching {url}: {last_exc}")
