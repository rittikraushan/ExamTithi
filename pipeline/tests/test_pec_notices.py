"""Fixture-based parser tests for PecNoticesSource."""

from __future__ import annotations

from pathlib import Path

from examtithi.sources.pec_notices import PecNoticesSource

FIXTURE_PATH = Path(__file__).resolve().parent / "fixtures" / "pec_notices.html"


def test_pec_notices_parses_real_html_fixture() -> None:
    html = FIXTURE_PATH.read_text(encoding="utf-8")
    source = PecNoticesSource()

    items = source.parse(html, source.official_url)

    assert len(items) == 10
    first = items[0]
    assert first.source_key == "pec_notices"
    assert first.department == "Dean Academic Affairs"
    assert "End-Term Examination" in first.title
    assert first.official_url == "https://pec.ac.in/sites/default/files/2026-11/Notice_23-11-26.pdf"
    assert first.attachment_size == "4.44 MB"
    assert "title_snippet" in first.evidence

    # Rows 3 and 4 share the same title in the live HTML but point to different PDFs.
    assert items[2].title == items[3].title
    assert items[2].official_url != items[3].official_url

    for item in items:
        assert item.official_url.startswith("https://pec.ac.in/")
        assert item.raw_url == source.official_url
        assert item.title


def test_pec_notices_rejects_external_or_unsafe_links_and_nested_rows() -> None:
    html = """
    <div class="view-content">
      <table class="views-view-table">
        <tbody>
          <tr>
            <td class="views-field-field-category">Institute</td>
            <td class="views-field-body"><p>Unsafe link test notice</p></td>
            <td class="views-field-field-file-upload">
              <table><tbody><tr class="odd">
                <td><a href="https://evil.example/malware.pdf">Download</a></td>
                <td>12 KB</td>
              </tr></tbody></table>
            </td>
          </tr>
          <tr>
            <td class="views-field-field-category">Dean</td>
            <td class="views-field-body"><p>Relative PDF link test</p></td>
            <td class="views-field-field-file-upload">
              <a href="/sites/default/files/test.pdf">Download</a>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    """
    source = PecNoticesSource()
    items = source.parse(html, source.official_url)

    assert len(items) == 2
    assert items[0].official_url == source.official_url
    assert items[1].official_url == "https://pec.ac.in/sites/default/files/test.pdf"
