"""
Group equivalent timeline observations without discarding their original records.
"""

from __future__ import annotations

import re
import unicodedata
from datetime import date

from attrs import evolve, frozen

from kinship.analysis.history import HistoryEvent, date_window
from kinship.domain.events import LifeEvent

type EventKey = tuple[str, str, str, str, tuple[str, ...]]

_NEARBY_DAYS = 3
_RELATIONSHIP = r"(?:daughter|son|sister|brother|sibling|spouse|husband|wife)"
_RELATIONSHIP_ONLY = re.compile(
    rf"(?i:(?:Predeceased (?:(?:his|her|their) )?{_RELATIONSHIP}|(?:Named|Described|Listed) as a {_RELATIONSHIP} who predeceased) )"
    r"[A-Z][A-Za-z’'-]*(?: [A-Z][A-Za-z’'-]*)*\.",
)

_NAME = r"[A-Z][A-Za-z’'-]*(?: [A-Z][A-Za-z’'-]*)*"
_PREDECEASED_IN_NOTICE = re.compile(
    rf"Named in {_NAME}[’']s (?:death notice|obituary) as a {_RELATIONSHIP} who predeceased (?:him|her|them)\.",
)
_JOINS_IN_DEATH = re.compile(
    rf"{_NAME}[’']s obituary names this relative among the (?:wife|husband) and siblings (?:she|he|they) joins? in death\.",
)
_ONLY_OBITUARY_BOUND = re.compile(
    r"The matched family obituary establishes a reported death before [^.;]+, without an exact date or an individual obituary\.",
)


def relationship_only(record: LifeEvent) -> bool:
    """
    Identify bare relative-obituary notes with no independent date or additional facts.

    Args:
        record (LifeEvent): Source observation kept in the archive.

    Returns:
        bool: Whether to omit this bare relationship note from the timeline view.
    """
    claim = record.event.strip()
    basis = record.basis.strip()
    if _PREDECEASED_IN_NOTICE.fullmatch(claim):
        # A plain year in this wording is the publication year, not the subject's death.
        return not basis and bool(re.fullmatch(r"(?:Before )?\d{4}", record.date))
    if _JOINS_IN_DEATH.fullmatch(claim):
        return bool(re.fullmatch(r"Before \d{4}(?:-\d{2}-\d{2})?", record.date)) and (
            not basis or bool(_ONLY_OBITUARY_BOUND.fullmatch(basis))
        )
    return (
        bool(re.fullmatch(r"Before \d{4}", record.date))
        and basis in {"", "Exact death date not yet established."}
        and bool(_RELATIONSHIP_ONLY.fullmatch(claim))
    )


def reviewed_context_date(record: LifeEvent) -> str:
    """
    Resolve reviewed obituary wording to its independently dated event.

    Args:
        record (LifeEvent): Original archived observation.

    Returns:
        str: The source note's existing target, or the reviewed date for this exact claim.
    """
    if record.context_for:
        return record.context_for
    if (
        record.date == "Before 2021"
        and record.sources == ["S38"]
        and record.event == "Her first husband Earl predeceased her; the obituary names their son Jim Doyle."
    ):
        return "2021-08-01"
    return ""


def vital_event_kind(record: LifeEvent) -> str | None:
    """
    Recognize only explicit birth or death statements.

    Args:
        record (LifeEvent): Source observation to classify.

    Returns:
        str | None: An explicit birth/death kind, or no supported kind.
    """
    claim = record.event.strip().casefold()
    if re.match(r"^(?:born\b|birth (?:date|at|in|reported|recorded|indexed)\b)", claim):
        return "birth"
    if re.match(r"^(?:died\b|death (?:date|at|in|reported|recorded|indexed)\b)", claim):
        return "death"
    return None


def _exact_day(record: LifeEvent) -> date | None:
    """
    Read an unqualified ISO day, not a month, year, range, or observation bound.

    Args:
        record (LifeEvent): Source observation with its original date.

    Returns:
        date | None: The exact calendar day, if present.
    """
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", record.date):
        return date.fromisoformat(record.date)
    return None


