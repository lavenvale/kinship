"""
Verify full-graph coverage, durable interruption recovery and strict completion.
"""

from __future__ import annotations

import io
import json
import signal
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from importlib.resources import files
from pathlib import Path
from threading import Barrier

import pytest
from attrs import evolve
from kinship.domain.people import Person
from kinship.domain.relationships import Relationship
from kinship.graph.topology import RelationshipClaim, Topology
from kinship.storage.json import write_json
from kinship.storage.schema import Codec, schema_for
from kinship.storage.serialization import CONVERTER
from kinship_questions.cli.main import main
from kinship_questions.domain.models import Evidence, PersonalQuestions, Question, Record, Response
from kinship_questions.exceptions import QuestionError
from kinship_questions.storage.catalog import (
    CATALOG_DIRECTORY,
    CATALOG_RESOURCE,
    PERSONAL_RESOURCE,
    read_catalog,
    read_personal,
    source_catalog_path,
)
from kinship_questions.storage.journal import atomic_write, read_journal
from kinship_questions.workflow.context import digest, evidence_digest, traversal
from kinship_questions.workflow.mutations import put_personal_questions, put_questions, record_responses, synchronize
from kinship_questions.workflow.privacy import POLICE_QUESTIONS
from kinship_questions.workflow.revisit import plan_revisit
from kinship_questions.workflow.seed import seed_retained
from kinship_questions.workflow.state import load_state

QUESTIONS = (
    Question("identity.test", "identity", "Which identity is recorded?", "Cite the reviewed identity.", "identity"),
    Question("history.test", "history", "What historical fact is established?", "Cite the actual record or bounded dead end."),
)


@pytest.fixture
def questionnaire(archive: Path) -> Path:
    """
    Initialize two common obligations for each of three synthetic people.

    Args:
        archive (Path): Existing synthetic archive fixture.

    Returns:
        Path: Editable questionnaire with six pending pairs.
    """
    package = archive / CATALOG_DIRECTORY
    package.mkdir(parents=True)
    (package / "pyproject.toml").write_text('[project]\nname = "kinship-questions"\n', encoding="utf-8")
    write_json(package / CATALOG_RESOURCE, CONVERTER.unstructure(QUESTIONS))
    synchronize(archive)
    return archive


def test_work_evidence_changes_only_its_subject_context(questionnaire: Path) -> None:
    """
    Reopen a subject's responses when reviewed occupational evidence changes.

    Args:
        questionnaire (Path): Synthetic archive with three independent identities.

    Returns:
        None: Verifies subject filtering, context freshness and retained evidence.
    """
    path = questionnaire / "research/work.json"
    initial = load_state(questionnaire)
    row = {"id": "work-a", "person_id": "parent-a", "role": "Carpenter"}
    write_json(path, [row])
    before = load_state(questionnaire)
    write_json(path, [{**row, "role": "Cabinet maker"}])
    after = load_state(questionnaire)
    assert before.context.people["parent-a"].digest != after.context.people["parent-a"].digest
    assert before.context.people["parent-b"].digest == after.context.people["parent-b"].digest
    assert before.context.people["child"].digest == after.context.people["child"].digest
    assert initial.context.people["parent-b"].digest == before.context.people["parent-b"].digest
    assert initial.context.people["child"].digest == before.context.people["child"].digest


def answer(root: Path, person: str = "child", question: str = "identity.test") -> Response:
    """
    Prepare a current synthetic answer using an independently retained source.

    Args:
        root (Path): Synthetic questionnaire.
        person (str): Existing identity.
        question (str): Existing question.

    Returns:
        Response: Valid answer with exact current fingerprints.
    """
    state = load_state(root)
    definition = next(item for item in state.questions if item.id == question)
    return Response(
        person,
        question,
        state.context.people[person].digest,
        digest(CONVERTER.unstructure(definition)),
        "answered",
        "The example record supports this synthetic finding.",
        (Evidence("S01", "Reviewed the matching example record.", evidence_digest(root, "S01")),),
        "Reviewed the single synthetic source; no wider archive search is claimed.",
        expected_revision=state.latest[(person, question)].sequence,
    )


def test_all_components_cycles_and_shared_households(questionnaire: Path) -> None:
    """
    Visit cycles, isolates and independent household members exactly once.

    Args:
        questionnaire (Path): Synthetic questionnaire.

    Returns:
        None: Asserts exact traversal and the full product rather than a component subset.
    """
    people = tuple(Person(key, key, "example", "", "documented") for key in ("c", "a", "z", "b"))
    claims = tuple(
        RelationshipClaim(Relationship(a, b, "sibling", "documented"), "family.json") for a, b in (("a", "b"), ("b", "c"), ("c", "a"))
    )
    graph = Topology(people, (), (), claims)
    assert traversal(graph) == ("a", "b", "c", "z")
    state = load_state(questionnaire)
    assert set(state.pairs()) == {(person, question.id) for person in ("child", "parent-a", "parent-b") for question in QUESTIONS}
    assert state.progress().total == state.progress().remaining == 6


