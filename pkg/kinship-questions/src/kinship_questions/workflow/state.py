"""
Reconcile source context and response history into complete questionnaire coverage.
"""

from __future__ import annotations

from collections import Counter
from pathlib import Path
from typing import TYPE_CHECKING

from attrs import field, frozen
from kinship.storage.schema import Codec
from kinship.storage.serialization import CONVERTER

from kinship_questions.domain.models import RESOLVED, Progress, Question, Record
from kinship_questions.exceptions import QuestionError
from kinship_questions.storage.journal import read_journal
from kinship_questions.workflow.birth import BIRTH_QUESTION
from kinship_questions.workflow.context import Context, digest, evidence_digest, load_context
from kinship_questions.workflow.followups import FOLLOWUP_PREFIX, profile_followup, profile_followups
from kinship_questions.workflow.pdfs import PDF_QUESTION
from kinship_questions.workflow.privacy import COURT_QUESTIONS, POLICE_QUESTIONS, police_scope_reason, standard_research

if TYPE_CHECKING:
    pass

from kinship_questions.storage.catalog import read_catalog, read_personal, validate_catalog
from kinship_questions.workflow.validation import validate_response

__all__ = ["Key", "State", "load_state"]

Key = tuple[str, str]


@frozen
class State:
    """
    Bind a current graph and catalog to the retained recovery journal.

    Attributes:
        context (Context): Complete graph observations.
        questions (tuple[Question, ...]): Shared definitions followed by person-specific definitions.
        history (tuple[Record, ...]): All durable response revisions.
        latest (dict[Key, Record]): Most recent revision for every historical pair.
        current (frozenset[Key]): Pairs whose context, question and cited bytes still agree.
        owners (dict[str, str]): Person-specific question IDs mapped to their sole subject.
    """

    context: Context
    questions: tuple[Question, ...]
    history: tuple[Record, ...]
    latest: dict[Key, Record]
    current: frozenset[Key]
    owners: dict[str, str] = field(factory=dict)

    def pairs(self) -> tuple[Key, ...]:
        """
        Return the complete matrix, including isolated and restricted people.

        Returns:
            tuple[Key, ...]: Full shared matrix and personal additions in stable traversal order.
        """
        return tuple(
            (person, question.id)
            for person in self.context.people
            for question in self.questions
            if self.owners.get(question.id, person) == person
            and (
                person not in self.context.peripheral
                or question.id == PDF_QUESTION
                or question.id in POLICE_QUESTIONS
                or self.owners.get(question.id) == person
            )
        )

    def research_pairs(self) -> tuple[Key, ...]:
        """Return only work that may be presented to an ordinary researcher."""
        eligible = {person_id for person_id, person in self.context.people.items() if standard_research(person)}
        return tuple(key for key in self.pairs() if key[0] in eligible and not police_scope_reason(self.context, *key))

    def unresolved(self, *, research_only: bool = False) -> tuple[Key, ...]:
        """
        Rotate unfinished work by last committed revision to avoid starving nodes.

        Args:
            research_only (bool): Omit subjects outside the ordinary research scope.

        Returns:
            tuple[Key, ...]: All missing, stale or unfinished pairs, oldest updates first.
        """
        active = (
            tuple(key for key in self.research_pairs() if key[1] not in COURT_QUESTIONS) if research_only else self.pairs()
        )
        pairs = [key for key in active if key not in self.current or self.latest[key].response.status not in RESOLVED]
        return tuple(sorted(pairs, key=lambda key: self.latest[key].sequence if key in self.latest else 0))

    def progress(self, *, follow_ups_only: bool = False) -> Progress:
        """
        Count full-graph completion or the explicit profile-follow-up subsection.

        Args:
            follow_ups_only (bool): Count only generated profile-level gates when true.

        Returns:
            Progress: Current counts with dead ends and scope limits separated.
        """
        counts: Counter[str] = Counter()
        pairs = self.pairs()
        if follow_ups_only:
            pairs = tuple(key for key in pairs if key[1].startswith(FOLLOWUP_PREFIX))
        for key in pairs:
            if key not in self.latest:
                counts["missing"] += 1
            elif key not in self.current:
                counts["stale"] += 1
            else:
                counts[self.latest[key].response.status] += 1
        resolved = sum(counts[status] for status in RESOLVED)
        total = len(pairs)
        return Progress(
            len({key[0] for key in pairs}) if follow_ups_only else len(self.context.people),
            total if follow_ups_only else len(self.questions),
            total,
            resolved,
            total - resolved,
            counts["stale"],
            dict(sorted(counts.items())),
            len(self.history),
            total == resolved,
        )


