"""Exercise gap planning using only fabricated identities, locations and archives."""

import json
from datetime import date
from pathlib import Path

import pytest
from kinship.domain.people import Person, Profile
from kinship.domain.relationships import Relationship
from kinship.graph.topology import Household, LineageLink, RelationshipClaim, Topology
from kinship_questions.domain.jurisdictions import (
    RECORD_TYPES,
    Adapter,
    Jurisdiction,
    JurisdictionIndex,
    JurisdictionRegistry,
    Portal,
    compile_registry,
)
from kinship_questions.domain.models import Question
from kinship_questions.workflow.context import Context, PersonContext
from kinship_questions.workflow.gaps import Gap, SourceCheckpoint, gap_jobs
from kinship_questions.workflow.state import State

TODAY = date(2026, 12, 12)


def fixture() -> tuple[Topology, State]:
    """Create one uncertain family, an isolated subject and two restricted profiles."""
    names = ("root", "left", "unknown", "isolated", "private", "recent")
    people = tuple(Person(name, name, "synthetic", "", "documented") for name in names)
    claims = (
        RelationshipClaim(Relationship("root", "left", "biological-parent-child", "documented", ("S1",)), "any.json"),
        RelationshipClaim(Relationship("unknown", "left", "biological-parent-child", "unresolved", ("S2",)), "any.json"),
        RelationshipClaim(Relationship("left", "isolated", "biological-parent-child", "documented"), "any.json"),
    )
    topo = Topology(
        people,
        (Household("couple", ("root", "unknown"), "any.json"),),
        (LineageLink("couple", "left", "documented", ("S3",), "any.json"),),
        claims,
    )
    contexts = {
        person.id: PersonContext(
            person,
            Profile(person.id, places=("Fixture town",), search_allowed=person.id != "private"),
            {"lifespan": {"birth_year": TODAY.year}} if person.id == "recent" else {},
            f"hash-{person.id}",
        )
        for person in people
    }
    questions = (
        Question("family.father", "Historical father?", "Cite the record.", "historical"),
        Question("family.children", "Historical children?", "Cite the record.", "historical"),
    )
    return topo, State(Context(Path("fixture-archive-no-data"), contexts), questions, (), {}, frozenset())


def build_registry(*, ambiguous: bool = False) -> JurisdictionIndex:
    """Build an archive route with permitted and restricted synthetic sources."""
    scripts = (
        Adapter("sample-a", "synthetic.py", ("query",), ("civil-birth",), "https://example.org/archive", "public-api", "Historical only."),
        Adapter("sample-b", "synthetic.py", ("query",), ("civil-birth",), "https://example.org/archive", "public-file", "Historical only."),
        Adapter(
            "sample-private", "synthetic.py", ("query",), ("civil-birth",), "https://example.org/archive", "restricted", "Historical only."
        ),
    )
    aliases = ("Fixture town",) if ambiguous else ()
    district = Jurisdiction(
        "example.district",
        "Fixture district",
        "district",
        "district",
        children=(
            Jurisdiction(
                "example.town",
                "Fixture town",
                "local",
                "town",
                adapters=tuple(script.id for script in scripts),
                portals=(
                    Portal(
                        "fixture-live", "Fixture registry", "https://example.org/live", "public-index", ("civil-birth",), "Manual only."
                    ),
                    Portal(
                        "fixture-hold",
                        "Fixture registry",
                        "https://example.org/pause",
                        "manual-index",
                        ("civil-birth",),
                        "Paused.",
                        status="paused",
                    ),
                    Portal(
                        "fixture-restricted",
                        "Fixture registry",
                        "https://example.org/limited",
                        "restricted-request",
                        ("civil-birth",),
                        "Request required.",
                    ),
                    Portal(
                        "fixture-window",
                        "Fixture registry",
                        "https://example.org/window",
                        "finding-aid",
                        ("civil-birth",),
                        "Date bounded.",
                        years=((1900, 1920),),
                    ),
                ),
            ),
            Jurisdiction("example.second", "Fixture place", "local", "town", aliases=aliases),
        ),
    )
    return compile_registry(
        JurisdictionRegistry(1, (Jurisdiction("example", "Fixture country", "country", "country", children=(district,)),), scripts)
    )


