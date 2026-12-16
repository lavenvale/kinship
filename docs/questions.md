# Questions for every person

`pkg/kinship-questions` applies one catalog to every independent identity in the
family graph, including disconnected candidates and people in shared households.
Its current catalog has 90 shared questions, including official business registries,
international jurisdictions, historical medical records, military assignments,
political activity, political affiliation and organizational records.
The catalog is extensible; it cannot enumerate every conceivable
historical question. Add a newly requested question once and it becomes an
obligation for every person. Evidence can also create additional questions for
one person. These supplement the shared catalog and remain part of the complete
research gate.

`vital.burial` includes cemetery locality and exact section, lot, row, grave or
crypt when documented. The [grave-location register](../pkg/kinship-data/src/kinship_data/research/burials.md)
retains located cemeteries, planned burials, candidate matches and every remaining
gap. Cemetery-level addresses and coordinates do not identify individual graves.

`research.document-subtraversal` requires a source-by-source review of all relevant
people mentioned. Route supported facts and concrete follow-ups to each person's
own record, including indirect and disconnected candidates. Retain the triggering
source, identity assessment, question, next record and disposition. Review each
newly found document the same way, reuse existing obligations, and keep parent
and child work open until their own evidence supports completion. The existing
living-person and later-life-spouse limits still apply. The questionnaire stores
reviewed work; it does not automatically read articles or search archives.

Candidates beyond an unproved relationship receive all the same questions.
Research their independent lives and collateral families before the proposed
connection is resolved; downstream records may supply the missing earlier
evidence. Answers must distinguish candidate facts from the disputed link and
record contradictions as well as support. Relationship uncertainty alone does
not justify a blocked or scope-limited response. Actual access failures and the
explicit living-person or later-life-spouse exclusions remain separate limits.

## Historical police and sheriff records

The shared catalog separates appointment or election, actual service and rank,
a role explicitly documented in a court or incident record, and the final
disposition of a matched proceeding. Check only lawfully open archival sources
and events dated before January 1, 1975. Work from the police district and
municipal or county authority at the time, not modern boundaries. Start with
office rosters, municipal minutes, election returns, oaths, public annual
reports and relevant court archive finding aids. A finding aid is not an
inspected record. Never treat a name match, allegation or index entry as proof
of identity, wrongdoing, or an outcome.

The question queue uses existing reviewed evidence of a deceased identity and
pre-1975 lifetime; do not look up age or death to qualify a person for this lane.
Restricted, possibly living, name-only and held profiles stay out of searches.
An out-of-scope decision is not a search or a negative result. For eligible
work, distinguish an unavailable collection or ambiguous match from a bounded
search with no match. Keep allegations, sensitive findings and identifying case
locators out of the tracked journal, website, graph links and timelines. Record
only non-sensitive coverage for appointment and service. The two case questions
appear in the eligible person's CLI list and show commands, but the tracked
journal accepts only fixed pending or scope markers and no case citations.
Keep findings, proof and completion for those questions in private research
notes. The foreground run does not prompt for a tracked case answer or claim
full completion from a pending marker. The website's question graph continues
to project already-public evidence and does not read the questionnaire or its
progress journal.

## Missing ancestor and descendant pass

```sh
poetry run kinship-questions --root . gap-plan
poetry run kinship-questions --root . gap-plan --year 1900 --checkpoints /outside/repository/checkpoints.json
```

An eligible core or reviewed historical Extended identity with both gaps gets two independent jobs. A parent job remains open
until two distinct parents have cited, documented or transcription-supported relationships.
A child job remains open without a cited, documented or transcription-supported relationship,
including explicit adoption. Household membership, visual lineage, step relationships and
unresolved claims do not close gaps. The pass does not assert that a person had children.

