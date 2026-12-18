"""Plan missing parent and child research independently, without searching or writing."""

from __future__ import annotations

from collections import defaultdict
from datetime import date
from typing import TYPE_CHECKING, Literal, TypedDict

from attrs import frozen

from kinship_questions.workflow.context import digest
from kinship_questions.workflow.gap_extended import DirectedEvidence, reviewed_extended
from kinship_questions.workflow.privacy import POLICE_CUTOFF_YEAR, POLICE_QUESTIONS, police_scope_reason, possibly_underage

if TYPE_CHECKING:
    from kinship.graph.topology import Topology
    from kinship.research.periphery import PeripheralInputs

    from kinship_questions.domain.jurisdictions import JurisdictionIndex
    from kinship_questions.workflow.state import State

Gap = Literal["missing-parent", "missing-child"]
ACCEPTED_EVIDENCE = frozenset({"documented", "transcription-supported"})
ANCESTRAL = frozenset({"parent-child", "biological-parent-child"})
TARGET_QUESTIONS = {"missing-parent": ("family.father", "family.mother"), "missing-child": ("family.children",)}
PUBLIC_ACCESS = frozenset({"public-api", "public-file", "public-form"})


class PlannedSource(TypedDict):
    """Current scheduling disposition of one catalog source."""

    source_id: str
    access: str
    status: str
    cursor: str
    retry_on: str


class PlannedPortal(TypedDict):
    """A reviewed portal is a manual route, not executable code."""

    source_id: str
    authority: str
    url: str
    access: str
    limits: str
    status: str
    cursor: str
    retry_on: str


class PlannedRecord(TypedDict):
    """One source-discovery obligation at an applicable custody level."""

    place_id: str
    record_type: str
    sources: list[PlannedSource]
    portals: list[PlannedPortal]
    executable_adapter_available: bool
    source_discovery_required: bool


class GapJob(TypedDict):
    """One independently reviewable ancestry or descendant gap."""

    person_id: str
    gap: Gap
    archive_scope: Literal["core", "reviewed-extended"]
    evidence_sources: tuple[str, ...]
    context_digest: str
    event_year: int | None
    confirmed_parent_count: int
    priority_question_ids: tuple[str, ...]
    question_ids: list[str]
    place_candidates: dict[str, tuple[str, ...]]
    place_review_required: bool
    jurisdiction_checks: list[PlannedRecord]


@frozen
class SourceCheckpoint:
    """Keep a source-local cursor and access disposition outside the published archive."""

    person_id: str
    gap: Gap
    context_digest: str
    place_id: str
    record_type: str
    source_id: str
    status: Literal["partial", "done", "blocked"]
    cursor: str = ""
    retry_on: str = ""
    event_year: int | None = None

    def key(self) -> tuple[str, str, str, str, str, str, int | None]:
        """
        Use the entire evidence and search scope to identify one continuation.

        Returns:
            tuple[str, str, str, str, str, str, int | None]: Full checkpoint identity.
        """
        return self.person_id, self.gap, self.context_digest, self.place_id, self.record_type, self.source_id, self.event_year


def _core_claims(topology: Topology) -> set[DirectedEvidence]:
    """Keep explicit, cited parentage and retain each directed source once."""
    return {
        (relation.a, relation.b, relation.kind, source)
        for claim in topology.relationships
        for relation in (claim.relationship,)
        if relation.status in ACCEPTED_EVIDENCE and relation.kind in ANCESTRAL | {"adoptive-parent-child"}
        for source in relation.sources
    }


def _disposition(checkpoint: SourceCheckpoint | None, today: date, *, blocked: bool, ready: str = "ready") -> tuple[str, str, str]:
    """
    Keep source policy, hold and resume status independent from any completed research result.

    Args:
        checkpoint (SourceCheckpoint | None): Previous source-local attempt.
        today (date): Effective planning date.
        blocked (bool): Current catalog restriction supersedes saved progress.
        ready (str): Ready label for this type of route.

    Returns:
        tuple[str, str, str]: Status, exposed cursor if resumable, and hold date.
    """
    retry_on = checkpoint.retry_on if checkpoint else ""
    if blocked:
        return "access-review", "", retry_on
    if retry_on and date.fromisoformat(retry_on) > today:
        return "cooldown", "", retry_on
    if checkpoint and checkpoint.status == "blocked" and not retry_on:
        return "access-review", "", retry_on
    if checkpoint and checkpoint.status == "done":
        return "checked", "", retry_on
    if checkpoint and (checkpoint.status == "partial" or checkpoint.cursor):
        return ("manual-resume" if ready == "manual-review" else "resume"), checkpoint.cursor, retry_on
    return ready, "", retry_on


