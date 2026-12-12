"""Compile reviewed jurisdiction trees into bounded record-discovery plans."""

from __future__ import annotations

import json
import keyword
import re
import unicodedata
from importlib.resources import files
from pathlib import PurePosixPath
from typing import Literal, Protocol, cast, get_args
from urllib.parse import urlsplit

from attrs import field, frozen
from kinship.storage.schema import Codec

RecordType = Literal[
    "civil-birth",
    "civil-marriage",
    "civil-death",
    "religious",
    "census-household",
    "land-tax",
    "probate-notarial",
    "court-prison",
    "business-work",
    "school",
    "medical-institutional",
    "poor-relief",
    "military",
    "consular",
    "migration-citizenship",
    "press-directories",
    "cemetery",
    "personal-papers",
]
RECORD_TYPES = cast(tuple[RecordType, ...], get_args(RecordType))

PortalAccess = Literal["public-index", "manual-index", "finding-aid", "restricted-request"]


@frozen
class Portal:
    """Reviewed official discovery route; a portal is not an executable adapter."""

    id: str
    authority: str
    url: str
    access: PortalAccess
    records: tuple[RecordType, ...]
    limits: str
    status: Literal["available", "paused"] = "available"
    years: tuple[tuple[int, int | None], ...] = ()


@frozen
class AdapterRequest:
    """A caller-reviewed search, bounded before passing it to a real implementation."""

    place: str
    record: RecordType
    terms: tuple[str, ...]
    limit: int
    year: int | None = None


@frozen
class SourceLead:
    """A result is a locator to review, never automatic evidence of identity."""

    url: str
    locator: str


class PythonAdapter(Protocol):
    """Optional uniform entrypoint for new importable, registered Python adapters."""

    def lookup(self, request: AdapterRequest, /) -> tuple[SourceLead, ...]:
        """Return bounded leads, respecting provider limits and access restrictions."""
        ...


@frozen
class Adapter:
    """Describe a tracked script, not an instruction to execute it."""

    id: str
    path: str
    stages: tuple[Literal["discover", "query", "pull", "parse", "interpret"], ...]
    records: tuple[RecordType, ...]
    source: str
    access: Literal["public-api", "public-form", "public-file", "offline-only", "restricted"]
    limits: str
    module: str | None = None


@frozen
class Jurisdiction:
    """Keep native levels and aliases; historical parent mappings can use dated nodes."""

    id: str
    name: str
    kind: Literal["country", "historical-polity", "regional", "district", "local", "parish", "special"]
    local_type: str
    aliases: tuple[str, ...] = ()
    from_year: int | None = None
    through_year: int | None = None
    adapters: tuple[str, ...] = ()
    children: tuple[Jurisdiction, ...] = ()
    portals: tuple[Portal, ...] = ()


@frozen
class JurisdictionRegistry:
    """Versioned contract for worldwide tree overlays and script bindings."""

    version: Literal[1]
    roots: tuple[Jurisdiction, ...]
    adapters: tuple[Adapter, ...] = ()


@frozen
class RecordCheck:
    """One unchecked record type at one custody level, with optional known tooling."""

    place: str
    record: RecordType
    adapters: tuple[str, ...]
    portals: tuple[Portal, ...] = ()


@frozen
class JurisdictionIndex:
    """Read-only compiler index; a same-name match is not a proven identity."""

    paths: dict[str, tuple[Jurisdiction, ...]] = field(factory=dict)
    scripts: dict[str, Adapter] = field(factory=dict)

    def candidates(self, name: str, year: int | None = None) -> tuple[str, ...]:
        """Return every scoped alias match, retaining ambiguity and original labels."""
        key = normalize(name)
        return tuple(
            sorted(
                place
                for place, path in self.paths.items()
                if key
                and any(key == normalize(alias) for alias in (path[-1].name, *path[-1].aliases))
                and all(in_window(part, year) for part in path)
            )
        )

    def plan(self, place: str, year: int | None = None) -> tuple[RecordCheck, ...]:
        """Expand every record type at every ancestor of an explicitly chosen location."""
        if place not in self.paths or not all(in_window(part, year) for part in self.paths[place]):
            raise ValueError("Use a reviewed jurisdiction ID valid for the evidence date")
        return tuple(
            RecordCheck(
                node.id,
                record,
                tuple(key for key in node.adapters if record in self.scripts[key].records),
                tuple(portal for portal in node.portals if record in portal.records and portal_matches_year(portal, year)),
            )
            for node in self.paths[place]
            for record in RECORD_TYPES
        )