Both jobs retain the applicable questionnaire IDs and expand the registry's complete
record-type set at every level for each unambiguously matched jurisdiction. An optional
year qualifies historical boundaries. Ambiguous or unmapped locations need review, and unknown
source coverage remains a discovery obligation. The normal scope excludes restricted profiles
and possible minors. Extended identities additionally require a source-reviewed birth/death\nyear pair that proves adulthood even with unknown birthdays. A deceased-by year is not enough.\nExtended edges have their own registered provenance. The separate peripheral PDF workflow is\nunchanged. Reruns derive work from the current graph without a generation cap, and cycles\ndo not repeat jobs.

Keep checkpoint JSON privately outside the repository. Its array entries are keyed by
`person_id`, `gap`, `context_digest`, `event_year`, `place_id`, `record_type`, and `source_id`.
Each row takes a `status` of `partial`, `done`, or `blocked`, and optionally a non-sensitive
`cursor` and ISO date `retry_on`. Active retries hold only their own source. A blocked source
without a retry date needs review. Access restrictions take precedence. Attribute a portal checkpoint to its\n`portal:<id>` source. Reviewed portals keep the registry's access status and historical date windows;\nthey are manual routes, never executable adapters. Checkpoints for a
different gap, year or evidence revision are not reused. Finishing a source checkpoint does not
close a gap or establish that no record exists. The planner never contacts sources, executes
adapters, advances a checkpoint, updates the research journal, or publishes an output.

## Start and resume

From the existing checkout, with Python 3.13 and Poetry:

```sh
poetry sync
poetry run kinship-questions --root . sync
poetry run kinship-questions --root . seed
poetry run kinship-questions --root . run --actor researcher
```

Replace `researcher` with the actual acting researcher. `sync` inserts a pending
record for every missing person/question pair. `seed` imports only the existing
recorded names, research scope and next-record instructions. It records explicit
scope limits for prohibited historical research. It does not discover service,
birth, marriage or other historical facts, and it preserves manual answers.

`run` is a blocking foreground command. It emits a JSON question packet containing
the person, shared prompt, acceptance criteria, local context, previous response,
response template and full progress. It then waits for one response object on a
single line of stdin. Research the question, fill the template, and send that JSON
line. A successful insertion is durable before the next question is asked.

Partial or blocked responses save findings and move to the next oldest obligation,
so one unavailable archive does not starve the other people. Those questions
remain unfinished and return later. Starting `run` again resumes from the journal;
it does not start a second research history or forget interrupted work.

Exit zero means every active person/question pair has a current accepted
disposition. EOF exits one while work remains. Ctrl-C exits 130 and preserves all
committed responses. Invalid state exits two. No timeout, input failure or empty
selection is treated as successful completion.

## Work the profile follow-ups first

Each distinct instruction under **Still to discover** is automatically a separate
historical question for its profile's owner. These obligations appear immediately in
`status` and are initialized durably by `sync` or `run`. Copying a profile instruction
into the shared `evidence.next-record` answer never resolves the generated obligation.
Whitespace-only edits and reordering do not change its ID; a materially changed
instruction adds a new obligation. After a lead enters the journal, removing it
from the profile cannot silently drop it; log a supported resolution instead.

```sh
poetry run kinship-questions --root . list --follow-ups --status pending --limit 100
poetry run kinship-questions --root . run --follow-ups --actor researcher
```

A focused run selects unresolved profile follow-ups, but still returns exit one
when the rest of the full research gate is incomplete. The existing privacy
limits apply to every generated question. Seeding a scope limit documents that
restriction; it does not establish a fact. Leads with additional searches pending
remain partial or blocked according to the same rules as any other question.

The [December 8 source-reviewed batch](../pkg/kinship-data/src/kinship_data/research/follow-up-reviews/2026-12-08.md)
contains two partial results, not new pedigree claims. To reproduce the checked
pass in an editable archive before these follow-ups have journal rows, run:

```sh
poetry run kinship-questions --root . record --actor researcher \
  --input pkg/kinship-data/src/kinship_data/research/follow-up-reviews/2026-12-08.responses.json
poetry run kinship-questions --root . seed
poetry run kinship-questions --root . run --follow-ups --actor researcher
```