def test_sync_resume_and_readonly_views_are_idempotent(questionnaire: Path, capsys: pytest.CaptureFixture[str]) -> None:
    """
    Preserve committed work and timestamps across resumption and inspections.

    Args:
        questionnaire (Path): Synthetic questionnaire.
        capsys (pytest.CaptureFixture[str]): Captured structured output.

    Returns:
        None: Asserts unchanged journal bytes and a still-failing complete-graph gate.
    """
    response = answer(questionnaire)
    assert record_responses(questionnaire, (response,), "example-researcher") == 1
    before = (questionnaire / "research/questions/progress.jsonl").read_bytes()
    assert record_responses(questionnaire, (response,), "example-researcher") == 0
    assert synchronize(questionnaire).resolved == 1
    assert main(["--root", str(questionnaire), "status"]) == 0
    assert main(["--root", str(questionnaire), "list", "--person", "child", "--status", "answered"]) == 0
    assert main(["--root", str(questionnaire), "check"]) == 1
    report = json.loads(capsys.readouterr().out.splitlines()[-1])
    assert report["total"] == 6 and report["remaining"] == 5
    assert (questionnaire / "research/questions/progress.jsonl").read_bytes() == before


def test_detailed_list_preserves_packet_freshness_and_full_scope(questionnaire: Path, capsys: pytest.CaptureFixture[str]) -> None:
    """
    Return a paged review batch with the same revision bindings as individual inspection.

    Args:
        questionnaire (Path): Synthetic questionnaire with six pending pairs.
        capsys (pytest.CaptureFixture[str]): Captured machine-readable command output.

    Returns:
        None: Verifies exact packets, complete progress and an unchanged journal.
    """
    journal = questionnaire / "research/questions/progress.jsonl"
    before = journal.read_bytes()
    args = ["--root", str(questionnaire)]
    assert main([*args, "list", "--question", "history.test", "--details", "--offset", "1", "--limit", "1"]) == 0
    batch = json.loads(capsys.readouterr().out)
    assert batch["matches"] == 3
    assert batch["progress"]["total"] == batch["progress"]["remaining"] == 6
    assert len(batch["items"]) == 1
    packet = batch["items"][0]
    person_id = packet["response_template"]["person_id"]
    assert main([*args, "show", "--person", person_id, "--question", "history.test"]) == 0
    assert json.loads(capsys.readouterr().out) == packet
    assert packet["response_template"]["expected_revision"] > 0
    assert journal.read_bytes() == before


@pytest.mark.parametrize("status", ["partial", "blocked", "dead-end", "not-applicable"])
def test_outcomes_and_dead_end_policy(questionnaire: Path, status: str) -> None:
    """
    Resolve only the user-approved, fully documented dispositions.

    Args:
        questionnaire (Path): Synthetic questionnaire.
        status (str): Outcome under test.

    Returns:
        None: Asserts unfinished versus resolved counts and required supporting fields.
    """
    payload = CONVERTER.unstructure(answer(questionnaire))
    payload.update(
        status=status, next_step="Inspect the original county register.", rationale="The bounded synthetic index has no further entry."
    )
    response = Codec(Response).decode(payload)
    record_responses(questionnaire, (response,), "example-researcher")
    assert load_state(questionnaire).progress().resolved == int(status in {"dead-end", "not-applicable"})
    if status == "dead-end":
        for invalid in (
            evolve(response, evidence=()),
            evolve(response, coverage=""),
            evolve(response, rationale=""),
            evolve(response, next_step=""),
        ):
            with pytest.raises(QuestionError):
                record_responses(questionnaire, (invalid,), "example-researcher")


def test_batch_failure_has_no_partial_commit(questionnaire: Path) -> None:
    """
    Reject a whole batch before committing any otherwise valid preceding row.

    Args:
        questionnaire (Path): Synthetic questionnaire.

    Returns:
        None: Asserts atomic validation and no fabricated completion from empty evidence.
    """
    valid = answer(questionnaire)
    invalid = evolve(answer(questionnaire, "parent-a"), evidence=())
    before = read_journal(questionnaire)
    with pytest.raises(QuestionError, match="reviewed evidence"):
        record_responses(questionnaire, (valid, invalid), "example-researcher")
    assert read_journal(questionnaire) == before
    with pytest.raises(QuestionError, match="duplicate"):
        record_responses(questionnaire, (valid, valid), "example-researcher")
    assert read_journal(questionnaire) == before


def test_question_and_evidence_changes_reopen_work(questionnaire: Path) -> None:
    """
    Reject stale replies and reopen only obligations bound to changed inputs.

    Args:
        questionnaire (Path): Synthetic questionnaire.

    Returns:
        None: Asserts source and question invalidation with preserved previous findings.
    """
    response = answer(questionnaire)
    record_responses(questionnaire, (response,), "example-researcher")
    source = questionnaire / "sources/README.md"
    source.write_text(source.read_text().replace("Example record", "Corrected example record"))
    assert load_state(questionnaire).progress().stale == 1
    with pytest.raises(QuestionError, match="evidence changed"):
        record_responses(questionnaire, (response,), "example-researcher")
    record_responses(questionnaire, (answer(questionnaire),), "example-researcher")
    put_questions(questionnaire, (evolve(QUESTIONS[0], criteria="Read both original witnesses."),))
    assert load_state(questionnaire).progress().stale == 3
    assert read_journal(questionnaire)[6].response == response
    old_definition = questionnaire / "research/questions/definitions" / f"{response.question_digest}.json"
    assert Codec(Question).read(old_definition) == QUESTIONS[0]
    with pytest.raises(QuestionError, match="Stale response"):
        record_responses(questionnaire, (response,), "example-researcher")


