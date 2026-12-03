"""Unit tests for examtithi.fetcher."""

from __future__ import annotations

import httpx
import pytest

from examtithi.fetcher import (
    FetchError,
    FetchHttpError,
    FetchSizeLimitError,
    FetchTimeoutError,
    PoliteFetcher,
)


def test_fetcher_sends_user_agent_and_handles_304() -> None:
    seen_headers: list[httpx.Headers] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen_headers.append(request.headers)
        if request.headers.get("If-None-Match") == '"abc123"':
            return httpx.Response(304, headers={"ETag": '"abc123"'})
        return httpx.Response(
            200,
            content=b"<html>hello</html>",
            headers={"Content-Type": "text/html; charset=utf-8", "ETag": '"abc123"'},
        )

    fetcher = PoliteFetcher(
        user_agent="ExamTithiBot/0.1 (+https://example.org)",
        per_domain_delay=0.0,
        transport=httpx.MockTransport(handler),
    )

    first = fetcher.fetch("https://pec.ac.in/notices")
    assert first.status_code == 200
    assert not first.not_modified
    assert first.etag == '"abc123"'
    assert first.text == "<html>hello</html>"
    assert len(first.content_hash) == 64
    assert seen_headers[0]["user-agent"] == "ExamTithiBot/0.1 (+https://example.org)"

    second = fetcher.fetch("https://pec.ac.in/notices", etag='"abc123"')
    assert second.status_code == 304
    assert second.not_modified is True
    assert second.content == b""
    assert seen_headers[1]["if-none-match"] == '"abc123"'


def test_fetcher_enforces_per_domain_delay() -> None:
    now = 100.0
    sleeps: list[float] = []

    def fake_clock() -> float:
        return now

    def fake_sleep(seconds: float) -> None:
        nonlocal now
        sleeps.append(seconds)
        now += seconds

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, text="ok")

    fetcher = PoliteFetcher(
        per_domain_delay=1.5,
        transport=httpx.MockTransport(handler),
        clock_fn=fake_clock,
        sleep_fn=fake_sleep,
    )
    fetcher.fetch("https://pec.ac.in/notices")
    now += 0.25
    fetcher.fetch("https://pec.ac.in/other")
    fetcher.fetch("https://josaa.nic.in/notices/")

    assert sleeps == [pytest.approx(1.25)]


def test_fetcher_enforces_size_limit_content_length_and_streaming() -> None:
    def oversized_header(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, headers={"Content-Length": "9999"}, content=b"small")

    fetcher = PoliteFetcher(
        max_bytes=100,
        per_domain_delay=0.0,
        transport=httpx.MockTransport(oversized_header),
    )
    with pytest.raises(FetchSizeLimitError, match="Content-Length"):
        fetcher.fetch("https://pec.ac.in/notices")

    class _UnsizedStream(httpx.SyncByteStream):
        def __iter__(self):
            yield b"x" * 125
            yield b"x" * 125

    def oversized_stream(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, stream=_UnsizedStream())

    stream_fetcher = PoliteFetcher(
        max_bytes=100,
        per_domain_delay=0.0,
        transport=httpx.MockTransport(oversized_stream),
    )
    with pytest.raises(FetchSizeLimitError, match="exceeded 100 bytes"):
        stream_fetcher.fetch("https://pec.ac.in/notices")


def test_fetcher_retries_transient_503_and_timeouts() -> None:
    calls = 0
    sleeps: list[float] = []

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        if calls == 1:
            raise httpx.ReadTimeout("timed out")
        if calls == 2:
            return httpx.Response(503, text="busy")
        return httpx.Response(200, text="recovered")

    fetcher = PoliteFetcher(
        per_domain_delay=0.0,
        max_attempts=3,
        base_delay=1.0,
        transport=httpx.MockTransport(handler),
        sleep_fn=sleeps.append,
    )
    res = fetcher.fetch("https://pec.ac.in/notices")
    assert res.text == "recovered"
    assert calls == 3
    assert sleeps == [1.0, 2.0]


def test_fetcher_fails_fast_on_404_and_raises_timeout_when_exhausted() -> None:
    calls = 0

    def handler_404(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        return httpx.Response(404, text="not found")

    fetcher_404 = PoliteFetcher(
        per_domain_delay=0.0,
        max_attempts=3,
        transport=httpx.MockTransport(handler_404),
    )
    with pytest.raises(FetchHttpError) as exc_info:
        fetcher_404.fetch("https://pec.ac.in/missing")
    assert exc_info.value.status_code == 404
    assert calls == 1

    def handler_timeout(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectTimeout("connect timeout")

    fetcher_timeout = PoliteFetcher(
        per_domain_delay=0.0,
        max_attempts=2,
        base_delay=0.0,
        transport=httpx.MockTransport(handler_timeout),
        sleep_fn=lambda _: None,
    )
    with pytest.raises(FetchTimeoutError):
        fetcher_timeout.fetch("https://pec.ac.in/notices")


def test_fetcher_rejects_invalid_scheme() -> None:
    fetcher = PoliteFetcher(per_domain_delay=0.0)
    with pytest.raises(FetchError, match="Unsupported or invalid URL"):
        fetcher.fetch("file:///etc/passwd")