The reviewed batch is content-bound to the archive and refuses changed evidence
or a conflicting newer revision. If the gate already has a journal row, inspect
the current packet and re-review the finding before recording a new revision.

## Record findings in batches

These read-only commands make the work accessible to an agent or another tool:

```sh
poetry run kinship-questions --root . status
poetry run kinship-questions --root . next
poetry run kinship-questions --root . list --person earl-james-doyle --limit 100
poetry run kinship-questions --root . show --person earl-james-doyle --question military.unit
poetry run kinship-questions --root . evidence --reference S07 --detail 'VA-derived burial listing identifies Army service, but no unit.'
```

The `response_template` supplies the person ID, question ID, exact input
digests and `expected_revision`. Complete its `findings`, `status`, `coverage`, `evidence`, `next_step`
and `rationale` as appropriate. The evidence command returns a source binding
with its SHA-256 digest. Evidence can name a registered source such as `S07`,
an archive-relative file such as `research/military-review.md`, or a JSON Pointer
such as `research/people.json#/0`. Inspect the selected record before citing it.

Read a bounded batch of complete packets from one source snapshot with `list
--details`. Filters and pagination only select the displayed packets; each packet
and the outer report retain full-graph progress. The command does not search or
write the journal:

```sh
poetry run kinship-questions --root . list --question politics.activity --details --limit 300 > .cache/research/political-packets.json
```

For batch entry, save an array of completed response objects in the ignored
`.cache/research/reviewed-answers.json` file, then run:

```sh
poetry run kinship-questions --root . record --actor researcher --input .cache/research/reviewed-answers.json
```

Every row is validated before the batch commits. Identical retries add no duplicate
revision. A correction appends a revision and preserves the previous finding.
If another researcher committed an answer after the template was read, the write
is rejected until that newer response has been reviewed. Independent pairs can
still be updated concurrently.
Use `history --person PERSON_ID --question QUESTION_ID --limit 25` to retrieve it.
There is no command that blindly marks every pending question complete.

## Revisit stale work

Inspect the earlier disposition and why it needs review before counting stale
rows as unanswered research:

```sh
poetry run kinship-questions --root . revisit --limit 25
poetry run kinship-questions --root . revisit --person roger
poetry run kinship-questions --root . revisit --output .cache/research/revisit-proposals.json
poetry run kinship-questions --root . record --actor researcher --input .cache/research/revisit-proposals.json
```

The preview is read-only. The optional export creates a new file and refuses to
overwrite an earlier review. It includes all eligible pairs matching the person
and question selectors; `--limit` and `--offset` only page the displayed assessment.
Review the exported batch before the separate `record` command. Recording retains
the previous revisions and rejects changed context, evidence or concurrent replies.

Only two administrative cases qualify: untouched initialization rows remain
`pending`, and an existing historical `scope-limited` response can retain its
restriction when the exact question, cited evidence, selected person profile and
restriction reason still agree. No historical answer, dead end or manual finding
is approved automatically. A changed question, changed or unavailable source, or
removed restriction requires a new review. Renewed restrictions count as policy
dispositions, not newly discovered historical facts. Other stale answers use
`show`, their current evidence and the ordinary reviewed `record` workflow.

