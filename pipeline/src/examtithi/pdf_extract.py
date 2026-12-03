"""PDF download and text extraction with scanned-PDF detection."""

from __future__ import annotations

import io
from dataclasses import dataclass

from pypdf import PdfReader
from pypdf.errors import PdfReadError

from examtithi.fetcher import PoliteFetcher
from examtithi.normalize import normalize_whitespace


class PdfExtractionError(Exception):
    """Raised when a PDF file cannot be parsed or is encrypted/corrupt."""


@dataclass(frozen=True)
class PdfTextResult:
    """Extracted text and scanned-PDF diagnostics for one PDF document."""

    text: str
    page_count: int
    pages_extracted: int
    meaningful_chars: int
    is_scanned: bool
    needs_review: bool
    review_reason: str | None


def extract_pdf_text(
    pdf_bytes: bytes,
    *,
    max_pages: int = 20,
    max_chars: int = 40_000,
    min_meaningful_chars: int = 80,
) -> PdfTextResult:
    """Extract text from PDF bytes; flag scanned PDFs lacking embedded text."""
    if not pdf_bytes:
        raise PdfExtractionError("Empty PDF payload")

    try:
        reader = PdfReader(io.BytesIO(pdf_bytes))
        if reader.is_encrypted:
            raise PdfExtractionError("PDF is encrypted and cannot be extracted")
        total_pages = len(reader.pages)
        pages_to_read = min(total_pages, max_pages)
        chunks: list[str] = []
        current_len = 0
        for idx in range(pages_to_read):
            raw_page_text = reader.pages[idx].extract_text() or ""
            cleaned = normalize_whitespace(raw_page_text)
            if not cleaned:
                continue
            remaining = max_chars - current_len
            if remaining <= 0:
                break
            piece = cleaned[:remaining]
            chunks.append(piece)
            current_len += len(piece) + 1
    except PdfExtractionError:
        raise
    except (PdfReadError, Exception) as exc:
        raise PdfExtractionError(f"Failed to parse PDF: {exc}") from exc

    combined = "\n".join(chunks).strip()
    meaningful = sum(1 for ch in combined if ch.isalnum())
    is_scanned = meaningful < min_meaningful_chars
    return PdfTextResult(
        text=combined,
        page_count=total_pages,
        pages_extracted=pages_to_read,
        meaningful_chars=meaningful,
        is_scanned=is_scanned,
        needs_review=is_scanned,
        review_reason="scanned_pdf_no_text" if is_scanned else None,
    )


def fetch_and_extract_pdf(
    url: str,
    *,
    fetcher: PoliteFetcher | None = None,
    max_pages: int = 20,
    max_chars: int = 40_000,
    min_meaningful_chars: int = 80,
) -> PdfTextResult:
    """Politely fetch a PDF URL and extract its text."""
    active_fetcher = fetcher or PoliteFetcher()
    result = active_fetcher.fetch(url)
    return extract_pdf_text(
        result.content,
        max_pages=max_pages,
        max_chars=max_chars,
        min_meaningful_chars=min_meaningful_chars,
    )
