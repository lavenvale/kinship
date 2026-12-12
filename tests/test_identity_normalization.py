"""Exercise exact-name parent-supported deduplication on fictional records only."""

import pytest
from attrs import evolve
from kinship.compiler.identities import IdentityAliasGroup, normalize_duplicate_identities
from kinship.domain.events import LifeEvent, Lifespan
from kinship.domain.people import Person
from kinship.domain.relationships import Relationship
from kinship.domain.types import EvidenceStatus, RelationshipKind
from kinship.graph.topology import RelationshipClaim, Topology

SOURCES = frozenset(("S1", "S2", "S3"))


def person(person_id: str, name: str) -> Person:
    return Person(person_id, name, "fictional", "", "documented")


def claim(
    selector: str,
    parent: str,
    child: str,
    *,
    kind: RelationshipKind = "parent-child",
    status: EvidenceStatus = "documented",
    sources: tuple[str, ...] = ("S1",),
) -> RelationshipClaim:
    return RelationshipClaim(Relationship(parent, child, kind, status, sources), selector)


@pytest.fixture
def duplicate_family() -> Topology:
    return Topology(
        (
            person("parent", "Ari Example"),
            person("b", " Zoë   Example "),
            person("a", "ZOE\u0308 EXAMPLE"),
        ),
        (),
        (),
        (
            claim("source/b", "parent", "b", sources=("S1", "S3")),
            claim("source/a", "parent", "a", sources=("S2",)),
        ),
    )


def normalize(
    topology: Topology,
    timelines: dict[str, tuple[LifeEvent, ...]] | None = None,
    lifespans: dict[str, Lifespan] | None = None,
    restricted: frozenset[str] = frozenset(),
) -> tuple[IdentityAliasGroup, ...]:
    return normalize_duplicate_identities(
        topology, frozenset(person.id for person in topology.people) - restricted, SOURCES, timelines or {}, lifespans or {}
    )


def test_exact_name_and_cited_direct_parent_preserve_every_alias(duplicate_family: Topology) -> None:
    expected = (IdentityAliasGroup("a", ("a", "b"), ("parent",), ("S1", "S2", "S3"), ("source/a", "source/b")),)
    assert normalize(duplicate_family) == expected
    assert (
        normalize(evolve(duplicate_family, people=duplicate_family.people[::-1], relationships=duplicate_family.relationships[::-1]))
        == expected
    )
    assert tuple(p.id for p in duplicate_family.people) == ("parent", "b", "a")


@pytest.mark.parametrize("role,verb", [("birth", "Born"), ("death", "Died")])
def test_disputed_distinct_lifespan_dates_do_not_merge_reused_names(duplicate_family: Topology, role: str, verb: str) -> None:
    timelines: dict[str, tuple[LifeEvent, ...]] = {
        "a": (LifeEvent("1810-02-03", f"{verb} in a recorded location.", "recorded", ["S1"]),),
        "b": (LifeEvent("1810-02-04", f"{verb} in a recorded location.", "disputed", ["S2"]),),
    }
    register = {
        key: Lifespan(["S1"], birth_year=1810 if role == "birth" else None, death_year=1810 if role == "death" else None)
        for key in ("a", "b")
    }
    assert normalize(duplicate_family, timelines, register) == ()
    assert normalize(duplicate_family, {"a": timelines["a"]}, register)


def test_birth_after_other_death_does_not_merge_reused_names(duplicate_family: Topology) -> None:
    assert normalize(duplicate_family, lifespans={"a": Lifespan(["S1"], birth_year=1813), "b": Lifespan(["S2"], death_year=1811)}) == ()


def test_same_name_cousins_do_not_merge_by_a_shared_grandparent(duplicate_family: Topology) -> None:
    topology = evolve(
        duplicate_family,
        people=(*duplicate_family.people, person("other", "Other Parent"), person("ancestor", "Older Parent")),
        relationships=(
            claim("p-a", "parent", "a"),
            claim("p-b", "other", "b"),
            claim("g-a", "ancestor", "a", kind="grandparent-grandchild"),
            claim("g-b", "ancestor", "b", kind="grandparent-grandchild"),
        ),
    )
    assert normalize(topology) == ()


@pytest.mark.parametrize(
    "kind,status,citations",
    [
        ("adoptive-parent-child", "documented", ("S1",)),
        ("step-parent-stepchild", "documented", ("S1",)),
        ("parent-child", "family-reported", ("S1",)),
        ("parent-child", "documented", ()),
        ("parent-child", "documented", ("unknown",)),
    ],
)
def test_unqualified_parentage_and_unregistered_citations_do_not_merge(
    duplicate_family: Topology, kind: RelationshipKind, status: EvidenceStatus, citations: tuple[str, ...]
) -> None:
    topology = evolve(
        duplicate_family,
        relationships=(duplicate_family.relationships[0], claim("p-a", "parent", "a", kind=kind, status=status, sources=citations)),
    )
    assert normalize(topology) == ()


def test_distinct_relationship_or_conflicting_second_parents_prevents_merge(duplicate_family: Topology) -> None:
    assert (
        normalize(evolve(duplicate_family, relationships=(*duplicate_family.relationships, claim("siblings", "a", "b", kind="sibling"))))
        == ()
    )
    topology = evolve(
        duplicate_family,
        people=(*duplicate_family.people, person("other-a", "Parent A"), person("other-b", "Parent B")),
        relationships=(*duplicate_family.relationships, claim("other-a", "other-a", "a"), claim("other-b", "other-b", "b")),
    )
    assert normalize(topology) == ()


@pytest.mark.parametrize("restricted", [frozenset({"a"}), frozenset({"b"}), frozenset({"parent"})])
def test_restricted_identity_or_supporting_parent_never_enters_a_group(duplicate_family: Topology, restricted: frozenset[str]) -> None:
    assert normalize(duplicate_family, restricted=restricted) == ()


def test_ambiguous_transitive_group_is_never_resolved_by_input_order(duplicate_family: Topology) -> None:
    topology = evolve(
        duplicate_family,
        people=(*duplicate_family.people, person("c", "Zoë Example"), person("second", "Other Parent")),
        relationships=(*duplicate_family.relationships, claim("second-b", "second", "b"), claim("second-c", "second", "c")),
    )
    assert normalize(topology) == ()
    assert normalize(evolve(topology, relationships=topology.relationships[::-1])) == ()
