"""Exercise the historical police and sheriff questions without querying archives."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from attrs import evolve
from kinship.storage.json import write_json
from kinship_questions.cli.main import main
from kinship_questions.domain.models import Evidence
from kinship_questions.exceptions import QuestionError
from kinship_questions.workflow.context import evidence_digest
from kinship_questions.workflow.mutations import record_responses
from kinship_questions.workflow.privacy import COURT_QUESTIONS, POLICE_QUESTIONS
from kinship_questions.workflow.state import load_state


@pytest.fixture
def police_archive(archive: Path) -> Path:
    """
    Give one synthetic identity retained historical life evidence.

    Args:
        archive (Path): Synthetic three-person archive.

    Returns:
        Path: Archive owning the eligible and unverified identities.
    """
    write_json(archive / "studies/lifetimes/lifespans.json", {"child": {"birth_year": 1900, "death_year": 1980, "sources": ["S01"]}})
    return archive


def test_police_question_cli_lists_and_skips_without_search(police_archive: Path, capsys: pytest.CaptureFixture[str]) -> None:
    """
    Confirm shared obligations exist, but ordinary packets exclude protected identities.

    Args:
        police_archive (Path): Synthetic archive with one eligible subject.
        capsys (pytest.CaptureFixture[str]): Actual CLI output capture.
    """
    args = ["--root", str(police_archive)]
    assert main([*args, "sync"]) == 0
    capsys.readouterr()
    state = load_state(police_archive)
    for question_id in POLICE_QUESTIONS:
        assert ("child", question_id) in state.research_pairs()
        assert ("parent-a", question_id) not in state.research_pairs()
        excluded = state.latest["parent-a", question_id].response
        assert excluded.status == "scope-limited"
        assert not excluded.evidence
        assert "no archival search" in excluded.coverage
        assert ("parent-a", question_id) in state.current
    assert main([*args, "list", "--question", "police.service"]) == 0
    assert json.loads(capsys.readouterr().out)["items"] == [{"person_id": "child", "question_id": "police.service", "status": "pending"}]
    assert main([*args, "show", "--person", "parent-a", "--question", "police.document-role"]) == 2
    assert not capsys.readouterr().out
    assert main([*args, "show", "--person", "child", "--question", "police.appointment"]) == 0
    packet = json.loads(capsys.readouterr().out)
    assert "election" in packet["question"]["prompt"]
    assert "1975-01-01" in packet["jurisdiction_research"]["instruction"]
    assert "court-prison" in packet["jurisdiction_research"]["record_types"]
    assert main([*args, "show", "--person", "child", "--question", "police.document-role"]) == 0
    packet = json.loads(capsys.readouterr().out)
    assert packet["private_research_only"] is True
    assert packet["response_template"]["status"] == "pending"


@pytest.mark.parametrize(
    "lifespan",
    [
        {"birth_year": 1900, "sources": ["S01"]},
        {"birth_year": 1900, "death_year": 1980, "estimated_death": True, "sources": ["S01"]},
        {"birth_year": 1975, "death_year": 2001, "sources": ["S01"]},
        {"birth_year": 1900, "death_year": 1980, "sources": ["S99"]},
        {"birth_year": 1900, "death_year_range": [1980, 9999], "sources": ["S01"]},
    ],
)
def test_police_scope_fails_closed(archive: Path, lifespan: dict[str, object]) -> None:
    """
    Do not infer death or a pre-cutoff lifetime from inadequate inputs.

    Args:
        archive (Path): Synthetic archive.
        lifespan (dict[str, object]): Unqualified retained lifespan.
    """
    write_json(archive / "studies/lifetimes/lifespans.json", {"child": lifespan})
    assert ("child", "police.service") not in load_state(archive).research_pairs()


def test_police_scope_reevaluates_but_rejects_recording_restricted_findings(archive: Path, capsys: pytest.CaptureFixture[str]) -> None:
    """
    A prior scope skip does not remain current after qualification is established.

    Args:
        archive (Path): Synthetic archive with initially unverified identities.
        capsys (pytest.CaptureFixture[str]): CLI output capture.
    """
    assert main(["--root", str(archive), "sync"]) == 0
    capsys.readouterr()
    key = ("child", "police.disposition")
    restricted = load_state(archive).latest[key].response
    fake = evolve(restricted, status="partial", findings="Unqualified synthetic claim.", next_step="Inspect source.")
    with pytest.raises(QuestionError, match="only in private research notes"):
        record_responses(archive, [fake], "test")
    write_json(archive / "studies/lifetimes/lifespans.json", {"child": {"birth_year": 1900, "death_year": 1974, "sources": ["S01"]}})
    state = load_state(archive)
    assert key not in state.current
    assert key in state.research_pairs()
    assert key in state.unresolved()
    assert key not in state.unresolved(research_only=True)


@pytest.mark.parametrize("question_id", sorted(COURT_QUESTIONS))
def test_case_answers_cannot_enter_tracked_journal(police_archive: Path, question_id: str) -> None:
    """
    Reject reviewed, current synthetic case details and arbitrary pending text.

    Args:
        police_archive (Path): Synthetic archive with one documented deceased person.
        question_id (str): Either private case question.
    """
    assert main(["--root", str(police_archive), "sync"]) == 0
    state = load_state(police_archive)
    key = ("child", question_id)
    assert key in state.research_pairs()
    assert key not in state.unresolved(research_only=True)
    original = state.latest[key]
    pending = evolve(original.response, expected_revision=original.sequence)
    unsafe = evolve(
        pending,
        status="answered",
        findings="Synthetic case detail must not be written.",
        coverage="Reviewed synthetic court ledger.",
        next_step="",
        evidence=(Evidence("S01", "Synthetic sensitive locator.", evidence_digest(police_archive, "S01")),),
    )
    for response in (unsafe, evolve(pending, findings="Arbitrary pending case text."), evolve(pending, evidence=unsafe.evidence)):
        with pytest.raises(QuestionError, match="only in private research notes"):
            record_responses(police_archive, [response], "test")
    assert load_state(police_archive).latest[key] == original
