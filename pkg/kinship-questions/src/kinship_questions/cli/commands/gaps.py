"""Expose the read-only ancestry gap planner on the questionnaire CLI."""

from __future__ import annotations

from datetime import date
from pathlib import Path
from typing import TYPE_CHECKING

from kinship_questions.cli.options import emit, root_for

if TYPE_CHECKING:
    import argparse

    from kinship_questions.cli.options import Options


def gap_plan_command(options: Options) -> int:
    """
    Print distinct parent and child jobs without changing the archive or calling a source.

    Args:
        options (Options): Archive, optional event-year and checkpoint selectors.

    Returns:
        int: Zero after emitting the offline plan.

    Raises:
        ValueError: The supplied event year falls outside the supported calendar range.
    """
    from kinship.graph.topology import load_topology
    from kinship.research.periphery import PeripheralInputs
    from kinship.storage.schema import Codec

    from kinship_questions.domain.jurisdictions import compile_registry, load_registry
    from kinship_questions.workflow.gaps import SourceCheckpoint, gap_jobs
    from kinship_questions.workflow.state import load_state

    if options.year is not None and not 1 <= options.year <= 9999:
        raise ValueError("Use an event year from 1 to 9999")
    state = load_state(root_for(options))
    topology = load_topology(state.context.root)
    checkpoints = Codec(tuple[SourceCheckpoint, ...]).read(options.checkpoints) if options.checkpoints else ()
    extended_path = state.context.root / "research/extended-tree.json"
    extended = Codec(PeripheralInputs).read(extended_path) if extended_path.is_file() else None
    jobs = gap_jobs(
        topology, state, compile_registry(load_registry()), checkpoints, today=date.today(), year=options.year, extended=extended
    )
    emit({"jobs": jobs, "network_access": False, "records_written": False})
    return 0


def register_gap_parser(commands: argparse._SubParsersAction[argparse.ArgumentParser]) -> None:
    """
    Register the planner and optional external checkpoint input.

    Args:
        commands (argparse._SubParsersAction[argparse.ArgumentParser]): Questionnaire command registry.

    Returns:
        None: The read-only command is registered.
    """
    gaps = commands.add_parser("gap-plan", help="Plan independent missing-parent and missing-child work offline")
    gaps.add_argument("--year", type=int, help="Optional known event year for jurisdiction boundaries")
    gaps.add_argument("--checkpoints", type=Path, help="Read a private JSON array of source checkpoints without changing it")
    gaps.set_defaults(handler=gap_plan_command)