Answers are question-specific research records. Accepted genealogical changes
still use the existing [reviewed event workflow](research.md#update-reviewed-timelines)
and relationship contracts; a question response never invents a parent link or
silently rewrites a timeline. Register new evidence and insert reviewed source
data first, then read a fresh question template before recording its answer.

## Completion policy

| Status | Satisfies the gate? | Required record |
| --- | --- | --- |
| `pending` | No | Explicit next work; no claim of investigation. |
| `partial` | No | Findings and a concrete next step. |
| `blocked` | No | The observed blocker and a concrete next step. |
| `answered` | Yes | Question-specific findings, reviewed evidence and actual coverage. |
| `dead-end` | Yes | Actual checked evidence or access failure, search limits, rationale and concrete next step. |
| `not-applicable` | Yes | Evidence establishing nonapplicability, coverage and rationale. |
| `scope-limited` | Yes | Existing prohibition on historical research, its exact reason and the retained scope evidence. |

Documented dead ends are allowed by the December 5, 2026 completion-policy decision.
They are reported separately from answers. A bounded search without a match does
not prove non-service, childlessness, lack of migration or any other negative fact.
A review of local records is labeled local coverage, never a completed external
archive search. Access failures must identify the interaction surface; native
browser success can supersede a web-reader failure without changing an earlier
receipt.

All questions remain present for restricted people. Historical questions receive
an explicit scope disposition only when `search_allowed` is false; identity and
relationship questions remain within the approved name-and-relationship scope.
Unknown parentage and prohibited living-person research are different limits.

The political questions distinguish candidacy, election, public office, campaigning
and advocacy from explicit party or movement affiliation. Record dates and the
kind of evidence: a nomination establishes the party represented in that contest,
not lifelong membership or a private voting choice. Family connections, religion,
occupation and military service never establish an individual's politics.

The gate validates evidence references, fingerprints, required outcome fields and
complete matrix coverage. The researcher assesses whether the cited evidence
actually supports the specific criteria. Passing this structural gate is not
independent proof of historical truth or of an exhaustive archival search.

To prevent a subsequent shell action until the work is complete:

```sh
poetry run kinship-questions --root . check && poetry run kinship --root . render
```

`check` always examines the full current graph and catalog, even if earlier
`list` or `show` commands used filters. The tool governs its own successful exit
and commands chained to it. It is not a native assistant hook and cannot prevent
an unrelated command or a person from bypassing it.

## Questions, freshness and storage

```sh
poetry run kinship-questions --root . catalog list
poetry run kinship-questions --root . catalog put --input .cache/research/new-questions.json
poetry run kinship-questions --root . catalog list --person clark-allis
poetry run kinship-questions --root . catalog put --person clark-allis --input .cache/research/clark-questions.json
poetry run kinship-questions --root . validate
```

The catalog input is an array of `Question` records with `id`, `topic`, `prompt`,
`criteria` and `scope` (`identity` or `historical`). `catalog put` adds or revises
questions, discovers all newly required pairs and preserves earlier questions.
Removing a previously asked ID is rejected. Question changes preserve prior
responses without losing the old prompts and criteria: content-addressed copies
are retained under `research/questions/definitions/` and are readable through
`catalog history --question QUESTION_ID`. Question changes invalidate prior
responses to that question; changed person context reopens that person's work.
Changes to the cited retained evidence also reopen its responses. Source-ID
fingerprints bind source-register rows, not the live contents of remote websites.
JSON Pointers bind the selected retained record; a whole-file reference binds all
its bytes. Existing sources are never fetched by inspection or validation.

With `--person`, `catalog put` assigns the definitions only to the selected
existing identity. IDs remain globally unique and cannot move between people or
replace shared questions. `catalog list --person` returns only those additional
definitions; ordinary `list --person` includes both shared and personal work.
The full gate checks the shared person-by-question matrix plus every personal
obligation. The status question count includes both kinds of definition, so it
is not a multiplier for the total obligation count.

Follow a named organization's historical variants, local branches, officer lists,
minutes, reports and newspaper coverage. Add a personal question when a reviewed
record supplies a concrete role, date, associate or unresolved institutional name.
Record that triggering evidence and the next record to inspect. Organization
membership alone does not establish attendance at every meeting or agreement with
every policy. Clark Allis's nine initial personal questions distinguish the state,
county and horticultural societies from his banking, manufacturing, cold-storage
and political leads.

The question package exclusively owns the active definitions in
`pkg/kinship-questions/src/kinship_questions/catalog.json`. Source-checkout reads
use that owner; installed archives read the catalog shipped in `kinship-questions`.
`sync` never copies the active catalog into the data package. `catalog put`
requires an existing source checkout and updates the question package under its
own writer lock. Installed users upgrade the question package to receive new
definitions, then run `sync` against their editable archive.

Person-specific active definitions belong to the archive's
`research/questions/personal.json`. They contain that archive's evidence-led
research agenda, not generic questions shipped to unrelated archives. They use
the package's model-derived `personal` schema and the same definition snapshots,
writer lock and revision checks as shared obligations.

The data package owns the append-only revision history in
`research/questions/progress.jsonl` and content-addressed historical question
snapshots under `research/questions/definitions/`. These snapshots explain exactly
what an earlier answer addressed; they are not an independently editable active
catalog. The former duplicate was byte-backed-up locally, compared with the
question-package definitions and removed without changing responses. A remaining
legacy active catalog produces an explicit reconciliation error instead of
silently overriding the package. Preserve and compare its definitions before
removing it; reconcile differences through `catalog put` in the source checkout.

Writes use an advisory
POSIX lock, a synced temporary file and atomic replacement. A failed write leaves
the previous complete journal available; a corrupt journal is an explicit error,
never silently truncated. The lock lives in ignored `.cache/questions/` and is
released by the operating system when a process exits. This supports local macOS
and Linux filesystems, not distributed writers on an arbitrary network mount.
An abrupt process kill can leave an ignored `.questions-*` temporary file; the
committed journal remains the recovery authority.

Commit reviewed catalog and progress changes with the archive's ordinary reviewed
publication workflow. No credentials, raw article bodies or current private contact
details belong in answers. Pending research can be committed: pre-commit runs
`validate` to check data integrity, while `check` is the separate research
completion gate.

Model-derived JSON schemas are shipped in the code package's `schemas/` directory.
For example:

```sh
poetry run kinship-questions schema --kind responses
poetry run kinship-questions schema --kind responses --output pkg/kinship-questions/src/kinship_questions/schemas/responses.schema.json --check
```

INFO audit logs go to stderr; JSON output stays on stdout. Add top-level `--debug`
for diagnostic logging. The foreground runner makes no paid calls, contacts no
archives and launches no background researcher. External research uses the
existing approved tools and is inserted through the reviewed response contract.

## Required New York public marriage-record search

The shared `family.marriages` question is supplemented by a blocking, pair-level
docket. A spouse or former-spouse relationship contributes one pair of exact,
sorted person IDs, even if both profiles or more than one relationship claim
mention that couple. Cohabitation, a household connector, or a companion label
does not establish marriage. A New York place from a profile prompts a public
records search; it does not establish the marriage venue. Couples without a
locality clue stay in the docket for explicit review instead of being dropped.

```sh
poetry run kinship-questions --root . marriages
poetry run kinship-questions --root . marriages --check
```

Record actual checked sources in
[`marriage-searches.json`](../pkg/kinship-data/src/kinship_data/research/questions/marriage-searches.json).
Each array entry uses the two sorted `people` IDs, ISO `searched_on`, an HTTPS
`source`, `locator`, bounded `coverage`, and a factual `finding`. Preserve earlier
checks by adding a new entry. Keep each source's reported spelling and jurisdiction
distinct from aliases and search assumptions.

- `original-inspected`: directly inspected the public certificate or original
  register entry. Only this disposition marks an original verified.
- `index-match`: a pair-specific index entry matches; this does not mean a
  certificate image was inspected. Distinguish license date from ceremony date.
- `other-evidence`: an obituary, news notice, household record or family report;
  this alone does not complete the required public search.
- `search-incomplete`: a distinctly bounded partial search (for example, OCR
  without the page images). This does not satisfy the public-search gate.
- `searched-no-match`: searched a named public collection for the stated place,
  names and date range without matching a record. Not evidence no marriage occurred.
- `coverage-or-access-gap`: verified a specific public coverage or lawful
  access limit relevant to the pair. Not a searched full index or certificate.
- `outside-ny`: a cited marriage venue establishes that this search belongs
  outside New York. A non-New York residence is not enough.

The gate measures whether the public search has a bounded disposition, not the
fraction with certificates. Normal `validate` permits open searches while
rejecting invalid or duplicate ledger entries; `check` and a completed
foreground `run` cannot pass while the couple docket is open. A closed gap can
be reopened by revisiting the relevant public collection or narrowing its range.
Do not bypass account, access or eligibility controls or copy private dates,
addresses, certificate numbers, or other extraneous personal information.

### Birth-record research

The existing historical `vital.baptism` question also requires a civil birth and contemporary newspaper search. Its ID is retained; answers to the earlier definition remain in history but must be reviewed against the expanded criteria. An unchanged, previously reviewed scope-limited disposition stays current for a living or otherwise name-only profile; its reviewed scope is not transformed into search evidence. The receipt must cite the retained profile, with unchanged cited profile bytes and restriction reason; unrelated graph edits do not require researching a protected person.

The CLI provides five coverage headings, from civil registrations at the applicable jurisdiction levels through religious registers and contemporary newspapers. For a resolved result, use one line per heading in the format `Heading: searched - specific repository, dates, variants, and result`, `Heading: not created - supported historical reason` or `Heading: not applicable - supported jurisdictional reason`. Cite reviewed evidence separately. A certificate scan, an index-only entry, a contemporary announcement and a later obituary are not interchangeable. If an applicable collection cannot be searched, document the access limit and next step as partial or blocked, not absence. The CLI checks the coverage format and evidence references; a person still has to evaluate what the records establish.

### Historical PDF archive review

Run `poetry run kinship-questions --root . list --question research.historical-pdfs --details --limit 300`
to see one obligation per core and reviewed Extended tree person. Do not treat pending or generated
rows as searched. Use Internet Archive's digitized New York State indexes for
New York leads and the relevant jurisdiction's original PDF or scanned collections
for other places. Record catalog, name variants, geographic and date coverage,
and exact scanned page locations. OCR locates pages; it cannot prove that a
person does not appear. Document blocked access as blocked or partial, not absence.

A closed historical PDF response must document the catalog search, the visual
page review (or why no eligible source scan exists), and the identity decision.
Use a pinned original PDF URL, verified digest when downloaded, and original
page locators. Retain a relevant excerpt where helpful, rather than duplicating
an oversized multihundred-page volume. Never add a same-name person or an
unverified relationship from an OCR match. Keep name-only scopes protected.

## Private adult research planning

Normal questionnaire work, question packets, history and the couple docket omit
restricted people and people whose reviewed birth-year range could put them
under 18. The append-only journal and aggregate status keep their original scope
dispositions without claiming completed research.

Eligibility is automatic at 18 if an existing, cited, non-estimated birth date
range establishes it. A year-only endpoint is conservatively bounded at
December 31 of its latest possible year. Unknown or ambiguous age does not
qualify; do not pull records to determine whether someone is an adult. No
opt-in, age assertion, or override flag exists. For a synthetic person ID:

```sh
poetry run kinship-questions --root . private-plan --person example-adult
```

The command lists eligible question IDs without querying external sources or
writing the archive. Birth, parentage and marriage events may be researched in
openly accessible sources for confirmed adults. Confirm every living participant
is an adult before retaining a relationship; do not pull or list anyone under
18, including in a related person's record. A marriage record does not establish
current marital status.

Optional older public office, occupation or military service research requires
a specific `--question` and both `--event-from YYYY-MM-DD` and
`--event-through YYYY-MM-DD`. The latest possible event date must be strictly
before the ten-year cutoff. If a specific living participant is proposed for a
relationship question, pass their existing ID with `--related-person`; the
same age check applies independently to that person. Do not seek information about unnamed
participants until their eligibility is established from evidence already held. Omit undated events,
private or current addresses, contacts, and sensitive details regardless of age.
Keep findings out of the tracked journal and public exporter. Public scope
remains limited to approved names and relationships.
