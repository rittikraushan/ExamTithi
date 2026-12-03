"""Command-line interface for ExamTithi."""

from __future__ import annotations

import argparse
from collections.abc import Sequence

from examtithi import __version__


def build_parser() -> argparse.ArgumentParser:
    """Create the root CLI argument parser."""
    parser = argparse.ArgumentParser(
        prog="examtithi",
        description="ExamTithi notice watcher and extraction CLI.",
    )
    parser.add_argument(
        "-V",
        "--version",
        action="version",
        version=f"%(prog)s {__version__}",
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    """Run the ExamTithi CLI and return an exit status code."""
    parser = build_parser()
    parser.parse_args(argv)
    parser.print_help()
    return 0
