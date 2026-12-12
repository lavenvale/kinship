"""
Compose questionnaire command groups without importing their research runtimes.
"""

from __future__ import annotations

import argparse
from pathlib import Path
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    pass

from kinship_questions.cli.commands.catalog import (
    catalog_command,
    catalog_history_command,
    catalog_put_command,
    jurisdiction_plan_command,
    schema_command,
)
from kinship_questions.cli.commands.evidence import evidence_command, record_command
from kinship_questions.cli.commands.gaps import register_gap_parser
from kinship_questions.cli.commands.marriage import marriage_command
from kinship_questions.cli.commands.private import private_plan_command
from kinship_questions.cli.commands.progress import history_command, list_command, seed_command, show_command, status_command, sync_command
from kinship_questions.cli.commands.revisit import revisit_command
from kinship_questions.cli.commands.run import run_command

__all__ = ["add_filters", "build_parser"]


def add_filters(parser: argparse.ArgumentParser) -> None:
    """
    Register shared read-only selectors and bounded pagination once per command.

    Args:
        parser (argparse.ArgumentParser): Owned leaf parser.

    Returns:
        None: Adds arguments without loading research or storage.
    """
    parser.add_argument("--person")
    parser.add_argument("--question")
    parser.add_argument("--limit", type=int, default=25)
    parser.add_argument("--offset", type=int, default=0)


def build_parser() -> argparse.ArgumentParser:
    """
    Compose required command groups with typed leaf handlers and lazy runtime imports.

    Returns:
        argparse.ArgumentParser: Fresh standalone parser with no filesystem effects.
    """
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, help="Existing editable Kinship checkout or archive; required for writes")
    parser.add_argument("--debug", action="store_true", help="Enable diagnostic audit logging on stderr")
    commands = parser.add_subparsers(required=True)
    commands.add_parser("sync", help="Insert missing person/question pairs and preserve earlier progress").set_defaults(
        handler=sync_command
    )
    commands.add_parser("seed", help="Import retained names, scope and next steps; leave historical gaps open").set_defaults(
        handler=seed_command
    )
    commands.add_parser("status", help="Report full current coverage").set_defaults(handler=status_command, check=False)
    commands.add_parser("check", help="Exit 1 unless all current obligations are resolved").set_defaults(handler=status_command, check=True)
    commands.add_parser("validate", help="Validate stored contracts; unfinished research is allowed").set_defaults(
        handler=status_command, check=False
    )
    listing = commands.add_parser("list", help="Page or filter obligations without changing the full completion gate")
    listing.set_defaults(handler=list_command)
    add_filters(listing)
    listing.add_argument("--follow-ups", action="store_true", help="Show only profile follow-ups; keep full progress")
    listing.add_argument("--details", action="store_true", help="Include review context and current response templates for this page")
    listing.add_argument(
        "--status", choices=["missing", "stale", "pending", "partial", "blocked", "answered", "dead-end", "not-applicable", "scope-limited"]
    )
    register_gap_parser(commands)
    private = commands.add_parser("private-plan", help="List scoped questions for a privately confirmed adult; never writes")
    private.add_argument("--person", required=True)
    private.add_argument("--question")
    private.add_argument("--related-person", help="Existing ID of an explicitly proposed living participant")
    private.add_argument("--event-from", help="Earliest possible date of the historical event in YYYY-MM-DD")
    private.add_argument("--event-through", help="Latest possible date of the historical event in YYYY-MM-DD")
    private.set_defaults(handler=private_plan_command)
    marriages = commands.add_parser("marriages", help="List required couple-level public marriage-record searches")
    marriages.add_argument("--check", action="store_true", help="Exit 1 until all couples have a bounded disposition")
    marriages.set_defaults(handler=marriage_command)
    revisit = commands.add_parser("revisit", help="Inspect stale causes and export unchanged restrictions or untouched pending revisions")
    add_filters(revisit)
    revisit.add_argument("--output", type=Path, help="Create a new response batch for explicit review and record; never overwrites")
    revisit.set_defaults(handler=revisit_command)
    show = commands.add_parser("show", help="Show one question, local evidence and a response template")
    show.add_argument("--person", required=True)
    show.add_argument("--question", required=True)
    show.set_defaults(handler=show_command)
    commands.add_parser("next", help="Show the oldest unresolved question").set_defaults(handler=show_command, person=None, question=None)
    record = commands.add_parser("record", help="Insert an atomic batch of reviewed findings")
    record.add_argument("--input", type=Path, required=True)
    record.add_argument("--actor", required=True)
    record.set_defaults(handler=record_command)
    evidence = commands.add_parser("evidence", help="Fingerprint a registered source or archive-local file")
    evidence.add_argument("--reference", required=True)
    evidence.add_argument("--detail", required=True)
    evidence.set_defaults(handler=evidence_command)
    history = commands.add_parser("history", help="Read prior progress and answer revisions")
    add_filters(history)
    history.set_defaults(handler=history_command)
    catalog = commands.add_parser("catalog", help="Read or extend shared and person-specific questions")
    catalog_commands = catalog.add_subparsers(required=True)
    catalog_list = catalog_commands.add_parser("list", help="Read shared definitions, or personal additions with --person")
    catalog_list.add_argument("--person", help="Read only this person's additional questions")
    catalog_list.set_defaults(handler=catalog_command)
    catalog_history = catalog_commands.add_parser("history", help="Read retained prompts and acceptance criteria")
    catalog_history.add_argument("--question")
    catalog_history.add_argument("--limit", type=int, default=25)
    catalog_history.add_argument("--offset", type=int, default=0)
    catalog_history.set_defaults(handler=catalog_history_command)
    catalog_put = catalog_commands.add_parser("put", help="Add or revise questions without removing earlier obligations")
    catalog_put.add_argument("--input", type=Path, required=True)
    catalog_put.add_argument("--person", help="Assign additional questions only to this person; shared obligations remain")
    catalog_put.set_defaults(handler=catalog_put_command)
    jurisdictions = commands.add_parser("jurisdiction-plan", help="Compile an explicit historical jurisdiction and record checklist")
    jurisdictions.add_argument("--place", dest="reference", required=True, help="Reviewed jurisdiction ID")
    jurisdictions.add_argument("--year", type=int, help="Known event year; omit to keep date uncertainty")
    jurisdictions.set_defaults(handler=jurisdiction_plan_command)
    schema = commands.add_parser("schema", help="Generate or check a model-derived schema")
    schema.add_argument("--kind", choices=["catalog", "personal", "responses", "record", "jurisdictions"], required=True)
    schema.add_argument("--output", type=Path)
    schema.add_argument("--check", action="store_true")
    schema.set_defaults(handler=schema_command)
    run = commands.add_parser("run", help="Block for responses until every person and question is resolved")
    run.add_argument("--actor", required=True)
    run.add_argument("--follow-ups", action="store_true", help="Work profile follow-ups first; the full completion gate still applies")
    run.set_defaults(handler=run_command)
    return parser
