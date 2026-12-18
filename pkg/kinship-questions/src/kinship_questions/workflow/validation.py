"""
Validate response evidence, research scope and current input fingerprints.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from kinship.storage.serialization import CONVERTER

from kinship_questions.domain.models import RESOLVED, Question, Response
from kinship_questions.exceptions import QuestionError
from kinship_questions.workflow.birth import BIRTH_QUESTION, validate_birth_coverage
from kinship_questions.workflow.context import Context, digest, evidence_digest
from kinship_questions.workflow.pdfs import PDF_QUESTION, validate_pdf_coverage
from kinship_questions.workflow.privacy import (
    COURT_NEXT_STEP,
    COURT_PENDING,
    COURT_QUESTIONS,
    POLICE_LOCAL_COVERAGE,
    POLICE_QUESTIONS,
    POLICE_SCOPE_REASON,
    POLICE_SKIPPED,
    police_scope_reason,
    standard_research,
)

if TYPE_CHECKING:
    pass

__all__ = ["validate_response"]


def validate_response(response: Response, context: Context, question: Question, *, current: bool = True) -> None:
    """
    Enforce outcome criteria and optional freshness without claiming evidence is true.

    Args:
        response (Response): Typed finding being checked.
        context (Context): Current owning graph and research scope.
        question (Question): The declared common obligation.
        current (bool): Whether to reject mismatched context, question and source digests.

    Returns:
        None: Completes only for structurally adequate evidence and scope.

    Raises:
        QuestionError: References, freshness, scope or required evidence fields are invalid.
    """
    person = context.people.get(response.person_id)
    if person is None or response.question_id != question.id:
        raise QuestionError("Response person or question is not in the active matrix")
    if not response.findings.strip():
        raise QuestionError("Every response requires question-specific findings")
    if current and (response.context_digest != person.digest or response.question_digest != digest(CONVERTER.unstructure(question))):
        raise QuestionError("Stale response: read the current question and person context again")

    # Privacy restrictions are input policy, never overridden by a completion goal.
    restricted = not person.profile.search_allowed and question.scope == "historical"
    if restricted and response.status not in {"pending", "blocked", "scope-limited"}:
        raise QuestionError("Historical research is outside this person's recorded scope")
    if current and not standard_research(person) and response.status not in {"pending", "blocked", "scope-limited"}:
        raise QuestionError("Private adult research cannot be stored in the tracked questionnaire journal")
    police_restriction = police_scope_reason(context, response.person_id, question.id) if current else ""
    if question.id in COURT_QUESTIONS:
        marker = (response.status, response.findings, response.coverage, response.rationale, response.next_step)
        allowed = {
            ("pending", COURT_PENDING, "", "", COURT_NEXT_STEP),
            ("scope-limited", POLICE_SKIPPED, POLICE_LOCAL_COVERAGE, POLICE_SCOPE_REASON, ""),
        }
        if response.evidence or marker not in allowed:
            raise QuestionError("Court and incident findings belong only in private research notes")
    if police_restriction and response.status not in {"pending", "scope-limited"}:
        raise QuestionError("This historically restricted question is outside the person's recorded scope")
    if response.status == "scope-limited":
        reason = police_restriction or (person.profile.reason if restricted else "")
        if (current or question.id not in POLICE_QUESTIONS) and (not reason or response.rationale != reason):
            raise QuestionError("Scope-limited requires the exact existing restriction reason")
    local_police_scope = question.id in POLICE_QUESTIONS and response.status == "scope-limited"
    if response.status in RESOLVED and ((not response.evidence and not local_police_scope) or not response.coverage.strip()):
        raise QuestionError("Resolved responses require reviewed evidence and actual coverage")
    if response.status in {"dead-end", "not-applicable", "scope-limited"} and not response.rationale.strip():
        raise QuestionError("This disposition requires an explicit rationale")
    if response.status in {"pending", "partial", "blocked", "dead-end"} and not response.next_step.strip():
        raise QuestionError("Unfinished work and documented dead ends require a concrete next step")
    if question.id == BIRTH_QUESTION and response.status in RESOLVED and response.status != "scope-limited":
        validate_birth_coverage(response.coverage)
    if question.id == PDF_QUESTION and response.status in RESOLVED and response.status != "scope-limited":
        validate_pdf_coverage(response.coverage, response.status)
    references = [item.reference for item in response.evidence]
    if len(references) != len(set(references)):
        raise QuestionError("Duplicate evidence references in one response")
    for evidence in response.evidence:
        if not evidence.detail.strip():
            raise QuestionError("Evidence needs specific support or an observed limitation")
        if current and evidence.sha256 != evidence_digest(context.root, evidence.reference):
            raise QuestionError("Cited evidence changed; review the current source before recording")
