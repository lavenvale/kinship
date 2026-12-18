"""
Import retained names, scope and next steps without inventing historical findings.
"""

from __future__ import annotations

import json
from importlib.resources import files
from pathlib import Path
from typing import TYPE_CHECKING

from kinship.storage.paths import data_root
from kinship.storage.schema import Codec
from kinship.storage.serialization import CONVERTER

from kinship_questions.domain.models import Evidence, Question, Response
from kinship_questions.storage.journal import append_records, locked
from kinship_questions.workflow.context import digest, evidence_digest

if TYPE_CHECKING:
    pass

from kinship_questions.workflow.mutations import synchronize
from kinship_questions.workflow.privacy import COURT_QUESTIONS, standard_research
from kinship_questions.workflow.state import load_state
from kinship_questions.workflow.validation import validate_response

__all__ = ["seed_retained"]


def seed_retained(root: Path) -> int:
    """
    Import recorded names, scope and next steps without inventing historical answers.

    Only untouched initialization rows and unchanged bundled questions qualify.
    Historical questions outside an existing search restriction get an explicit
    scope-limited disposition; unsupported historical questions remain pending.

    Args:
        root (Path): Explicit editable archive with existing reviewed profiles.

    Returns:
        int: Imported revisions, with manual and stale work preserved.
    """
    from kinship.domain.people import Profile

    synchronize(root)
    archive = data_root(root)
    with locked(archive):
        state = load_state(archive)
        defaults = {
            question.id: question
            for question in Codec(tuple[Question, ...]).decode(json.loads(files("kinship_questions").joinpath("catalog.json").read_text()))
        }
        indexes = {
            profile.person_id: index for index, profile in enumerate(Codec(tuple[Profile, ...]).read(archive / "research/people.json"))
        }
        changes: list[Response] = []
        for person_id, person in state.context.people.items():
            if person_id in state.context.peripheral:
                continue  # Historical PDF searches require actual review, not profile import.
            reference = f"research/people.json#/{indexes[person_id]}"
            evidence = Evidence(
                reference, "Existing reviewed profile, its recorded identity scope and next steps.", evidence_digest(archive, reference)
            )
            for question in state.questions:
                if question.id in COURT_QUESTIONS:
                    continue  # Sync supplies the only allowed tracked markers.
                key = (person_id, question.id)
                if state.owners.get(question.id, person_id) != person_id:
                    continue
                previous = state.latest[key]
                if previous.actor != "kinship-questions:sync" or key not in state.current:
                    continue
                restricted = not person.profile.search_allowed and question.scope == "historical"
                if not restricted and not standard_research(person):
                    continue
                if question != defaults.get(question.id) and not restricted:
                    continue
                status: str = "answered"
                rationale = ""
                findings = ""
                citations: tuple[Evidence, ...] = (evidence,)
                if not person.profile.search_allowed and question.scope == "historical":
                    status = "scope-limited"
                    rationale = person.profile.reason
                    findings = "Historical investigation is outside the person's existing approved research scope. " + rationale
                elif question.id == "identity.scope":
                    findings = (
                        "Public historical research is permitted within the archive's existing restrictions."
                        if person.profile.search_allowed
                        else person.profile.reason
                    )
                elif question.id == "identity.names":
                    findings = (
                        f"Recorded name: {person.person.name}. Identity status: {person.person.status}. "
                        + "Recorded aliases: "
                        + (", ".join(person.profile.aliases) or "none recorded")
                        + ". This imports the current recorded identity; it does not establish additional aliases or resolve namesakes."
                    )
                    citations += tuple(
                        Evidence(
                            filename,
                            "Retained graph identity labels, without inferred genealogical facts.",
                            evidence_digest(archive, filename),
                        )
                        for filename in ("family.json", "studies/network-overrides.json", "studies/fackler-leads/relationships.json")
                    )
                elif question.id == "evidence.next-record" and person.profile.next_steps:
                    findings = "Current recorded follow-up: " + " ".join(person.profile.next_steps)
                if findings:
                    # Decode through the same contract used for external research input.
                    response = Codec(Response).decode(
                        {
                            "person_id": person_id,
                            "question_id": question.id,
                            "context_digest": person.digest,
                            "question_digest": digest(CONVERTER.unstructure(question)),
                            "status": status,
                            "findings": findings,
                            "evidence": CONVERTER.unstructure(citations),
                            "coverage": "Imported only the retained local profile and graph; no external search was performed.",
                            "rationale": rationale,
                            "expected_revision": previous.sequence,
                        }
                    )
                    validate_response(response, state.context, question)
                    changes.append(response)
        return append_records(archive, state.history, changes, "kinship-questions:retained-import")
