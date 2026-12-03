"""Tests for the ExamTithi CLI entry point."""

from __future__ import annotations

import subprocess
import sys

import pytest

from examtithi import __version__
from examtithi.cli import main


def test_cli_version_flag(capsys: pytest.CaptureFixture[str]) -> None:
    with pytest.raises(SystemExit) as exc_info:
        main(["--version"])
    assert exc_info.value.code == 0
    captured = capsys.readouterr()
    assert captured.out.strip() == f"examtithi {__version__}"


def test_python_module_version() -> None:
    result = subprocess.run(
        [sys.executable, "-m", "examtithi", "--version"],
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 0
    assert result.stdout.strip() == f"examtithi {__version__}"


def test_cli_no_args_prints_help(capsys: pytest.CaptureFixture[str]) -> None:
    exit_code = main([])
    assert exit_code == 0
    captured = capsys.readouterr()
    assert "examtithi" in captured.out
    assert "--version" in captured.out