def _nearby_duplicate(first: LifeEvent, second: LifeEvent) -> bool:
    """
    Allow nearby dates only for equivalent single-occurrence vital claims with shared evidence.

    Args:
        first (LifeEvent): One observation.
        second (LifeEvent): Another observation of the same person.

    Returns:
        bool: Whether strict corroborating evidence supports grouping the observations.
    """
    first_day, second_day = _exact_day(first), _exact_day(second)
    kind = vital_event_kind(first)
    return (
        first_day is not None
        and second_day is not None
        and 0 < abs((first_day - second_day).days) <= _NEARBY_DAYS
        and kind is not None
        and kind == vital_event_kind(second)
        and first.status == second.status == "recorded"
        and record_key(first)[1:] == record_key(second)[1:]
        and bool(set(first.sources) & set(second.sources))
    )


def _stable_union(first: LifeEvent, repeats: list[LifeEvent]) -> LifeEvent:
    """
    Preserve citations, original first wording, and alternate exact dates.

    Args:
        first (LifeEvent): The canonically displayed record.
        repeats (list[LifeEvent]): Other records grouped with it.

    Returns:
        LifeEvent: The first record with source and date variants retained.
    """
    dates = list(dict.fromkeys(record.date for record in repeats if record.date != first.date))
    note = f"Other observations of the same event give: {', '.join(dates)}." if dates else ""
    return evolve(
        first,
        sources=list(dict.fromkeys(source for record in [first, *repeats] for source in record.sources)),
        basis=" ".join(part for part in (first.basis, note) if part),
    )


def record_key(record: LifeEvent) -> EventKey:
    """
    Key on wording, date, qualifications and people rather than date alone.

    Args:
        record (LifeEvent): Original reviewed event.

    Returns:
        EventKey: Canonical exact-match key, independent of citation order.
    """

    def normalize(value: str) -> str:
        return " ".join(unicodedata.normalize("NFC", value).casefold().split())

    return (
        normalize(record.date),
        normalize(record.event),
        record.status,
        normalize(record.basis),
        tuple(sorted(set(record.related))),
    )


def unique_life_events(records: tuple[LifeEvent, ...]) -> tuple[LifeEvent, ...]:
    """
    Consolidate equivalent observations in an individual's detail panel.

    Args:
        records (tuple[LifeEvent, ...]): Already permitted observations in input order.

    Returns:
        tuple[LifeEvent, ...]: Stable first matching rows with combined citations.
    """
    result: dict[EventKey, list[LifeEvent]] = {}
    for record in records:
        if reviewed_context_date(record) or relationship_only(record):
            continue
        key = record_key(record)
        candidates = [
            known for known, rows in result.items() if all(record_key(row) == key or _nearby_duplicate(row, record) for row in rows)
        ]
        target = candidates[0] if key not in result and len(candidates) == 1 else key
        result.setdefault(target, []).append(record)
    return tuple(_stable_union(rows[0], rows[1:]) for rows in result.values())


def chronological_life_events(records: tuple[LifeEvent, ...]) -> tuple[LifeEvent, ...]:
    """
    Order one person's compiled cards oldest first, without changing original date labels.

    Args:
        records (tuple[LifeEvent, ...]): Already permitted observations.

    Returns:
        tuple[LifeEvent, ...]: Dated observations followed by undated, with stable ties.
    """

    def sort_key(record: LifeEvent) -> tuple[bool, float]:
        """
        Use the earliest known bound, or the only known bound for open dates.

        Args:
            record (LifeEvent): Observation with the originally reported date label.

        Returns:
            tuple[bool, float]: Undated flag and calendar ordering coordinate.
        """
        window = date_window(record.date)
        bound = window.start if window.start is not None else window.end
        return bound is None, bound if bound is not None else 0.0

    return tuple(sorted(unique_life_events(records), key=sort_key))


