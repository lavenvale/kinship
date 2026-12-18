"""
Synchronize obligations and atomically record reviewed question or response changes.
"""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import TYPE_CHECKING

from kinship.storage.paths import data_root
from kinship.storage.serialization import CONVERTER

from kinship_questions.domain.models import PersonalQuestions, Progress, Question, Response
from kinship_questions.exceptions import QuestionError
from kinship_questions.storage.journal import append_records, atomic_write, locked
from kinship_questions.workflow.context import digest
from kinship_questions.workflow.followups import FOLLOWUP_PREFIX

if TYPE_CHECKING:
    from collections.abc import Sequence

from kinship_questions.storage.catalog import (
    PERSONAL_RESOURCE,
    read_catalog,
    read_personal,
    retain_definitions,
    source_catalog_path,
    validate_catalog,
)
from kinship_questions.workflow.privacy import (
    COURT_NEXT_STEP,
    COURT_PENDING,
    COURT_QUESTIONS,
    POLICE_LOCAL_COVERAGE,
    POLICE_SKIPPED,
    police_scope_reason,
)
from kinship_questions.workflow.state import Key, load_state
from kinship_questions.workflow.validation import validate_response

LOGGER = logging.getLogger(__name__)

__all__ = ["synchronize", "record_responses", "put_questions", "put_personal_questions"]


def synchronize(root: Path) -> Progress:
    """
    Insert pending records for every new person/question pair and preserve all prior work.

    Args:
        root (Path): Explicit editable repository or archive.

    Returns:
        Progress: Full current state after durable initialization or discovery.
    """
    archive = data_root(root)
    with locked(archive):
        state = load_state(archive)
        retain_definitions(archive, state.questions)
        questions = {question.id: question for question in state.questions}
        additions = []
        for person_id, question_id in state.pairs():
            if (person_id, question_id) not in state.latest:
                question = questions[question_id]
                restriction = police_scope_reason(state.context, person_id, question_id)
                case_question = question_id in COURT_QUESTIONS
                findings = (
                    COURT_PENDING
                    if case_question
                    else "No question-specific review has been recorded. Retained local context is available with show."
                )
                next_step = COURT_NEXT_STEP if case_question else question.criteria
                additions.append(
                    Response(
                        person_id,
                        question.id,
                        state.context.people[person_id].digest,
                        digest(CONVERTER.unstructure(question)),
                        "scope-limited" if restriction else "pending",
                        POLICE_SKIPPED if restriction else findings,
                        coverage=POLICE_LOCAL_COVERAGE if restriction else "",
                        rationale=restriction,
                        next_step="" if restriction else next_step,
                    )
                )
        append_records(archive, state.history, additions, "kinship-questions:sync")
    LOGGER.info(
        "Reconciled %d people against %d definitions and %d obligations",
        len(state.context.people),
        len(state.questions),
        len(state.pairs()),
    )
    return load_state(archive).progress()


def record_responses(root: Path, responses: Sequence[Response], actor: str) -> int:
    """
    Validate and commit a batch all-or-nothing, ignoring identical latest revisions.

    Args:
        root (Path): Explicit editable archive.
        responses (Sequence[Response]): Reviewed findings with current input fingerprints.
        actor (str): Explicit actual acting researcher.

    Returns:
        int: Newly committed revisions, zero for an identical retry.

    Raises:
        QuestionError: A batch repeats a pair or contains an invalid or stale response.
    """
    archive = data_root(root)
    with locked(archive):
        state = load_state(archive)
        questions = {question.id: question for question in state.questions}
        pairs = set(state.pairs())
        seen: set[Key] = set()
        changes: list[Response] = []
        for response in responses:
            key = (response.person_id, response.question_id)
            if key in seen or key not in pairs:
                raise QuestionError("Batch contains a duplicate pair or unassigned question")
            seen.add(key)
            validate_response(response, state.context, questions[response.question_id])
            if key not in state.latest or response != state.latest[key].response:
                expected = state.latest[key].sequence if key in state.latest else 0
                if response.expected_revision != expected:
                    raise QuestionError("Another response was committed; read its revision before revising this answer")
                changes.append(response)
        retain_definitions(archive, tuple(questions[item.question_id] for item in changes))
        return append_records(archive, state.history, changes, actor)


def put_questions(root: Path, additions: Sequence[Question]) -> int:
    """
    Add or revise obligations without removing previously asked questions.

    Args:
        root (Path): Explicit archive within the editable question-package workspace.
        additions (Sequence[Question]): New or revised questions; duplicate IDs are rejected.

    Returns:
        int: Number of inserted or changed definitions; affected answers become stale.

    Raises:
        QuestionError: Source ownership is absent, or definitions are invalid or repeated.
    """
    archive = data_root(root)
    path = source_catalog_path(archive)
    # One package owns definitions shared by archives. Serialize that writer
    # before the selected archive writer; retained snapshots stay with responses.
    with locked(path.parent), locked(archive):
        state = load_state(archive)
        if len({question.id for question in additions}) != len(additions):
            raise QuestionError("Question batch repeats an ID")
        if any(question.id in state.owners or question.id.startswith(FOLLOWUP_PREFIX) for question in additions):
            raise QuestionError("A person-specific ID cannot replace a shared question")
        merged = {question.id: question for question in read_catalog(archive)}
        changed = sum(merged.get(question.id) != question for question in additions)
        merged.update((question.id, question) for question in additions)
        validate_catalog(tuple(merged.values()))
        if changed:
            retain_definitions(archive, tuple(merged.values()))
            atomic_write(path, json.dumps(CONVERTER.unstructure(tuple(merged.values())), indent=2) + "\n")
    LOGGER.info("Changed %d common question definitions", changed)
    synchronize(archive)
    return changed


def put_personal_questions(root: Path, person_id: str, additions: Sequence[Question]) -> int:
    """
    Append or revise one person's additional questions with stable ownership.

    Args:
        root (Path): Explicit editable archive; a question-package checkout is unnecessary.
        person_id (str): Existing independent person receiving the questions.
        additions (Sequence[Question]): Reviewed definitions with globally unique IDs.

    Returns:
        int: Changed definitions, with new pending obligations durably synchronized.

    Raises:
        QuestionError: The person is absent, an ID belongs elsewhere or definitions are invalid.
    """
    archive = data_root(root)
    with locked(archive):
        state = load_state(archive)
        if person_id not in state.context.people:
            raise QuestionError("Person-specific questions require an existing independent person")
        validate_catalog(tuple(additions))
        if any(question.id.startswith(FOLLOWUP_PREFIX) for question in additions):
            raise QuestionError("Profile-follow-up IDs are reserved for generated questions")
        existing_ids = {question.id for question in state.questions}
        if any(question.id in existing_ids and state.owners.get(question.id) != person_id for question in additions):
            raise QuestionError("Question ID already belongs to the shared catalog or another person")

        # Keep every earlier question and its owner. Revisions change criteria,
        # never remove an obligation or turn it into another person's answer.
        groups = {group.person_id: group for group in read_personal(archive)}
        previous = groups.get(person_id)
        merged = {question.id: question for question in previous.questions} if previous else {}
        changed = sum(merged.get(question.id) != question for question in additions)
        merged.update((question.id, question) for question in additions)
        groups[person_id] = PersonalQuestions(person_id, tuple(merged.values()))
        if changed:
            retain_definitions(archive, tuple(merged.values()))
            atomic_write(archive / PERSONAL_RESOURCE, json.dumps(CONVERTER.unstructure(tuple(groups.values())), indent=2) + "\n")
    LOGGER.info("Changed %d person-specific definitions", changed)
    synchronize(archive)
    return changed