def test_independent_gap_types_and_complete_applicable_matrix() -> None:
    """Unresolved and inferred relations do not suppress a gap, nor does privacy leak an ID."""
    topo, state = fixture()
    jobs = {(row["person_id"], row["gap"]): row for row in gap_jobs(topo, state, build_registry(), today=TODAY)}
    assert set(jobs) == {
        ("root", "missing-parent"),
        ("left", "missing-parent"),
        ("left", "missing-child"),
        ("unknown", "missing-parent"),
        ("unknown", "missing-child"),
        ("isolated", "missing-parent"),
        ("isolated", "missing-child"),
    }
    assert jobs["left", "missing-parent"]["confirmed_parent_count"] == 1
    bundle = jobs["left", "missing-child"]
    assert bundle["question_ids"] == ["family.father", "family.children"]
    observed = {(r["place_id"], r["record_type"]) for r in bundle["jurisdiction_checks"]}
    assert observed == {(level, kind) for level in ("example", "example.district", "example.town") for kind in RECORD_TYPES}


def test_source_checkpoints_are_gap_source_date_and_context_specific() -> None:
    """Hold a cooled or restricted source while unrelated work remains schedulable."""
    topo, state = fixture()
    saved = (
        SourceCheckpoint(
            "left", "missing-parent", "hash-left", "example.town", "civil-birth", "sample-a", "partial", "offset:3", "2026-12-13"
        ),
        SourceCheckpoint("left", "missing-parent", "hash-left", "example.town", "civil-birth", "sample-b", "partial", "offset:6"),
        SourceCheckpoint("left", "missing-parent", "stale", "example.town", "civil-birth", "sample-b", "done"),
        SourceCheckpoint("left", "missing-parent", "hash-left", "example.town", "civil-birth", "sample-private", "partial", "not-visible"),
    )
    jobs = {(row["person_id"], row["gap"]): row for row in gap_jobs(topo, state, build_registry(), saved, today=TODAY)}

    def sources(gap: Gap) -> dict[str, tuple[str, str]]:
        rows = jobs["left", gap]["jurisdiction_checks"]
        return {
            source["source_id"]: (source["status"], source["cursor"])
            for row in rows
            if (row["place_id"], row["record_type"]) == ("example.town", "civil-birth")
            for source in row["sources"]
        }

    assert sources("missing-parent") == {
        "sample-a": ("cooldown", ""),
        "sample-b": ("resume", "offset:6"),
        "sample-private": ("access-review", ""),
    }
    assert sources("missing-child")["sample-a"] == ("ready", "")
    assert sources("missing-child")["sample-b"] == ("ready", "")


def test_ambiguous_locality_stays_an_open_geographic_review() -> None:
    """Do not expand an ambiguous place to actionable source checks."""
    topo, state = fixture()
    jobs = gap_jobs(topo, state, build_registry(ambiguous=True), today=TODAY)
    assert jobs and all(job["place_review_required"] for job in jobs)
    assert all(not job["jurisdiction_checks"] for job in jobs)


def test_gap_cli_uses_only_reviewed_inputs(monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]) -> None:
    """
    Exercise CLI argument dispatch without reading a real archive or committing research.

    Args:
        monkeypatch (pytest.MonkeyPatch): Replace only the underlying archive readers.
        capsys (pytest.CaptureFixture[str]): Capture JSON emitted by the CLI.
    """
    from kinship.graph import topology
    from kinship_questions.cli.commands import gaps
    from kinship_questions.cli.main import main
    from kinship_questions.domain import jurisdictions
    from kinship_questions.workflow import state as state_module

    graph, state = fixture()
    monkeypatch.setattr(gaps, "root_for", lambda options: state.context.root)
    monkeypatch.setattr(state_module, "load_state", lambda root: state)
    monkeypatch.setattr(topology, "load_topology", lambda root: graph)
    monkeypatch.setattr(jurisdictions, "load_registry", lambda: None)
    monkeypatch.setattr(jurisdictions, "compile_registry", lambda registry: build_registry())
    assert main(["gap-plan", "--year", "1901"]) == 0
    result = json.loads(capsys.readouterr().out)
    assert result["records_written"] is False
    assert result["network_access"] is False
    assert all(job["event_year"] == 1901 for job in result["jobs"])