def gap_jobs(
    topology: Topology,
    state: State,
    jurisdictions: JurisdictionIndex,
    checkpoints: tuple[SourceCheckpoint, ...] = (),
    *,
    today: date,
    year: int | None = None,
    extended: PeripheralInputs | None = None,
) -> list[GapJob]:
    """
    Return read-only gap jobs with scope-qualified evidence and source-level continuation.

    Args:
        topology (Topology): Current core graph.
        state (State): Current questionnaire context and canonical obligations.
        jurisdictions (JurisdictionIndex): Reviewed record routes and adapters.
        checkpoints (tuple[SourceCheckpoint, ...]): Read-only source-local progress and holds.
        today (date): Date checked for source retry eligibility.
        year (int | None): Documented event year, or None to preserve date uncertainty.
        extended (PeripheralInputs | None): Current reviewed historical Extended register.

    Returns:
        list[GapJob]: Independent eligible gap jobs in stable identifier and gap order.

    Raises:
        ValueError: A checkpoint is duplicated or has invalid dating.
    """
    core = {identity.id for identity in topology.people}
    eligible_core = {
        person_id
        for person_id in core
        if state.context.people[person_id].profile.search_allowed and not possibly_underage(state.context.people[person_id], today)
    }
    eligible_extended, extra_claims = reviewed_extended(topology, state, extended, today) if extended is not None else (set(), set())
    eligible = eligible_core | eligible_extended
    cross_evidence: dict[str, list[tuple[DirectedEvidence, str]]] = defaultdict(list)
    for claim in sorted(extra_claims):
        parent, child, _, _ = claim
        cross_evidence[parent].append((claim, state.context.people[child].digest))
        cross_evidence[child].append((claim, state.context.people[parent].digest))
    parents: dict[str, set[str]] = defaultdict(set)
    has_child: set[str] = set()
    evidence: dict[str, set[str]] = defaultdict(set)
    # Scan each immutable identity once. Graph cycles neither repeat work nor cap reach.
    for parent, child, kind, source in _core_claims(topology) | extra_claims:
        if kind in ANCESTRAL:
            parents[child].add(parent)
        has_child.add(parent)
        if {parent, child} <= eligible:
            evidence[parent].add(source)
            evidence[child].add(source)
    saved: dict[tuple[str, str, str, str, str, str, int | None], SourceCheckpoint] = {}
    for checkpoint in checkpoints:
        key = checkpoint.key()
        if checkpoint.event_year is not None and not 1 <= checkpoint.event_year <= 9999:
            raise ValueError("Use a source checkpoint event year from 1 to 9999")
        if key in saved:
            raise ValueError("Duplicate source checkpoint")
        if checkpoint.retry_on and date.fromisoformat(checkpoint.retry_on).isoformat() != checkpoint.retry_on:
            raise ValueError("Source retry_on must be YYYY-MM-DD")
        saved[key] = checkpoint

    questions: dict[str, list[str]] = defaultdict(list)
    for person_id, question_id in state.pairs():
        if not police_scope_reason(state.context, person_id, question_id) and (
            question_id not in POLICE_QUESTIONS or year is None or year < POLICE_CUTOFF_YEAR
        ):
            questions[person_id].append(question_id)

    jobs: list[GapJob] = []
    for person_id in sorted(eligible):
        person = state.context.people[person_id]
        context_digest = digest([person.digest, cross_evidence[person_id]]) if cross_evidence[person_id] else person.digest
        if person_id in eligible_extended:
            # Do not mutate or expand the separate peripheral PDF journal.
            questions[person_id] = [
                q.id
                for q in state.questions
                if state.owners.get(q.id, person_id) == person_id
                and not police_scope_reason(state.context, person_id, q.id)
                and (q.id not in POLICE_QUESTIONS or year is None or year < POLICE_CUTOFF_YEAR)
            ]
            evidence[person_id].update(person.profile.sources)
        gaps: list[Gap] = []
        if len(parents[person_id]) < 2:
            gaps.append("missing-parent")
        if person_id not in has_child:
            gaps.append("missing-child")
        if not gaps:
            continue
        places: dict[str, tuple[str, ...]] = {name: jurisdictions.candidates(name, year) for name in sorted(set(person.profile.places))}
        # Do not treat a same-name place or unknown historical boundary as a reviewed match.
        checks = {
            (check.place, check.record): check
            for candidates in places.values()
            if len(candidates) == 1
            for check in jurisdictions.plan(candidates[0], year)
        }
        for gap in gaps:
            records: list[PlannedRecord] = []
            for (place_id, record_type), record_check in sorted(checks.items()):
                sources: list[PlannedSource] = []
                portals: list[PlannedPortal] = []
                executable = False
                for source_id in record_check.adapters:
                    adapter = jurisdictions.scripts[source_id]
                    key = person_id, gap, context_digest, place_id, record_type, source_id, year
                    source_status, cursor, retry_on = _disposition(saved.get(key), today, blocked=adapter.access not in PUBLIC_ACCESS)
                    executable |= adapter.module is not None and source_status in {"ready", "resume"}
                    sources.append(
                        {
                            "source_id": source_id,
                            "access": adapter.access,
                            "status": source_status,
                            "cursor": cursor,
                            "retry_on": retry_on,
                        }
                    )
                for portal in record_check.portals:
                    source_id = f"portal:{portal.id}"
                    key = person_id, gap, context_digest, place_id, record_type, source_id, year
                    source_status, cursor, retry_on = _disposition(
                        saved.get(key),
                        today,
                        blocked=portal.status != "available" or portal.access == "restricted-request",
                        ready="manual-review",
                    )
                    portals.append(
                        {
                            "source_id": source_id,
                            "authority": portal.authority,
                            "url": portal.url,
                            "access": portal.access,
                            "limits": portal.limits,
                            "status": source_status,
                            "cursor": cursor,
                            "retry_on": retry_on,
                        }
                    )
                records.append(
                    {
                        "place_id": place_id,
                        "record_type": record_type,
                        "sources": sources,
                        "portals": portals,
                        "executable_adapter_available": executable,
                        "source_discovery_required": not sources and not portals,
                    }
                )
            jobs.append(
                {
                    "person_id": person_id,
                    "gap": gap,
                    "archive_scope": "reviewed-extended" if person_id in eligible_extended else "core",
                    "evidence_sources": tuple(sorted(evidence[person_id])),
                    "context_digest": context_digest,
                    "event_year": year,
                    "confirmed_parent_count": len(parents[person_id]),
                    "priority_question_ids": tuple(key for key in TARGET_QUESTIONS[gap] if key in questions[person_id]),
                    "question_ids": questions[person_id],
                    "place_candidates": places,
                    "place_review_required": not places or any(len(matches) != 1 for matches in places.values()),
                    "jurisdiction_checks": records,
                }
            )
    return jobs