def load_state(root: Path) -> State:
    """
    Recompute coverage from authoritative current inputs without performing writes.

    Args:
        root (Path): Existing archive or repository.

    Returns:
        State: Complete coverage and stale classifications.

    Raises:
        QuestionError: Initialization is missing, catalog obligations were removed or current records are invalid.
    """
    context = load_context(root)
    common = read_catalog(context.root)
    personal = read_personal(context.root)
    if any(group.person_id not in context.people for group in personal):
        raise QuestionError("Person-specific questions require an existing independent person")
    questions = common + tuple(question for group in personal for question in group.questions)
    if any(question.id.startswith(FOLLOWUP_PREFIX) for question in questions):
        raise QuestionError("Profile-follow-up IDs are reserved for generated questions")
    owners = {question.id: group.person_id for group in personal for question in group.questions}
    history = read_journal(context.root)
    projected = profile_followups(context)
    retained: dict[str, Question] = {}
    for row in history:
        question_id = row.response.question_id
        if question_id.startswith(FOLLOWUP_PREFIX):
            person_id = row.response.person_id
            if question_id in owners and owners[question_id] != person_id:
                raise QuestionError("Previously asked questions cannot be reassigned to another person")
            owners[question_id] = person_id
    historical_definitions: set[str] = set()
    for identity, question_id in {(row.response.question_digest, row.response.question_id) for row in history}:
        snapshot = context.root / "research/questions/definitions" / f"{identity}.json"
        if len(identity) != 64 or any(character not in "0123456789abcdef" for character in identity) or not snapshot.is_file():
            raise QuestionError("A progress record has no retained question definition")
        definition = Codec(Question).read(snapshot)
        if definition.id != question_id or digest(CONVERTER.unstructure(definition)) != identity:
            raise QuestionError("A retained question definition does not match its recorded digest")
        if question_id == BIRTH_QUESTION and definition.scope == "historical":
            historical_definitions.add(identity)
        if question_id.startswith(FOLLOWUP_PREFIX):
            expected = profile_followup(owners[question_id], definition.prompt)
            if expected.id != question_id or definition.scope != "historical":
                raise QuestionError("A retained profile follow-up has an invalid owner, instruction or scope")
            # Keep a committed lead even when edited out of the public profile.
            # Rebuild its current policy instead of letting an old snapshot weaken it.
            retained[question_id] = expected
    for question_id, (person_id, question) in projected.items():
        if question_id in owners and owners[question_id] != person_id:
            raise QuestionError("A retained profile follow-up cannot change owners")
        owners[question_id] = person_id
        retained[question_id] = question
    questions += tuple(retained[key] for key in sorted(retained))
    validate_catalog(questions)
    by_id = {question.id: question for question in questions}
    if any(record.response.question_id not in by_id for record in history):
        raise QuestionError("Previously asked questions cannot be silently removed from the catalog")
    if any(owners.get(record.response.question_id, record.response.person_id) != record.response.person_id for record in history):
        raise QuestionError("Previously asked questions cannot be reassigned to another person")
    latest = {(record.response.person_id, record.response.question_id): record for record in history}
    current: set[Key] = set()
    source_cache: dict[str, str | None] = {}
    for key, record in latest.items():
        person_id, question_id = key
        if person_id not in context.people:
            continue
        response = record.response
        question = by_id[question_id]
        person = context.people[person_id]
        # Only a current, unchanged privacy disposition survives the expanded birth-search criteria.
        # It certifies no research, and changed scope, profile evidence or permission still reopens it.
        unchanged_birth_scope = (
            question_id == BIRTH_QUESTION
            and question.scope == "historical"
            and response.status == "scope-limited"
            and len(response.evidence) == 1
            and response.evidence[0].reference.startswith("research/people.json#/")
            and not person.profile.search_allowed
            and response.rationale == person.profile.reason
            and response.question_digest in historical_definitions
        )
        if not unchanged_birth_scope and (
            response.context_digest != person.digest or response.question_digest != digest(CONVERTER.unstructure(question))
        ):
            continue
        if question_id in POLICE_QUESTIONS:
            restriction = police_scope_reason(context, person_id, question_id)
            if response.status == "scope-limited" and restriction != response.rationale:
                continue
            if restriction and response.status not in {"scope-limited", "pending"}:
                continue
        validate_response(response, context, question, current=False)
        for evidence in response.evidence:
            if evidence.reference not in source_cache:
                try:
                    source_cache[evidence.reference] = evidence_digest(context.root, evidence.reference)
                except (OSError, QuestionError):
                    source_cache[evidence.reference] = None
        if all(source_cache[item.reference] == item.sha256 for item in response.evidence):
            current.add(key)
    return State(context, questions, history, latest, frozenset(current), owners)
