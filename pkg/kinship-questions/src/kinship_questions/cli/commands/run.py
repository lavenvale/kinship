"""
Keep foreground research incomplete until every current obligation is resolved.
"""

from __future__ import annotations

import json
import logging
import sys
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    pass

from kinship_questions.cli.options import Options, emit, root_for
from kinship_questions.cli.views import question_view

LOGGER = logging.getLogger("kinship_questions")

__all__ = ["run_command"]


def run_command(options: Options) -> int:
    """
    Block in the foreground for JSON responses until the full matrix is resolved.

    Each input line is one response object for the emitted question. Failed input
    never advances completion. EOF and interruption preserve progress and return
    a failing exit code; no shell command chained with && can run after that exit.

    Args:
        options (Options): Explicit archive and actual acting researcher.

    Returns:
        int: Zero only for full current completion, or one for interrupted input.
    """
    from kinship.storage.schema import Codec
    from kinship.storage.serialization import CONVERTER

    from kinship_questions.domain.models import Response
    from kinship_questions.workflow.followups import FOLLOWUP_PREFIX
    from kinship_questions.workflow.marriage import marriage_docket
    from kinship_questions.workflow.mutations import record_responses, synchronize
    from kinship_questions.workflow.privacy import COURT_QUESTIONS
    from kinship_questions.workflow.state import load_state

    root = root_for(options, write=True)
    synchronize(root)
    while True:
        state = load_state(root)
        if state.progress().by_status.get("missing", 0):
            synchronize(root)
            state = load_state(root)
        unresolved = state.unresolved(research_only=True)
        if not unresolved:
            pending = state.unresolved()
            private = {key for key in state.research_pairs() if key[1] in COURT_QUESTIONS}
            if any(key not in private for key in pending):
                emit({"type": "incomplete", "next": "scope-review", "progress": CONVERTER.unstructure(state.progress())})
                return 1
            docket = marriage_docket(root)
            if not docket["complete"]:
                emit({"type": "incomplete", "next": "marriages", "marriage_research": docket})
                return 1
            if pending:
                emit({"type": "incomplete", "next": "private-research", "progress": CONVERTER.unstructure(state.progress())})
                return 1
            emit({"type": "complete", "progress": CONVERTER.unstructure(state.progress())})
            LOGGER.info("Every current person/question pair satisfies the completion policy")
            return 0
        selected = tuple(key for key in unresolved if key[1].startswith(FOLLOWUP_PREFIX)) if options.follow_ups else unresolved
        if not selected:
            emit(
                {
                    "type": "incomplete",
                    "next": "other-research",
                    "progress": CONVERTER.unstructure(state.progress()),
                    "profile_follow_ups": CONVERTER.unstructure(state.progress(follow_ups_only=True)),
                }
            )
            return 1
        key = selected[0]
        emit(question_view(state, key))
        LOGGER.info("Waiting for one JSON response; %d of %d obligations remain", len(unresolved), len(state.pairs()))
        line = sys.stdin.readline()
        if not line:
            LOGGER.warning("Input ended before completion; all committed progress is retained")
            emit(
                {
                    "type": "incomplete",
                    "progress": CONVERTER.unstructure(state.progress()),
                    "profile_follow_ups": CONVERTER.unstructure(state.progress(follow_ups_only=True)),
                }
            )
            return 1
        try:
            response = Codec(Response).decode(json.loads(line))
            if (response.person_id, response.question_id) != key:
                LOGGER.error("Response must address the emitted person and question")
                continue
            record_responses(root, (response,), options.actor)
        except ValueError as error:
            LOGGER.error("Response rejected: %s", error)
