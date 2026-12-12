"""Exercise the shared worldwide hierarchy, date-aware alias resolver and adapter bindings."""

from pathlib import Path

import pytest
from attrs import evolve
from kinship.storage.schema import Codec, schema_for
from kinship.storage.serialization import CONVERTER
from kinship_questions.domain.jurisdictions import RECORD_TYPES, JurisdictionRegistry, compile_registry, load_registry


def test_registry_compiles_every_record_type_at_every_reviewed_level() -> None:
    """Plan actual government tiers without matching same-name nodes or assuming coverage."""
    registry = load_registry()
    index = compile_registry(registry)
    assert Codec(JurisdictionRegistry).decode(CONVERTER.unstructure(registry)) == registry
    assert schema_for(JurisdictionRegistry)["$ref"] == "#/$defs/JurisdictionRegistry"
    assert index.candidates("Albion") == ("us-ny-orleans-albion-town", "us-ny-orleans-albion-village")
    assert index.candidates("  BAVARIA ") == ("de-bayern",)
    checks = index.plan("us-ny-orleans-albion-town", 1900)
    assert len(checks) == len(RECORD_TYPES) * 4
    assert {row.record for row in checks if row.place == "us-ny-orleans"} == set(RECORD_TYPES)
    death = next(row for row in checks if row.place == "us-ny" and row.record == "civil-death")
    assert death.adapters == ("ny-death-soda",)
    assert not next(row for row in checks if row.place == "us-ny-orleans" and row.record == "civil-death").adapters
    repo = Path(__file__).resolve().parents[1]
    assert all((repo / adapter.path).is_file() for adapter in registry.adapters)


def test_invalid_jurisdiction_script_bindings_fail_closed() -> None:
    """Unknown adapters, duplicate jurisdictions and escaping paths cannot become runnable targets."""
    registry = load_registry()
    with pytest.raises(ValueError, match="unknown adapter"):
        compile_registry(evolve(registry, adapters=()))
    with pytest.raises(ValueError, match="Invalid jurisdiction"):
        compile_registry(evolve(registry, roots=(*registry.roots, registry.roots[0])))
    with pytest.raises(ValueError, match="script metadata"):
        compile_registry(evolve(registry, adapters=(evolve(registry.adapters[0], path="../outside.py"), *registry.adapters[1:])))


def test_pescara_uses_the_event_era_authority_path() -> None:
    """The province predates the operating regional government."""
    index = compile_registry(load_registry())
    assert index.candidates("Provincia di Pescara", 1926) == ()
    for year in (1927, 1950, 1969):
        assert index.candidates("Provincia di Pescara", year) == ("it-pescara-1927-1969",)
        assert {row.place for row in index.plan("it-pescara-1927-1969", year)} == {"it", "it-pescara-1927-1969"}
    for year in (1970, 2000):
        assert index.candidates("Provincia di Pescara", year) == ("it-pescara",)
        assert {row.place for row in index.plan("it-pescara", year)} == {"it", "it-abruzzo", "it-pescara"}
    assert index.candidates("Pescara") == ("it-pescara", "it-pescara-1927-1969")


def test_canada_plans_official_routes_at_their_actual_custody_level() -> None:
    """Every province/territory is routed; a named local child does not imply coverage."""
    registry = load_registry()
    index = compile_registry(registry)
    canada = index.paths["ca"][-1]
    assert {child.id for child in canada.children} == {
        "ca-ab",
        "ca-bc",
        "ca-mb",
        "ca-nb",
        "ca-nl",
        "ca-ns",
        "ca-nt",
        "ca-nu",
        "ca-on",
        "ca-pe",
        "ca-qc",
        "ca-sk",
        "ca-yt",
    }
    assert index.candidates("Québec") == index.candidates("Quebec") == ("ca-qc",)
    assert index.candidates("Montréal") == index.candidates("Montreal") == ("ca-qc-montreal",)
    for child in canada.children:
        checks = index.plan(child.id)
        for vital in ("civil-birth", "civil-marriage", "civil-death"):
            check = next(row for row in checks if row.place == child.id and row.record == vital)
            assert check.portals
            assert all(portal.url.startswith("https://") and portal.limits for portal in check.portals)
        assert all(not row.adapters for row in checks)
    checks = index.plan("ca-qc-montreal")
    assert len(checks) == len(RECORD_TYPES) * 3
    birth = {row.place: row for row in checks if row.record == "civil-birth"}
    assert {portal.access for portal in birth["ca-qc"].portals} == {"finding-aid", "restricted-request"}
    assert "Directeur de l’état civil" in {portal.authority for portal in birth["ca-qc"].portals}
    assert not birth["ca-qc-montreal"].portals
    local = next(row for row in checks if row.place == "ca-qc-montreal" and row.record == "personal-papers")
    assert local.portals[0].authority == "Archives de Montréal (Ville de Montréal)"


def test_module_names_and_portals_are_validated_without_importing() -> None:
    """Official names stay localized, but unsafe identifiers and references are rejected."""
    registry = load_registry()
    index = compile_registry(registry)
    assert index.scripts["ny-death-soda"].module == "kinship.research.vitals.ny_death"
    for bad in ("québec.vitals", "canada.class", "lib..archive", "lib.4archive", "../source"):
        adapter = evolve(registry.adapters[0], module=bad)
        with pytest.raises(ValueError, match="script metadata"):
            compile_registry(evolve(registry, adapters=(adapter, *registry.adapters[1:])))
    canada = index.paths["ca"][-1]
    assert canada.portals
    bad_portal = evolve(canada.portals[0], url="https://user@example.org")
    with pytest.raises(ValueError, match="official portal"):
        compile_registry(evolve(registry, roots=(evolve(canada, portals=(bad_portal,)),)))


def test_cli_exposes_manual_portals_without_script_bindings(capsys: pytest.CaptureFixture[str]) -> None:
    """The user-facing planner uses the same compiled schema and remains offline."""
    import json

    from kinship_questions.cli.main import main

    assert main(["jurisdiction-plan", "--place", "ca-sk"]) == 0
    plan = json.loads(capsys.readouterr().out)
    assert plan["scripts"] == {}
    birth = next(row for row in plan["checks"] if row["place"] == "ca-sk" and row["record"] == "civil-birth")
    assert birth["portals"][0]["access"] == "public-index"


def test_historical_and_paused_canadian_routes_do_not_look_like_negative_searches() -> None:
    """Check distinct Nova Scotia and Nunavut date routes and a PEI outage."""
    index = compile_registry(load_registry())

    def portals(place: str, record: str, year: int) -> set[str]:
        row = next(item for item in index.plan(place, year) if item.place == place and item.record == record)
        return {portal.id for portal in row.portals}

    assert "ns-delayed-births" in portals("ca-ns", "civil-birth", 1882)
    assert "ns-routine-births" not in portals("ca-ns", "civil-birth", 1882)
    assert "ns-church-records" in portals("ca-ns", "religious", 1882)
    assert "ns-routine-births" in portals("ca-ns", "civil-birth", 1910)
    assert portals("ca-nu", "civil-birth", 1998) == {"nu-pre-1999-nwt-birth"}
    assert portals("ca-nu", "civil-birth", 1999) == {"nu-pre-1999-nwt-birth", "nu-vital-statistics"}
    assert portals("ca-nu", "civil-birth", 2000) == {"nu-vital-statistics"}
    pei = next(row for row in index.plan("ca-pe", 1882) if row.place == "ca-pe" and row.record == "civil-birth")
    assert next(portal for portal in pei.portals if portal.id == "pe-public-archives-online").status == "paused"
