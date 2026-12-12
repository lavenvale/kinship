"""Plan through source-reviewed Extended links without a generation cap."""

from __future__ import annotations

import re
from datetime import date
from typing import TYPE_CHECKING

from kinship_questions.workflow.context import evidence_digest

if TYPE_CHECKING:
    from kinship.graph.topology import Topology
    from kinship.research.periphery import PeripheralInputs

    from kinship_questions.workflow.state import State

DirectedEvidence = tuple[str, str, str, str]


def reviewed_extended(topology: Topology, state: State, inputs: PeripheralInputs, today: date) -> tuple[set[str], set[DirectedEvidence]]:
    """
    Admit only source-reviewed Extended adults and independently sourced directional edges.

    Args:
        topology (Topology): Validated Whole tree identities.
        state (State): Fingerprinted current questionnaire context.
        inputs (PeripheralInputs): Current reviewed Extended register.
        today (date): Effective planning date.

    Returns:
        tuple[set[str], set[DirectedEvidence]]: Admitted Extended IDs and deduplicated directional claims.
    """
    core = {person.id for person in topology.people}
    branches = {person.branch for person in topology.people}
    seen: set[str] = set()
    eligible: set[str] = set()
    sources: set[str] = set()

    def verify(source: str) -> None:
        if not re.fullmatch(r"S[0-9]+", source):
            raise ValueError("Extended research requires a registered source")
        if source not in sources:
            evidence_digest(state.context.root, source)
            sources.add(source)

    for row in inputs.people:
        if (
            row.id in seen
            or row.id in core
            or row.id not in state.context.peripheral
            or re.fullmatch(r"[a-z0-9][a-z0-9-]*", row.id) is None
            or not row.name.strip()
            or row.branch not in branches
            or not row.locator.strip()
            or not 1 <= row.deceased_by_year <= today.year
            or (row.death_year is not None and not 1 <= row.death_year <= row.deceased_by_year)
            or (row.birth_year is not None and not 1 <= row.birth_year <= (row.death_year or row.deceased_by_year))
        ):
            raise ValueError("Invalid reviewed Extended identity")
        verify(row.source)
        seen.add(row.id)
        profile = state.context.people[row.id].profile
        # A deceased-by ceiling does not establish age at death. Year-only dates
        # must prove adulthood even in the least favorable birthday ordering.
        if profile.search_allowed and row.birth_year is not None and row.death_year is not None and row.death_year - row.birth_year >= 19:
            eligible.add(row.id)

    known = core | seen
    approved = core | eligible
    links: set[DirectedEvidence] = set()
    for link in inputs.links:
        if link.a == link.b or not {link.a, link.b} <= known or {link.a, link.b} <= core or not link.locator.strip():
            raise ValueError("Invalid reviewed Extended relationship")
        verify(link.source)
        if link.kind == "parent-child" and link.status in {"documented", "transcription-supported"} and {link.a, link.b} <= approved:
            links.add((link.a, link.b, link.kind, link.source))
    return eligible, links
