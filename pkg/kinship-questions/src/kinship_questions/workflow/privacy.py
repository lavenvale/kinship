"""Define research eligibility without loosening public publication scope."""

from __future__ import annotations

from datetime import date
from typing import TYPE_CHECKING

from kinship_questions.exceptions import QuestionError
from kinship_questions.workflow.context import evidence_digest

if TYPE_CHECKING:
    from pathlib import Path

    from kinship_questions.workflow.context import Context, PersonContext

VITAL_QUESTIONS = frozenset({"vital.birth-date", "vital.birth-place", "family.father", "family.mother", "family.marriages"})
OLDER_QUESTIONS = frozenset({"life.public-office", "work.occupations", "military.service"})


def years_before(day: date, years: int) -> date:
    """Subtract whole calendar years, clamping Feb. 29 to Feb. 28."""
    try:
        return day.replace(year=day.year - years)
    except ValueError:
        return day.replace(year=day.year - years, day=28)


def possibly_underage(person: PersonContext, today: date) -> bool:
    """Protect recent birth years, including age ranges that might include a minor."""
    lifespan = person.payload.get("lifespan")
    if not isinstance(lifespan, dict):
        return False
    death = lifespan.get("death_year")
    if type(death) is int and not lifespan.get("estimated_death") and death < years_before(today, 18).year:
        return False
    bounds = lifespan.get("birth_year_range")
    last_year = bounds[-1] if isinstance(bounds, (list, tuple)) and bounds else lifespan.get("birth_year")
    # A year equal to the boundary cannot establish that the eighteenth birthday has passed.
    return type(last_year) is int and last_year >= years_before(today, 18).year


def standard_research(person: PersonContext) -> bool:
    """Keep restricted profiles and possible minors out of normal questionnaire output."""
    return person.profile.search_allowed and not possibly_underage(person, date.today())


POLICE_QUESTIONS = frozenset({"police.appointment", "police.service", "police.document-role", "police.disposition"})
COURT_QUESTIONS = frozenset({"police.document-role", "police.disposition"})
POLICE_CUTOFF_YEAR = 1975
COURT_PENDING = "Private research only; no case findings are stored in the tracked questionnaire."
COURT_NEXT_STEP = "Review the allowed historical source route and keep any findings in private research notes."
POLICE_SKIPPED = "This historical question was skipped based on the retained research scope; no search was made."
POLICE_LOCAL_COVERAGE = "Local eligibility check only; no archival search."
POLICE_SCOPE_REASON = "This question requires an already documented deceased identity and a documented pre-1975 lifetime."


def police_scope_reason(context: Context, person_id: str, question_id: str) -> str:
    """
    Check eligibility from retained records only, without researching new subjects.

    Args:
        context (Context): Current archive evidence.
        person_id (str): Independent person or reviewed Extended identity.
        question_id (str): Declared obligation being considered.

    Returns:
        str: Reason to skip when out of scope, or an empty string.
    """
    if question_id not in POLICE_QUESTIONS:
        return ""
    person = context.people[person_id]
    if not person.profile.search_allowed:
        return POLICE_SCOPE_REASON if question_id in COURT_QUESTIONS else person.profile.reason or POLICE_SCOPE_REASON
    lifespan = person.payload.get("lifespan")
    if (
        not standard_research(person)
        or person.person.status not in {"documented", "transcription-supported"}
        or not isinstance(lifespan, dict)
        or lifespan.get("estimated_death")
    ):
        return POLICE_SCOPE_REASON
    death = lifespan.get("death_year")
    death_range = lifespan.get("death_year_range")
    birth = lifespan.get("birth_year")
    earliest_death = death
    if death is None and isinstance(death_range, (list, tuple)) and len(death_range) == 2:
        earliest_death, death = death_range
    # For reviewed Extended identities, preserve the existing adult historical
    # gate: a deceased-by ceiling is not evidence of age at death.
    if person_id in context.peripheral and (type(birth) is not int or type(earliest_death) is not int or earliest_death - birth <= 18):
        return POLICE_SCOPE_REASON
    if (
        type(death) is not int
        or not 1 <= death <= date.today().year
        or (
            death >= POLICE_CUTOFF_YEAR
            and (lifespan.get("estimated_birth") or type(birth) is not int or not 1 <= birth < POLICE_CUTOFF_YEAR)
        )
    ):
        return POLICE_SCOPE_REASON
    sources = person.profile.sources if person_id in context.peripheral else lifespan.get("sources")
    if not isinstance(sources, (list, tuple)) or not sources:
        return POLICE_SCOPE_REASON
    try:
        for source in sources:
            if not isinstance(source, str) or not source.startswith("S") or not source[1:].isdigit():
                return POLICE_SCOPE_REASON
            evidence_digest(context.root, source)
    except (OSError, QuestionError):
        return POLICE_SCOPE_REASON
    return ""


def verified_adult(person: PersonContext, root: Path, today: date) -> bool:
    """Require a cited, non-estimated birth endpoint that is at least 18 years old."""
    lifespan = person.payload.get("lifespan")
    if not isinstance(lifespan, dict) or lifespan.get("estimated_birth"):
        return False
    year = lifespan.get("birth_year")
    bounds = lifespan.get("birth_year_range")
    if bounds is not None:
        if (
            not isinstance(bounds, (list, tuple))
            or len(bounds) != 2
            or any(type(bound) is not int for bound in bounds)
            or not 1 <= bounds[0] <= bounds[1] <= 9999
            or year is not None
        ):
            return False
        year = bounds[1]
    if type(year) is not int or not 1 <= year <= 9999:
        return False
    # A year-only source allows any birthday through December 31 of that year.
    if date(year, 12, 31) > years_before(today, 18):
        return False
    source_ids = lifespan.get("sources")
    if not isinstance(source_ids, (list, tuple)) or not source_ids:
        return False
    try:
        for source in source_ids:
            if not isinstance(source, str) or not source.startswith("S") or not source[1:].isdigit():
                return False
            evidence_digest(root, source)
    except (OSError, QuestionError):
        return False
    return True


def private_questions(
    person: PersonContext,
    today: date,
    root: Path,
    *,
    event_from: date | None = None,
    event_through: date | None = None,
    related_adults_confirmed: bool = True,
) -> frozenset[str]:
    """Allow only explicitly scoped questions for verified adults, not evidence ingestion."""
    if person.profile.search_allowed or not verified_adult(person, root, today):
        return frozenset()
    vital = VITAL_QUESTIONS if related_adults_confirmed else frozenset({"vital.birth-date", "vital.birth-place"})
    if event_from is not None and event_through is not None and event_from <= event_through < years_before(today, 10):
        return vital | OLDER_QUESTIONS
    return vital