def test_graph_growth_and_catalog_additions_cannot_escape_gate(questionnaire: Path) -> None:
    """
    Include new disconnected people and newly asked questions automatically.

    Args:
        questionnaire (Path): Synthetic questionnaire.

    Returns:
        None: Asserts missing coverage, stable old answers and new Cartesian obligations.
    """
    state = load_state(questionnaire)
    record_responses(questionnaire, tuple(answer(questionnaire, *key) for key in state.pairs()), "example-researcher")
    assert load_state(questionnaire).progress().complete
    extra_path = questionnaire / "studies/network-overrides.json"
    extra = json.loads(extra_path.read_text())
    extra["candidate_nodes"] = [{"id": "isolated", "label": "Isolated Example", "branch": "example", "folder": "", "status": "unresolved"}]
    write_json(extra_path, extra)
    profiles_path = questionnaire / "research/people.json"
    write_json(profiles_path, [*json.loads(profiles_path.read_text()), {"person_id": "isolated"}])
    assert load_state(questionnaire).progress().by_status["missing"] == 2
    assert synchronize(questionnaire).remaining == 2
    put_questions(questionnaire, (Question("new.test", "new", "New question?", "New evidence."),))
    assert load_state(questionnaire).progress().total == 12
    assert load_state(questionnaire).progress().remaining == 6


def test_scope_limits_are_enforced(questionnaire: Path) -> None:
    """
    Keep prohibited historical research distinct from recorded identity work.

    Args:
        questionnaire (Path): Synthetic questionnaire.

    Returns:
        None: Asserts exact scope reason and no invented unrestricted disposition.
    """
    path = questionnaire / "research/people.json"
    rows = json.loads(path.read_text())
    child = next(row for row in rows if row["person_id"] == "child")
    child.update(search_allowed=False, reason="Approved name and relationships only.", obituary_status="restricted")
    write_json(path, rows)
    response = answer(questionnaire, question="history.test")
    with pytest.raises(QuestionError, match="outside"):
        record_responses(questionnaire, (response,), "example-researcher")
    limited = evolve(response, status="scope-limited", rationale=child["reason"])
    assert record_responses(questionnaire, (limited,), "example-researcher") == 1
    with pytest.raises(QuestionError, match="exact existing"):
        record_responses(questionnaire, (evolve(limited, rationale="Convenient skip"),), "example-researcher")
    with pytest.raises(QuestionError, match="exact existing"):
        record_responses(
            questionnaire,
            (evolve(limited, person_id="parent-a", context_digest=load_state(questionnaire).context.people["parent-a"].digest),),
            "example-researcher",
        )


def test_evidence_paths_selectors_and_journal_corruption(questionnaire: Path, tmp_path: Path) -> None:
    """
    Reject escaping, circular, unresolved and torn evidence/state references.

    Args:
        questionnaire (Path): Synthetic questionnaire.
        tmp_path (Path): Isolated temporary owner.

    Returns:
        None: Asserts explicit diagnostics instead of silent repair or stale acceptance.
    """
    assert evidence_digest(questionnaire, "research/people.json#/0") == digest(
        json.loads((questionnaire / "research/people.json").read_text())[0]
    )
    for reference in (
        "../outside.json",
        "research/questions/progress.jsonl",
        "research/people.json#/999",
        "research/people.json#bad",
        "S999",
    ):
        with pytest.raises(QuestionError):
            evidence_digest(questionnaire, reference)
    outside = tmp_path.parent / "outside-evidence.json"
    outside.write_text("{}")
    (questionnaire / "escape.json").symlink_to(outside)
    with pytest.raises(QuestionError):
        evidence_digest(questionnaire, "escape.json")
    journal = questionnaire / "research/questions/progress.jsonl"
    journal.write_text(journal.read_text() + '{"incomplete":')
    corrupted = journal.read_bytes()
    with pytest.raises(QuestionError, match="Invalid progress journal"):
        load_state(questionnaire)
    assert journal.read_bytes() == corrupted