def normalize(name: str) -> str:
    """Normalize a lookup key without changing retained evidence text."""
    letters = "".join(ch for ch in unicodedata.normalize("NFKD", name.casefold()) if not unicodedata.combining(ch))
    return " ".join(re.findall(r"[^\W_]+", letters))


def in_window(place: Jurisdiction, year: int | None) -> bool:
    """Missing years narrow nothing; historical aliases remain candidates."""
    return year is None or (place.from_year or 1) <= year <= (place.through_year or 9999)


def portal_matches_year(portal: Portal, year: int | None) -> bool:
    """Select reviewed routing windows, not a promise that every year is online."""
    return year is None or not portal.years or any(start <= year <= (end or 9999) for start, end in portal.years)


def public_https(url: str) -> bool:
    """Require an HTTPS reference with no embedded credentials."""
    parsed = urlsplit(url)
    return parsed.scheme == "https" and bool(parsed.hostname) and parsed.username is None


def python_module_name(module: str) -> bool:
    """Validate dotted ASCII Python imports independently of localized display names."""
    return all(re.fullmatch(r"[A-Za-z_][A-Za-z_0-9]*", part) and not keyword.iskeyword(part) for part in module.split("."))


def compile_registry(registry: JurisdictionRegistry) -> JurisdictionIndex:
    """Reject duplicate IDs, escaped paths, invalid dates and dangling script bindings."""
    scripts: dict[str, Adapter] = {}
    for script in registry.adapters:
        path = PurePosixPath(script.path)
        if (
            not script.id
            or script.id in scripts
            or path.is_absolute()
            or ".." in path.parts
            or not path.suffix
            or not script.stages
            or not script.records
            or not public_https(script.source)
            or (script.module is not None and (path.suffix != ".py" or not python_module_name(script.module)))
            or not script.limits.strip()
        ):
            raise ValueError(f"Invalid jurisdiction script metadata: {script.id}")
        scripts[script.id] = script
    paths: dict[str, tuple[Jurisdiction, ...]] = {}
    portal_ids: set[str] = set()

    def visit(node: Jurisdiction, parent: tuple[Jurisdiction, ...]) -> None:
        if (
            not re.fullmatch(r"[a-z0-9]+(?:[-.:][a-z0-9]+)*", node.id)
            or node.id in paths
            or not node.name.strip()
            or not node.local_type.strip()
            or (node.from_year is not None and not 1 <= node.from_year <= 9999)
            or (node.through_year is not None and not 1 <= node.through_year <= 9999)
            or (node.from_year or 1) > (node.through_year or 9999)
            or not set(node.adapters) <= scripts.keys()
        ):
            raise ValueError(f"Invalid jurisdiction or unknown adapter: {node.id}")
        for portal in node.portals:
            if (
                not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", portal.id)
                or portal.id in portal_ids
                or not portal.authority.strip()
                or not public_https(portal.url)
                or not portal.records
                or len(set(portal.records)) != len(portal.records)
                or not portal.limits.strip()
                or any(not 1 <= start <= (end if end is not None else 9999) <= 9999 for start, end in portal.years)
            ):
                raise ValueError(f"Invalid official portal metadata: {portal.id}")
            portal_ids.add(portal.id)
        paths[node.id] = (*parent, node)
        for child in node.children:
            visit(child, paths[node.id])

    for root in registry.roots:
        if root.kind not in {"country", "historical-polity"}:
            raise ValueError("Jurisdiction roots must be countries or historical polities")
        visit(root, ())
    return JurisdictionIndex(paths, scripts)


def load_registry() -> JurisdictionRegistry:
    """Read the project's single packaged jurisdiction registry without external access."""
    with files("kinship_questions").joinpath("jurisdictions.json").open(encoding="utf-8") as stream:
        return Codec(JurisdictionRegistry).decode(json.load(stream))