def test_reviewed_extended_has_no_depth_cap_and_ignores_duplicate_evidence(monkeypatch: pytest.MonkeyPatch) -> None:
    """
    Exercise a nine-edge chain, a reverse cycle, newly reviewed nodes and age/source exclusions.

    Args:
        monkeypatch (pytest.MonkeyPatch): Supply synthetic retained source fingerprints.
    """
    from kinship.research.periphery import (
        PeripheralInputs,
        PeripheralLink,
        PeripheralPerson,
    )
    from kinship_questions.workflow import gap_extended

    topology, original = fixture()
    names = tuple(f"grand-{n}" for n in range(9))
    members = tuple(
        PeripheralPerson(name, name, "synthetic", 1930, "S8", "birth and death cited", birth_year=1890, death_year=1930) for name in names
    )
    unknown = PeripheralPerson("unknown-age", "Not eligible", "synthetic", 1930, "S8", "death only", death_year=1930)
    minor = PeripheralPerson("minor", "Not eligible", "synthetic", 1930, "S8", "child record", birth_year=1920, death_year=1930)

    def link(a: str, b: str, source: str = "S7") -> PeripheralLink:
        return PeripheralLink(a, b, "parent-child", "documented", source, "synthetic locator")

    second = link(names[0], "root")
    cycle = link(names[0], names[1], "S9")
    links = tuple(link(parent, child) for parent, child in zip(names[1:], names[:-1], strict=True))

    def build(rows: tuple[PeripheralPerson, ...]) -> State:
        added = {}
        for row in rows:
            member = Person(row.id, row.name, row.branch, "", "documented")
            profile = Profile(row.id, sources=(row.source,), places=("Fixture town",))
            added[row.id] = PersonContext(member, profile, {}, f"hash-{row.id}")
        return State(
            Context(original.context.root, {**original.context.people, **added}, frozenset(added)), original.questions, (), {}, frozenset()
        )

    monkeypatch.setattr(gap_extended, "evidence_digest", lambda root, source: "synthetic-fingerprint")
    first_input = PeripheralInputs(members[:-1], (second, *links[:-1], cycle, cycle))
    first = gap_jobs(topology, build(first_input.people), build_registry(), today=TODAY, extended=first_input)
    assert names[-1] not in {row["person_id"] for row in first}
    next_input = PeripheralInputs((*members, unknown, minor), (second, *links, cycle, cycle, link("unknown-age", names[-1])))
    after = gap_jobs(topology, build(next_input.people), build_registry(), today=TODAY, extended=next_input)
    keys = {(row["person_id"], row["gap"]): row for row in after}
    assert len(after) == len(keys)
    assert {row["person_id"] for row in after if row["archive_scope"] == "reviewed-extended"} == set(names) - {names[1]}
    assert ("unknown-age", "missing-child") not in keys and ("minor", "missing-parent") not in keys
    assert keys[names[-1], "missing-parent"]["confirmed_parent_count"] == 0
    assert keys[names[0], "missing-parent"]["evidence_sources"] == ("S7", "S8", "S9")
    assert keys["root", "missing-parent"]["evidence_sources"] == ("S1", "S7")
    assert keys[names[-1], "missing-parent"]["question_ids"] == ["family.father", "family.children"]

    def denied(root: Path, source: str) -> str:
        raise ValueError("missing source")

    monkeypatch.setattr(gap_extended, "evidence_digest", denied)
    with pytest.raises(ValueError, match="missing source"):
        gap_jobs(topology, build(next_input.people), build_registry(), today=TODAY, extended=next_input)


def test_reviewed_portals_do_not_become_automatic_adapters() -> None:
    """Keep portal windows, manual checkpoints and access limits separate from executables."""
    topology, state = fixture()
    checkpoint = SourceCheckpoint(
        "left", "missing-child", "hash-left", "example.town", "civil-birth", "portal:fixture-live", "partial", "frame:3", event_year=1850
    )
    rows = gap_jobs(topology, state, build_registry(), (checkpoint,), today=TODAY, year=1850)
    single = next(row for row in rows if (row["person_id"], row["gap"]) == ("left", "missing-child"))
    check = next(
        check for check in single["jurisdiction_checks"] if (check["place_id"], check["record_type"]) == ("example.town", "civil-birth")
    )
    assert not check["executable_adapter_available"]
    assert not check["source_discovery_required"]
    assert {route["source_id"]: (route["status"], route["cursor"]) for route in check["portals"]} == {
        "portal:fixture-live": ("manual-resume", "frame:3"),
        "portal:fixture-hold": ("access-review", ""),
        "portal:fixture-restricted": ("access-review", ""),
    }