def test_atomic_replacement_failure_retains_original(questionnaire: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """
    Preserve the last complete recovery journal when replacement fails.

    Args:
        questionnaire (Path): Synthetic questionnaire.
        monkeypatch (pytest.MonkeyPatch): Restored failure injection.

    Returns:
        None: Asserts old bytes survive and temporary output is cleaned up.
    """
    journal = questionnaire / "research/questions/progress.jsonl"
    before = journal.read_bytes()

    def fail_replace(self: Path, target: Path) -> Path:
        """
        Simulate a filesystem failure at the atomic boundary.

        Args:
            self (Path): Candidate file.
            target (Path): Intended destination.

        Returns:
            Path: Never returns successfully.

        Raises:
            OSError: Always, to model an interrupted replacement.
        """
        raise OSError("synthetic replace failure")

    monkeypatch.setattr(Path, "replace", fail_replace)
    with pytest.raises(OSError, match="synthetic"):
        atomic_write(journal, "replacement")
    assert journal.read_bytes() == before
    assert not list(journal.parent.glob(".questions-*"))


def test_concurrent_writers_preserve_both_answers(questionnaire: Path) -> None:
    """
    Serialize simultaneous researchers without losing committed revisions.

    Args:
        questionnaire (Path): Synthetic questionnaire.

    Returns:
        None: Asserts two independent commits and contiguous journal revisions.
    """
    responses = (answer(questionnaire), answer(questionnaire, "parent-a"))
    barrier = Barrier(2)

    def save(response: Response) -> int:
        """
        Start a competing write at a deterministic synchronization point.

        Args:
            response (Response): Current answer for an independent pair.

        Returns:
            int: Number of inserted revisions.
        """
        barrier.wait(timeout=5)
        return record_responses(questionnaire, (response,), "example-researcher")

    with ThreadPoolExecutor(max_workers=2) as pool:
        assert list(pool.map(save, responses)) == [1, 1]
    assert load_state(questionnaire).progress().resolved == 2
    assert [row.sequence for row in read_journal(questionnaire)] == list(range(1, 9))


def test_competing_answers_require_review_of_latest_revision(questionnaire: Path) -> None:
    """
    Prevent a stale researcher from replacing a newer answer for the same pair.

    Args:
        questionnaire (Path): Synthetic questionnaire.

    Returns:
        None: Asserts optimistic conflict rejection, exact retries and explicit revision.
    """
    first = answer(questionnaire)
    second = evolve(first, findings="A separately reviewed correction.")
    record_responses(questionnaire, (first,), "first-researcher")
    assert record_responses(questionnaire, (first,), "first-researcher") == 0
    with pytest.raises(QuestionError, match="Another response"):
        record_responses(questionnaire, (second,), "second-researcher")
    latest = load_state(questionnaire).latest[(first.person_id, first.question_id)]
    record_responses(questionnaire, (evolve(second, expected_revision=latest.sequence),), "second-researcher")
    assert read_journal(questionnaire)[-2].response == first


def test_blocking_process_interrupt_and_resume(questionnaire: Path) -> None:
    """
    Exercise a real foreground process that waits, commits, interrupts and resumes.

    Args:
        questionnaire (Path): Synthetic questionnaire.

    Returns:
        None: Asserts no early success, durable first response and success only after all six.
    """
    command = [sys.executable, "-m", "kinship_questions.cli.main", "--root", str(questionnaire), "run", "--actor", "example-researcher"]
    with subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True) as process:
        assert process.stdin is not None and process.stdout is not None
        packet = json.loads(process.stdout.readline())
        assert packet["type"] == "question" and process.poll() is None
        template = packet["response_template"]
        response = answer(questionnaire, template["person_id"], template["question_id"])
        process.stdin.write(json.dumps(CONVERTER.unstructure(response)) + "\n")
        process.stdin.flush()
        assert json.loads(process.stdout.readline())["type"] == "question"
        process.send_signal(signal.SIGINT)
        assert process.wait(timeout=10) == 130
    assert load_state(questionnaire).progress().resolved == 1
    remaining = load_state(questionnaire).unresolved()
    payload = "".join(json.dumps(CONVERTER.unstructure(answer(questionnaire, *key))) + "\n" for key in remaining)
    result = subprocess.run(command, input=payload, text=True, capture_output=True, check=False, timeout=20)
    assert result.returncode == 0
    assert json.loads(result.stdout.splitlines()[-1])["type"] == "complete"
    assert load_state(questionnaire).progress().resolved == 6


