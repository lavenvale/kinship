"""
Own parsed questionnaire options, editable-root requirements and JSON output.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from collections.abc import Callable


__all__ = ["Options", "emit", "root_for"]


class Options(argparse.Namespace):
    """
    Declare parsed command fields without loading graph or storage runtimes for help.
    """

    root: Path | None
    debug: bool
    handler: Callable[[Options], int]
    person: str | None
    question: str | None
    status: str | None
    details: bool
    limit: int
    offset: int
    input: Path
    actor: str
    reference: str
    detail: str
    kind: str
    output: Path | None
    check: bool
    follow_ups: bool
    related_person: str | None
    event_from: str | None
    event_through: str | None
    year: int | None
    checkpoints: Path | None


def emit(value: object) -> None:
    """
    Emit one complete JSON value and flush it before waiting for input.

    Args:
        value (object): JSON-compatible output.

    Returns:
        None: Writes machine-readable stdout, without diagnostic messages.
    """
    print(json.dumps(value, ensure_ascii=True, sort_keys=True), flush=True)


def root_for(options: Options, *, write: bool = False) -> Path:
    """
    Resolve bundled reads or require explicit ownership before any mutation.

    Args:
        options (Options): Parsed root selection.
        write (bool): Whether an explicit editable root is required.

    Returns:
        Path: Existing resolved archive.

    Raises:
        ValueError: A mutation lacks --root.
    """
    from kinship.storage.paths import bundled_root, data_root

    if write and options.root is None:
        raise ValueError("Writes require --root pointing at the existing editable archive")
    return data_root(options.root) if options.root is not None else bundled_root()