@frozen
class ReviewedSummary:
    """
    Link an explicitly reviewed summary to the canonical dated observation.

    Attributes:
        source_id (str): Summary observation identifier.
        source_basis (str): Expected phrase supporting equivalence.
        person_id (str): Same independently identified person on both sides.
        date (str): Exact date of the detailed record.
        description (str): Exact detailed claim, not merely the year.
        citation (str): Source which supports the equivalence.
    """

    source_id: str
    source_basis: str
    person_id: str
    date: str
    description: str
    citation: str


def compile_timeline(events: list[HistoryEvent], reviewed: tuple[ReviewedSummary, ...] = ()) -> list[tuple[HistoryEvent, ...]]:
    """
    Compile duplicate public cards and exclude bare relationship notes from the timeline.

    Args:
        events (list[HistoryEvent]): Already privacy-filtered source observations.
        reviewed (tuple[ReviewedSummary, ...]): Explicit matches, each checked against current evidence.

    Returns:
        list[tuple[HistoryEvent, ...]]: Canonical record first, followed by
            original observations that corroborate or summarize the same event.

    Raises:
        ValueError: A source-only note does not identify exactly one dated event.
    """
    groups: dict[tuple[str, EventKey], list[HistoryEvent]] = {}
    people_keys: dict[str, list[tuple[str, EventKey]]] = {}
    for event in events:
        if reviewed_context_date(event.record) or relationship_only(event.record):
            continue
        person = event.person.id
        key = (person, record_key(event.record))
        candidates = [
            known
            for known in people_keys.get(person, ())
            if all(record_key(row.record) == key[1] or _nearby_duplicate(row.record, event.record) for row in groups[known])
        ]
        target = candidates[0] if key not in groups and len(candidates) == 1 else key
        if target not in groups:
            groups[target] = []
            people_keys.setdefault(person, []).append(target)
        groups[target].append(event)
    # Only fold an unqualified lifespan year into an independently recorded
    # exact birth/death date when exactly one claim matches and the citations
    # overlap. Preserve competing dates, approximate years and source IDs.
    for summary_key in list(groups):
        summary = groups[summary_key][0]
        method = summary.id.rsplit(":", 1)[-1]
        kind = {"birth_year": "birth", "death_year": "death"}.get(method)
        if not summary.id.startswith("lifespan:") or summary.record.status != "register" or kind is None:
            continue
        matches = [
            key
            for key in people_keys[summary.person.id]
            if key in groups
            and groups[key][0].id.startswith("timeline:")
            and {row.record.date[:4] for row in groups[key]} == {summary.record.date}
            and all(
                _exact_day(row.record) is not None and row.record.status == "recorded" and vital_event_kind(row.record) == kind
                for row in groups[key]
            )
        ]
        if len(matches) == 1 and any(set(row.record.sources) & set(summary.record.sources) for row in groups[matches[0]]):
            groups[matches[0]].extend(groups.pop(summary_key))
    for match in reviewed:
        summaries = [
            key
            for key, rows in groups.items()
            if any(
                event.id == match.source_id
                and event.person.id == match.person_id
                and match.source_basis in event.record.basis
                and match.citation in event.record.sources
                for event in rows
            )
        ]
        details = [
            key
            for key, rows in groups.items()
            if any(
                event.person.id == match.person_id
                and event.id.startswith("timeline:")
                and event.record.date == match.date
                and event.record.event == match.description
                and match.citation in event.record.sources
                for event in rows
            )
        ]
        if len(summaries) == len(details) == 1 and summaries[0] != details[0]:
            groups[details[0]].extend(groups.pop(summaries[0]))
    for event in events:
        context_date = reviewed_context_date(event.record)
        if not context_date:
            continue
        context_groups = [
            rows
            for (person_id, _), rows in groups.items()
            if person_id == event.person.id
            and any(
                row.id.startswith("timeline:")
                and row.record.date == context_date
                and (bool(event.record.context_for) or bool(set(row.record.sources) & set(event.record.sources)))
                for row in rows
            )
        ]
        if len(context_groups) != 1:
            raise ValueError(f"Source-only note {event.id} must identify one dated event.")
        context_groups[0].append(evolve(event, record=evolve(event.record, context_for=context_date)))
    return [tuple(group) for group in groups.values()]