def test_eof_invalid_input_and_write_ownership(questionnaire: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """
    Fail incomplete input and protect bundled data from implicit writes.

    Args:
        questionnaire (Path): Synthetic questionnaire.
        monkeypatch (pytest.MonkeyPatch): Restored input stream.

    Returns:
        None: Asserts invalid input and EOF never satisfy completion.
    """
    monkeypatch.setattr(sys, "stdin", io.StringIO('{"unknown": true}\n'))
    assert main(["--root", str(questionnaire), "run", "--actor", "example-researcher"]) == 1
    assert load_state(questionnaire).progress().resolved == 0
    assert main(["sync"]) == 2
    with pytest.raises(SystemExit) as omitted:
        main(["catalog"])
    assert omitted.value.code == 2


def test_seed_imports_supported_fields_without_filling_history(archive: Path) -> None:
    """
    Import only declared deterministic facts and leave historical research open.

    Args:
        archive (Path): Synthetic archive without questionnaire state.

    Returns:
        None: Asserts identical retries and no auto-invented service or vital evidence.
    """
    assert seed_retained(archive) == 6
    state = load_state(archive)
    assert len(state.questions) == len(read_catalog(archive))
    assert state.latest[("child", "identity.names")].response.status == "answered"
    assert state.latest[("child", "military.service")].response.status == "pending"
    progress = state.progress()
    assert progress.by_status["scope-limited"] == 3 * len(POLICE_QUESTIONS)
    assert progress.remaining == 3 * (len(state.questions) - len(POLICE_QUESTIONS)) - 6
    assert seed_retained(archive) == 0


def test_revisit_preserves_unknowns_and_manual_findings(archive: Path, capsys: pytest.CaptureFixture[str]) -> None:
    """
    Rebind explicit restrictions and untouched pending rows without reviewing history.

    Args:
        archive (Path): Synthetic archive with independent historical and restricted identities.
        capsys (pytest.CaptureFixture[str]): Structured command output.

    Returns:
        None: Verifies preview isolation, explicit recording, preserved history and strict completeness.
    """
    profiles = json.loads((archive / "research/people.json").read_text())
    profiles[2].update(search_allowed=False, reason="Approved names and relationships only.")
    write_json(archive / "research/people.json", profiles)
    seed_retained(archive)
    manual = answer(archive, "parent-a", "military.service")
    record_responses(archive, [manual], "example-researcher")
    original = read_journal(archive)
    write_json(archive / "research/work.json", [{"person_id": identity, "role": "Example"} for identity in ("child", "parent-a")])

    plan = plan_revisit(archive)
    assert read_journal(archive) == original
    assert plan.by_reason["unchanged-restriction"] > 0
    assert plan.by_reason["untouched-pending"] > 0
    assert all(response.status in {"pending", "scope-limited"} for response in plan.responses)
    assert all((response.person_id, response.question_id) != ("parent-a", "military.service") for response in plan.responses)
    for response in plan.responses:
        previous = load_state(archive).latest[(response.person_id, response.question_id)].response
        assert evolve(response, context_digest=previous.context_digest, expected_revision=previous.expected_revision) == previous

    output = archive / "reviewed-batch.json"
    assert main(["--root", str(archive), "revisit", "--limit", "1", "--output", str(output)]) == 0
    view = json.loads(capsys.readouterr().out)
    assert len(view["items"]) == 1
    visible = tuple(response for response in plan.responses if response.person_id != "child")
    assert view["eligible"] == len(visible)
    assert read_journal(archive) == original
    assert main(["--root", str(archive), "revisit", "--output", str(output)]) == 2
    assert Codec(tuple[Response, ...]).read(output) == visible
    assert record_responses(archive, plan.responses, "administrative-revisit") == len(plan.responses)
    current = load_state(archive)
    assert current.history[: len(original)] == original
    assert ("parent-a", "military.service") not in current.current
    assert not current.progress().complete
    assert not plan_revisit(archive).responses


@pytest.mark.parametrize("change", ["question", "profile", "source"])
def test_revisit_rejects_changed_restriction_evidence(questionnaire: Path, change: str) -> None:
    """
    Require a fresh review when a question, policy profile or cited evidence changes.

    Args:
        questionnaire (Path): Synthetic two-question archive.
        change (str): Independent input changed after a supported restriction was recorded.

    Returns:
        None: Confirms each counterexample remains stale without an administrative proposal.
    """
    profiles = json.loads((questionnaire / "research/people.json").read_text())
    profiles[2].update(search_allowed=False, reason="Approved names and relationships only.")
    write_json(questionnaire / "research/people.json", profiles)
    restriction = evolve(
        answer(questionnaire, "child", "history.test"),
        status="scope-limited",
        rationale=profiles[2]["reason"],
        evidence=(
            Evidence("research/people.json#/2", "Exact recorded restriction.", evidence_digest(questionnaire, "research/people.json#/2")),
            Evidence("S01", "Additional retained scope evidence.", evidence_digest(questionnaire, "S01")),
        ),
    )
    record_responses(questionnaire, [restriction], "example-researcher")
    if change == "question":
        put_questions(questionnaire, [evolve(QUESTIONS[1], criteria="Revised evidence contract.")])
    elif change == "profile":
        profiles[2].update(search_allowed=True, reason="")
        write_json(questionnaire / "research/people.json", profiles)
    else:
        (questionnaire / "sources/README.md").write_text("| S01 | Changed source evidence |\n")
    plan = plan_revisit(questionnaire, "child", "history.test")
    assert len(plan.items) == 1
    assert not plan.responses
    assert not plan.items[0].eligible
    with pytest.raises(QuestionError, match="Unknown person"):
        plan_revisit(questionnaire, "not-a-person")


def test_catalog_removal_is_rejected_and_schemas_are_current(questionnaire: Path) -> None:
    """
    Preserve all asked obligations and exact model-derived schema artifacts.

    Args:
        questionnaire (Path): Synthetic questionnaire.

    Returns:
        None: Asserts no silent obligation deletion and schema freshness.
    """
    write_json(source_catalog_path(questionnaire), CONVERTER.unstructure(QUESTIONS[:1]))
    with pytest.raises(QuestionError, match="cannot be silently removed"):
        load_state(questionnaire)
    for name, annotation in (
        ("catalog", tuple[Question, ...]),
        ("personal", tuple[PersonalQuestions, ...]),
        ("responses", tuple[Response, ...]),
        ("record", Record),
    ):
        expected = schema_for(annotation)
        retained = json.loads(files("kinship_questions").joinpath(f"schemas/{name}.schema.json").read_text())
        assert retained == expected


def test_catalog_has_one_owner_and_preserves_archive_history(questionnaire: Path, archive: Path) -> None:
    """
    Keep active definitions in the question package and snapshots with responses.

    Args:
        questionnaire (Path): Initialized synthetic archive and source package.
        archive (Path): The same selected fixture root.

    Returns:
        None: Verifies exclusive writes and explicit rejection of obsolete overrides.
    """
    owner = source_catalog_path(questionnaire)
    history = (questionnaire / "research/questions/progress.jsonl").read_bytes()
    assert not (questionnaire / "research/questions/catalog.json").exists()
    assert synchronize(questionnaire).total == 6
    assert (questionnaire / "research/questions/progress.jsonl").read_bytes() == history
    revised = evolve(QUESTIONS[0], criteria="Review the separately named witness.")
    assert put_questions(questionnaire, (revised,)) == 1
    assert Codec(tuple[Question, ...]).read(owner)[0] == revised
    assert len(tuple((archive / "research/questions/definitions").glob("*.json"))) == 3
    assert not (questionnaire / "research/questions/catalog.json").exists()
    write_json(questionnaire / "research/questions/catalog.json", CONVERTER.unstructure(QUESTIONS))
    with pytest.raises(QuestionError, match="Obsolete archive catalog"):
        load_state(questionnaire)


def test_installed_archive_reads_package_without_mutating_it(archive: Path) -> None:
    """
    Allow standalone research while requiring source ownership for catalog edits.

    Args:
        archive (Path): Flat archive without a source question package.

    Returns:
        None: Verifies package fallback, no active copy and a write diagnostic.
    """
    packaged = files("kinship_questions").joinpath("catalog.json").read_bytes()
    synchronize(archive)
    assert not (archive / "research/questions/catalog.json").exists()
    with pytest.raises(QuestionError, match="source checkout"):
        put_questions(archive, (QUESTIONS[0],))
    assert files("kinship_questions").joinpath("catalog.json").read_bytes() == packaged


def test_personal_questions_add_to_shared_coverage_and_preserve_history(questionnaire: Path) -> None:
    """
    Retain the full shared matrix and legacy fingerprints when adding one person's lead.

    Args:
        questionnaire (Path): Synthetic three-person archive with two shared questions.

    Returns:
        None: Checks additive coverage, idempotence, ownership and the completion gate.
    """
    before = load_state(questionnaire)
    journal = questionnaire / "research/questions/progress.jsonl"
    original = journal.read_bytes()
    personal = Question("child.organization", "Organization", "Which officer list names this person?", "Read the original list.")
    assert put_personal_questions(questionnaire, "child", (personal,)) == 1
    assert put_personal_questions(questionnaire, "child", (personal,)) == 0
    state = load_state(questionnaire)
    assert set(state.pairs()) == set(before.pairs()) | {("child", personal.id)}
    assert state.progress().total == 7
    assert journal.read_bytes().startswith(original)
    assert all(state.latest[key] == before.latest[key] for key in before.pairs())
    assert read_catalog(questionnaire) == QUESTIONS

    # A current context digest cannot authorize answering another person's lead.
    response = answer(questionnaire, "child", personal.id)
    wrong_subject = evolve(response, person_id="parent-a", context_digest=state.context.people["parent-a"].digest, expected_revision=0)
    with pytest.raises(QuestionError, match="unassigned"):
        record_responses(questionnaire, [wrong_subject], "example-researcher")
    record_responses(questionnaire, [answer(questionnaire, *key) for key in before.pairs()], "example-researcher")
    assert load_state(questionnaire).progress().remaining == 1
    record_responses(questionnaire, [response], "example-researcher")
    assert load_state(questionnaire).progress().complete


def test_personal_revisions_reopen_only_the_assigned_obligation(questionnaire: Path) -> None:
    """
    Keep shared answers current while a person's changed acceptance criteria reopen its lead.

    Args:
        questionnaire (Path): Synthetic questionnaire.

    Returns:
        None: Verifies preserved snapshots and a single stale additional question.
    """
    personal = Question("child.offices", "Offices", "Which office?", "Read the annual report.")
    put_personal_questions(questionnaire, "child", (personal,))
    record_responses(questionnaire, [answer(questionnaire, *key) for key in load_state(questionnaire).pairs()], "example-researcher")
    original_digest = digest(CONVERTER.unstructure(personal))
    put_personal_questions(questionnaire, "child", (evolve(personal, criteria="Compare the annual report and meeting minutes."),))
    state = load_state(questionnaire)
    assert state.unresolved() == (("child", personal.id),)
    assert state.progress().stale == 1
    assert Codec(Question).read(questionnaire / "research/questions/definitions" / f"{original_digest}.json") == personal
    put_questions(questionnaire, (Question("shared.new", "Shared", "New common question?", "Review its source."),))
    assert load_state(questionnaire).progress().total == 10
    assert personal.id not in {question.id for question in read_catalog(questionnaire)}


def test_personal_invalid_batches_and_reassignments_preserve_obligations(questionnaire: Path) -> None:
    """
    Reject colliding IDs, invalid subjects and silent removal or reassignment.

    Args:
        questionnaire (Path): Synthetic questionnaire.

    Returns:
        None: Checks atomic invalid writes and persisted ownership enforcement.
    """
    personal = Question("child.lead", "Lead", "Which record?", "Read the actual record.")
    put_personal_questions(questionnaire, "child", (personal,))
    source = questionnaire / PERSONAL_RESOURCE
    original = source.read_bytes()
    journal = (questionnaire / "research/questions/progress.jsonl").read_bytes()
    for subject, batch in (("missing", (personal,)), ("parent-a", (personal,)), ("child", (personal, QUESTIONS[0]))):
        with pytest.raises(QuestionError):
            put_personal_questions(questionnaire, subject, batch)
        assert source.read_bytes() == original
        assert (questionnaire / "research/questions/progress.jsonl").read_bytes() == journal
    with pytest.raises(QuestionError, match="person-specific"):
        put_questions(questionnaire, (personal,))
    write_json(source, CONVERTER.unstructure((PersonalQuestions("parent-a", (personal,)),)))
    with pytest.raises(QuestionError, match="reassigned"):
        load_state(questionnaire)
    write_json(source, [])
    with pytest.raises(QuestionError, match="silently removed"):
        load_state(questionnaire)


def test_personal_cli_uses_archive_owner_and_preserves_privacy(archive: Path, capsys: pytest.CaptureFixture[str]) -> None:
    """
    Maintain personal questions in a flat editable archive without modifying the installed catalog.

    Args:
        archive (Path): Synthetic flat archive without an editable code package.
        capsys (pytest.CaptureFixture[str]): Captured structured CLI output.

    Returns:
        None: Verifies CLI routing, personal schema and restriction seeding.
    """
    from kinship.domain.people import Profile

    profiles_path = archive / "research/people.json"
    profiles = Codec(tuple[Profile, ...]).read(profiles_path)
    write_json(
        profiles_path,
        CONVERTER.unstructure(
            tuple(
                evolve(profile, search_allowed=False, reason="Name-only example scope.") if profile.person_id == "child" else profile
                for profile in profiles
            )
        ),
    )
    synchronize(archive)
    packaged = files("kinship_questions").joinpath("catalog.json").read_bytes()
    question = Question("child.association", "Association", "Which association?", "Check a dated membership list.")
    input_path = archive / "personal-input.json"
    write_json(input_path, CONVERTER.unstructure((question,)))
    assert main(["--root", str(archive), "catalog", "put", "--person", "child", "--input", str(input_path)]) == 0
    capsys.readouterr()
    assert main(["--root", str(archive), "catalog", "list", "--person", "child"]) == 2
    assert capsys.readouterr().out == ""
    assert main(["--root", str(archive), "catalog", "list", "--person", "parent-a"]) == 0
    assert json.loads(capsys.readouterr().out) == []
    assert main(["--root", str(archive), "catalog", "list", "--person", "missing"]) == 2
    seed_retained(archive)
    state = load_state(archive)
    assert state.latest[("child", question.id)].response.status == "scope-limited"
    assert state.latest[("child", question.id)].response.rationale == "Name-only example scope."
    assert read_personal(archive) == (PersonalQuestions("child", (question,)),)
    assert files("kinship_questions").joinpath("catalog.json").read_bytes() == packaged


def test_profile_followups_are_independent_and_retained(questionnaire: Path) -> None:
    """
    Keep discovered leads independently blocking and preserve committed history on edits.

    Args:
        questionnaire (Path): Synthetic family archive with initialized shared gates.

    Returns:
        None: Verifies scoped assignments, deduplication and append-only behavior.
    """
    from kinship_questions.workflow.followups import profile_followup

    profiles = questionnaire / "research/people.json"
    people: list[dict[str, str | list[str]]] = [
        {"person_id": "parent-a", "next_steps": ["Inspect   the card.", "Inspect the card.", "Check the register."]},
        {"person_id": "parent-b", "next_steps": ["Inspect the card."]},
        {"person_id": "child"},
    ]
    write_json(profiles, people)
    card = profile_followup("parent-a", "Inspect the card.")
    register = profile_followup("parent-a", "Check the register.")
    other = profile_followup("parent-b", "Inspect the card.")
    state = load_state(questionnaire)
    assert state.progress(follow_ups_only=True).by_status == {"missing": 3}
    assert state.owners[card.id] == "parent-a"
    assert ("parent-b", card.id) not in state.pairs()
    assert ("parent-b", other.id) in state.pairs()

    synchronize(questionnaire)
    assert load_state(questionnaire).progress(follow_ups_only=True).by_status == {"pending": 3}
    assert record_responses(questionnaire, (answer(questionnaire, "parent-a", card.id),), "test") == 1
    state = load_state(questionnaire)
    assert state.progress(follow_ups_only=True).by_status == {"answered": 1, "pending": 2}
    assert ("parent-a", register.id) in state.unresolved()

    people[0]["next_steps"] = []
    write_json(profiles, people)
    state = load_state(questionnaire)
    assert state.owners[card.id] == "parent-a"
    assert ("parent-a", card.id) in state.unresolved()
    assert state.progress(follow_ups_only=True).total == 3
    assert not state.progress().complete


def test_focused_followup_run_remains_full_gate(questionnaire: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """
    Show a generated profile gate in the blocking CLI and reject empty or exhausted focused completion.

    Args:
        questionnaire (Path): Synthetic family archive with unrelated unfinished obligations.
        monkeypatch (pytest.MonkeyPatch): In-memory foreground input stream.

    Returns:
        None: Verifies selection and exit codes while unfinished work remains.
    """
    from kinship_questions.workflow.followups import profile_followup

    write_json(
        questionnaire / "research/people.json",
        [
            {"person_id": "parent-a"},
            {"person_id": "parent-b"},
            {"person_id": "child", "next_steps": ["Read the ledger."]},
        ],
    )
    gate = profile_followup("child", "Read the ledger.")
    monkeypatch.setattr(sys, "stdin", io.StringIO())
    assert main(["--root", str(questionnaire), "run", "--actor", "test", "--follow-ups"]) == 1
    state = load_state(questionnaire)
    assert state.progress(follow_ups_only=True).by_status == {"pending": 1}
    accepted = answer(questionnaire, "child", gate.id)
    monkeypatch.setattr(sys, "stdin", io.StringIO(json.dumps(CONVERTER.unstructure(accepted)) + "\n"))
    assert main(["--root", str(questionnaire), "run", "--actor", "test", "--follow-ups"]) == 1
    state = load_state(questionnaire)
    assert state.progress(follow_ups_only=True).complete
    assert not state.progress().complete


def test_birth_gate_preserves_scope_and_requires_each_search_class(questionnaire: Path) -> None:
    """Do not close the enhanced birth gate using only a later mention or unavailable index."""
    from kinship_questions.cli.views import question_view
    from kinship_questions.workflow.birth import BIRTH_SOURCES

    birth = next(
        question
        for question in Codec(tuple[Question, ...]).decode(
            json.loads(files("kinship_questions").joinpath("catalog.json").read_text(encoding="utf-8"))
        )
        if question.id == "vital.baptism"
    )
    profiles = questionnaire / "research/people.json"
    rows = json.loads(profiles.read_text())
    next(row for row in rows if row["person_id"] == "child").update(search_allowed=False, reason="Name-only.")
    write_json(profiles, rows)
    put_questions(questionnaire, (birth,))
    state = load_state(questionnaire)
    key = ("parent-a", birth.id)
    template = question_view(state, key)["response_template"]
    assert isinstance(template, dict)
    assert str(template["coverage"]).splitlines() == [f"{source}:" for source in BIRTH_SOURCES]
    one_source = answer(questionnaire, *key)
    with pytest.raises(QuestionError, match="Contemporary newspapers"):
        record_responses(questionnaire, (one_source,), "researcher")
    unresolved = evolve(
        one_source, status="partial", coverage="Contemporary newspapers: inaccessible", next_step="Inspect the archive reel."
    )
    record_responses(questionnaire, (unresolved,), "researcher")
    assert key in load_state(questionnaire).unresolved()
    revised = answer(questionnaire, *key)
    full_coverage = "\n".join(f"{source}: searched - reviewed synthetic register for 1900." for source in BIRTH_SOURCES)
    record_responses(questionnaire, (evolve(revised, coverage=full_coverage),), "researcher")
    assert key not in load_state(questionnaire).unresolved()

    protected = answer(questionnaire, "child", birth.id)
    with pytest.raises(QuestionError, match="outside this person's recorded scope"):
        record_responses(questionnaire, (evolve(protected, coverage=full_coverage),), "researcher")
    seed_retained(questionnaire)
    assert load_state(questionnaire).latest[("child", birth.id)].response.status == "scope-limited"


def test_birth_gate_criteria_revision_keeps_exact_unchanged_scope_only(questionnaire: Path) -> None:
    """Preserve a reviewed non-research decision, not an obsolete historical answer."""
    birth = Question("vital.baptism", "vital", "Was a baptism found?", "Check the old register.")
    profiles = questionnaire / "research/people.json"
    rows = json.loads(profiles.read_text())
    child = next(row for row in rows if row["person_id"] == "child")
    child.update(search_allowed=False, reason="Name-only.")
    write_json(profiles, rows)
    put_questions(questionnaire, (birth,))
    seed_retained(questionnaire)
    old = load_state(questionnaire)
    protected_key = ("child", birth.id)
    eligible_key = ("parent-a", birth.id)
    assert old.latest[protected_key].response.status == "scope-limited"
    assert protected_key in old.current
    put_questions(questionnaire, (evolve(birth, criteria="Expanded original source classes."),))
    revised = load_state(questionnaire)
    assert protected_key in revised.current
    assert protected_key not in revised.unresolved()
    assert revised.latest[protected_key] == old.latest[protected_key]
    assert eligible_key not in revised.current
    assert eligible_key in revised.unresolved()
    write_json(questionnaire / "research/work.json", [{"id": "ancillary", "person_id": "child", "role": "Fixture role"}])
    assert load_state(questionnaire).context.people["child"].digest != revised.context.people["child"].digest
    assert protected_key in load_state(questionnaire).current
    child["reason"] = "Changed privacy basis."
    write_json(profiles, rows)
    assert protected_key not in load_state(questionnaire).current
