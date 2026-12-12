"""Group reviewed duplicate identities without rewriting original records."""

from __future__ import annotations

import unicodedata
from collections import defaultdict
from itertools import combinations

from attrs import frozen

from kinship.analysis.history import date_window
from kinship.compiler.timeline import vital_event_kind
from kinship.domain.events import LifeEvent, Lifespan
from kinship.graph.inference import RECORDED_PARENTS, SUPPORTED
from kinship.graph.topology import RelationshipClaim, Topology

Interval = tuple[float, float]


@frozen
class IdentityAliasGroup:
    """
    One display identity and its preserved source-person identifiers.

    Attributes:
        canonical_id (str): Lexically first ID; stable across input order.
        person_ids (tuple[str, ...]): All original IDs, including the canonical ID.
        parents (tuple[str, ...]): Shared source-supported direct parent IDs.
        sources (tuple[str, ...]): Registered citations establishing those shared parents.
        premises (tuple[str, ...]): Exact selectors of the original parent claims.
    """

    canonical_id: str
    person_ids: tuple[str, ...]
    parents: tuple[str, ...]
    sources: tuple[str, ...]
    premises: tuple[str, ...]


def _name_key(name: str) -> str:
    """
    Normalize capitalization and whitespace without guessing name variants.

    Args:
        name (str): Reviewed display name.

    Returns:
        str: Normalized exact-name comparison key.
    """
    return unicodedata.normalize("NFC", " ".join(name.split()).casefold())


def _vital_intervals(
    person_id: str,
    timelines: dict[str, tuple[LifeEvent, ...]],
    lifespans: dict[str, Lifespan],
    sources: frozenset[str],
) -> dict[str, list[Interval]]:
    """
    Collect cited, explicitly stated vital dates only.

    Args:
        person_id (str): Original identity.
        timelines (dict[str, tuple[LifeEvent, ...]]): Original life observations.
        lifespans (dict[str, Lifespan]): Original lifespan bounds.
        sources (frozenset[str]): Admissible citations.

    Returns:
        dict[str, list[Interval]]: Claimed birth and death intervals; not a preferred date.
    """
    result: dict[str, list[Interval]] = {"birth": [], "death": []}
    if (life := lifespans.get(person_id)) is not None and life.sources and set(life.sources) <= sources:
        if not life.estimated_birth and (birth := life.endpoint("birth")) is not None:
            result["birth"].append((float(birth[0]), float(birth[1] + 1)))
        if not life.estimated_death and (death := life.endpoint("death")) is not None:
            result["death"].append((float(death[0]), float(death[1] + 1)))
    for event in timelines.get(person_id, ()):
        kind = vital_event_kind(event)
        if (
            kind is None
            or event.context_for
            or event.status not in {"recorded", "documented", "transcription-supported", "disputed"}
            or not event.sources
            or not set(event.sources) <= sources
        ):
            continue
        window = date_window(event.date)
        if window.kind in {"exact", "month", "year", "range"} and window.start is not None and window.end is not None:
            result[kind].append((window.start, window.end))
    return result


def _compatible_dates(claims: list[dict[str, list[Interval]]]) -> bool:
    """
    Reject a group with incompatible vital dates rather than discard evidence.

    Args:
        claims (list[dict[str, list[Interval]]]): Vital windows for all group members.

    Returns:
        bool: Whether birth and death dates can belong to one lifetime.
    """
    combined = {kind: [value for row in claims for value in row[kind]] for kind in ("birth", "death")}
    for dates in combined.values():
        if dates:
            latest_start = max(start for start, _ in dates)
            earliest_end = min(end for _, end in dates)
            if latest_start > earliest_end or (
                latest_start == earliest_end and any(start != end and end == earliest_end for start, end in dates)
            ):
                return False
    birth, death = combined["birth"], combined["death"]
    return not (birth and death and min(end for _, end in death) < max(start for start, _ in birth))


def normalize_duplicate_identities(
    topology: Topology,
    eligible: frozenset[str],
    sources: frozenset[str],
    timelines: dict[str, tuple[LifeEvent, ...]],
    lifespans: dict[str, Lifespan],
) -> tuple[IdentityAliasGroup, ...]:
    """
    Project exactly named identities that share a cited direct parent.

    Never traverse inferred or grandparent links for the premise. Keep each
    maximal same-name group separate if its candidate links do not resolve to
    one shared parent without competing parent sets, explicit interpersonal
    relationships, or contradictory vital evidence.

    Args:
        topology (Topology): Original reviewed graph, not mutated.
        eligible (frozenset[str]): Identities whose records are approved for the same audience.
        sources (frozenset[str]): Registered source identifiers.
        timelines (dict[str, tuple[LifeEvent, ...]]): Reviewed life observations.
        lifespans (dict[str, Lifespan]): Reviewed lifespan bounds.

    Returns:
        tuple[IdentityAliasGroup, ...]: Stable nonoverlapping alias groups preserving all evidence.
    """
    names = {person.id: _name_key(person.name) for person in topology.people if person.id in eligible}
    parents: dict[str, dict[str, list[RelationshipClaim]]] = defaultdict(lambda: defaultdict(list))
    disjoint: set[frozenset[str]] = set()
    children: dict[tuple[str, str], set[str]] = defaultdict(set)

    for claim in topology.relationships:
        edge = claim.relationship
        if edge.a != edge.b and edge.kind != "possible-same-person":
            disjoint.add(frozenset((edge.a, edge.b)))
        if (
            edge.kind not in RECORDED_PARENTS
            or edge.status not in SUPPORTED
            or not edge.sources
            or not set(edge.sources) <= sources
            or edge.a == edge.b
            or edge.a not in names
            or edge.b not in names
        ):
            continue
        parents[edge.b][edge.a].append(claim)
        children[(names[edge.b], edge.a)].add(edge.b)

    neighbors: dict[str, set[str]] = defaultdict(set)
    for group in children.values():
        for first, second in combinations(sorted(group), 2):
            neighbors[first].add(second)
            neighbors[second].add(first)

    seen: set[str] = set()
    result: list[IdentityAliasGroup] = []
    for seed in sorted(neighbors):
        if seed in seen:
            continue
        stack, component = [seed], {seed}
        while stack:
            for candidate in neighbors[stack.pop()] - component:
                component.add(candidate)
                stack.append(candidate)
        seen.update(component)
        members = tuple(sorted(component))
        common = set.intersection(*(set(parents[person]) for person in members))
        if not common or common & component:
            continue
        if any(
            not (parents[first].keys() <= parents[second].keys() or parents[second].keys() <= parents[first].keys())
            or frozenset((first, second)) in disjoint
            for first, second in combinations(members, 2)
        ):
            continue
        if not _compatible_dates([_vital_intervals(person, timelines, lifespans, sources) for person in members]):
            continue
        claims = [claim for person in members for parent in common for claim in parents[person][parent]]
        result.append(
            IdentityAliasGroup(
                members[0],
                members,
                tuple(sorted(common)),
                tuple(sorted({source for claim in claims for source in claim.relationship.sources})),
                tuple(sorted({claim.input for claim in claims})),
            )
        )
    return tuple(result)
