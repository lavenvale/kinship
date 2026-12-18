---
name: kinship
description: Use for Kinship genealogy research, evidence review, person timelines, family-tree studies, or the public React/Plotly explorer.
---

# Kinship research and maintenance

## Agent quick start

Use this guide for the Kinship archive, research CLI, studies and
[public explorer](https://kinship.lavenvale.com/). Work from the current
repository and its reviewed evidence, not from another project or assistant's
state. Do not add credentials, private notes, local paths or unpublished
personal details to prompts, generated artifacts or commits.

- Run `poetry sync` at the root. Keep typed domain models, validation, compiler
  passes and presentation under `pkg/kinship`; the versioned records under
  `pkg/kinship-data`; and question catalog, journal and CLI under
  `pkg/kinship-questions`. Extend the existing attrs models and serializers
  rather than creating a parallel schema. Install frontend dependencies from
  their lockfile with `npm ci --prefix web --ignore-scripts`.
- Reuse [the blocking questionnaire](docs/questions.md). Treat each person's
  **Still to discover** lead as a question with a verified external repository
  link and exact locator when available. If access is restricted or a URL
  cannot be verified, record that limitation and the route to the custodian.
  Use `poetry run kinship-questions --root . list --follow-ups --status pending --limit 100`
  for a bounded view, then `poetry run kinship-questions --root . run --follow-ups --actor researcher`
  to work that queue. A blocked question stays visible; do not mark it answered
  merely because a source was unavailable. Recheck the full graph separately.
- Run independent historical record-collection batches in parallel when working
  locally. Give each worker a distinct person/question/source batch, bound the
  worker count by local capacity and each archive's published limits, and honor
  `Retry-After` and access restrictions. Checkpoint each batch so a stalled or
  rate-limited source does not stop unrelated work. Have workers stage citations
  and outcomes separately; use a single writer to review, deduplicate and record
  them in the shared question journal. Never start duplicate runs on one batch.
- Represent the historical event or relationship, not the date someone reported
  it. Use the person's own record where available; attach testimony as a source
  with its classification. A record about one person may support another
  person's timeline if the link and evidentiary limits are explicit. Merge near
  duplicate cards only when the evidence supports one event; keep distinct
  events and contradictory dates separate. Keep relationship-only notices in
  graph evidence rather than duplicating them as life events.
- Preserve the living-person publication boundary: approved names and
  relationships only. Omit detailed timeline records, photographs and home
  addresses for living or potentially living people. Public availability alone
  does not establish identity, permission to republish, or current ownership.

## Explorer and study conventions

- Default to **Whole tree**. Keep **Close family** scoped to immediate family,
  and **Ancestors** showing only the selected person and direct biological
  ancestors. Keep family-reported and inferred links distinguishable from
  records, and keep a sourced-only option. Retain an explicit sourced
  grandparent or great-grandparent link when the intermediate path is unknown.
  Do not add spouses, adoptive or step relations, or collateral relatives as
  context. One sourced record can establish a wedding link elsewhere in the
  explorer. A second parent inferred from
  a dated marriage requires the entire supported birth window within the union
  and no conflicting parent or competing marriage evidence.
  Calculate cousin degree and removal from evidenced parent paths, never from
  surname or proximity. Retain disconnected candidates without attaching them
  to an unsupported generation.
- In top-down layouts, put the focal person above both branches; maternal on
  the left and paternal on the right. Align generations and sibling groups
  without drawing sibling lines across unrelated families. Link couples
  horizontally and avoid adding junction nodes unless needed to disambiguate
  separate unions. Check label overlap. Keep the compact tree and the
  lifetime-span view separate.
- Place **Names** and other plot filters above the plot; preserve the legend
  below it. Use an accessible share icon, deep links that restore selection
  without a full reload, and divider-operated trays without duplicate toolbar
  buttons. Keep equivalent keyboard and touch interactions. If adding a
  viewport PNG, capture the active viewport and any visible approved details,
  not hidden or unreviewed records.
- Individual details timelines run earliest to latest. Draw specifics from
  reviewed records, link inline source IDs with the same styling as citation
  tags, and group/deduplicate location labels without losing distinct places.
  Original scans are optional links or on-demand details, not a prerequisite
  to loading the plot. Put caveats by the relevant record or chart rather than
  adding broad disclaimers.
- When editing the explorer, run `poetry run python -m scripts.website --check`,
  `npm run build --prefix web` and the relevant `npm run test:browser --prefix web`
  tests. Treat explorer conventions as acceptance criteria, not a claim that
  every feature is deployed. Verify CI on the final PR head and the resulting
  Pages output separately.

For repository tooling, follow [development](docs/development.md) and
[signed releases](docs/releases.md). Apply settings through
`poetry run python -m scripts.ci settings --repo OWNER/REPO`; it is a plan until
`--apply` is supplied. Signing setup and publication require their own explicit
destination and authorization. Preserve the existing `v0.0.1` tag.
Run the locked hooks and `python -m scripts.ci events` before delivery. README
generators own their navigation; use `poetry run kinship-study contents --check` to validate
every root and nested README. Test success is separate from research completion.

The React and Plotly explorer lives under `web/`. Run `python -m scripts.website`
from the repository root to export validated records and generate the browser's
schema; `npm run build --prefix web` generates its TypeScript contract and builds
the static site. See [website operations](docs/website.md). Preserve source edge
multiplicity, provisional identities and name-only living-person scope. The
existing CI workflow deploys the tested artifact only from `master` through the
`github-pages` environment. A website build is not a completed deployment.

Use this existing checkout to investigate historical lives. Begin with
`kinship --root . inventory`, then inspect each person's entry in
[`research/people.json`](pkg/kinship-data/src/kinship_data/research/people.json). The
[research workflow](docs/research.md) documents searches, reviewed event updates
and regeneration. The [archive catalog](pkg/kinship-data/src/kinship_data/research/archives.md) records actual
access limits and title coverage.

Keep every person independent of a shared household folder. Follow cited
relationships recursively, retain unresolved identities separately, and check
name, dates, locality and relatives before merging records. Cite the original
page where available; label indexes, transcriptions and family reports accurately.
Never fill a lineage gap using an unrelated older namesake.

Continue through evidence-led provisional branches without waiting for the
earlier family link to be proved. Give each candidate a separate identity and
the full shared questionnaire, and recursively inspect their relatives,
associates and institutional records in every relevant state or country. Books,
registries and collateral descendants can supply evidence for an earlier link.
Keep candidate facts separate from the proposed connection, record contrary
evidence, and preserve competing identities. Weak evidence is a reason to label
the hypothesis, not to stop researching it. The explicit privacy and
later-life-spouse exclusions below still govern their own scope.

Use free archives. Reading this skill does not authorize purchases, subscriptions,
accounts, messages to repositories, or publication of private family material.
Maintain approved name-only living-person records; exclude current addresses,
contact details and sensitive personal history. Store obituary URLs and concise
paraphrases with identity assessments, not copied articles or unlicensed photos.

Update `family.json`, `timelines.json`, `research/people.json` and the relevant
source register together. Per-person obituary sections and research indexes are
generated; edit their structured inputs. Preserve source disagreements and
incomplete search receipts. See the commands in [the README](README.md).

The [merged event history](studies/event-history/README.md) combines all individual
timelines, lifespan observations and travel records on one backward-running linear
calendar. Regenerate it with `kinship-study history`; use `--check` to
verify its retained input and artifact hashes. Keep undated people in the appendix
and preserve the distinction between dated claims and established identities.

For an unresolved person grouped beneath a research household, `directory_parent`
declares only the folder owner. It never supplies a genealogical parent; keep
`parent` empty until the evidence supports that link.

Inspect missing endpoints with `kinship --root . lifetimes audit --gaps`.
Record reviewed dates through `lifetimes record` with the inspected digest;
retain conflicting years as explicit ranges with sources and a note. Do not
exclude an identified candidate's documented lifespan merely because the family
link is provisional. Respect the existing name-only scope for current relatives.
The [military review](pkg/kinship-data/src/kinship_data/research/military-review.md)
retains the earlier ancestor review and unresolved unit searches. New candidates
receive the same military questions; unsearched records remain pending.

Research grave locations for every eligible person through `vital.burial`.
Maintain the [burial register](pkg/kinship-data/src/kinship_data/research/burials.md)
and individual timelines with cemetery locality, exact plot when supplied, dates,
citations and uncertainty. Separate planned burial, completed interment and
memorials; leave missing grave coordinates unknown. Do not assign a relative's
cemetery without individual evidence. Keep unresolved people in the queue.

Follow the [package hierarchy](docs/architecture.md) when changing code. Keep
domain records, storage, graph operations, research, analysis, presentation and
command composition with their declared owners. Preserve archive resource paths
and append-only questionnaire history when reorganizing Python modules.

Regenerate the complete Mermaid page, linked people and recursive ancestor
directory with `kinship-study family`; use `--check` for freshness and
`kinship-study diagrams` for local Mermaid validation. Keep all independent
identities and source edges. Partner cards must be adjacent with an intervening
junction; only recorded shared parentage may use that junction for a child path.
The network and household plots default to calendar bands with earlier records
above later ones. Each household has separate person occurrences, linked by
matching references and dotted same-person continuations. Keep those occurrences
distinct from independent identities. Preserve undated cards and date conflicts;
layout placement never supplies a missing birth or marriage date.

The third family plot, `kinship-unconfirmed`, admits all registered research leads
and highlights explicit uncertainty or limited citation coverage. Regenerate it
with `kinship-study network`. Keep its original evidence statuses and source
selectors in the accompanying register. Citation counts do not prove independent
corroboration; a tentative identity or relationship may appear without being
promoted to established ancestry. Preserve disconnected candidates, distinct
possible matches and approved name-only limits for current relatives.

# Open research questions

The common [questionnaire](docs/questions.md) tracks 86 shared questions for every
independent person, including disconnected candidates. Use
`kinship-questions --root . next` or `show` to read a current task and its retained
context, then insert reviewed findings with `record` or the blocking `run`
command. Add newly requested questions through `catalog put` so they apply to
every person. Add evidence-led personal questions with `catalog put --person ID`;
they supplement the shared obligations. Follow each supported organization into
its own records and related newspaper reporting, preserving exact institutional
names and the person's documented role. Run `sync` after graph changes; never narrow the completion gate
to a selected branch or a few ancestors.

Use `kinship --root . repositories list --place PLACE_ID` for official custodians,
record coverage and access conditions. The [international review](pkg/kinship-data/src/kinship_data/research/international-records.md)
distinguishes actual searches from routes still awaiting research. After every new
geographic observation, run `repositories check` and add its reviewed route through
`repositories put`. National guidance does not substitute for the exact local
series. Keep unit movements separate from individual military postings; use the
[assignment review](pkg/kinship-data/src/kinship_data/research/service-assignments.md).

Before declaring a whole-family research request complete, run
`kinship-questions --root . check`. Missing, partial, blocked and stale responses
fail that gate. A documented dead end is accepted only with actual checked
evidence, coverage, rationale and a concrete next step, following the December 5,
2026 policy decision. Keep these separate from factual answers. Existing
name-and-relationship limits still apply to living or potentially living people.
Save incomplete progress freely; `validate` checks integrity without claiming
research completion. The command is an explicit workflow gate, not a native
assistant enforcement hook.

Evidence below is not encoded as a relationship or as a fact on a person’s page until its status changes.

| ID | Question | What was checked | What would establish it |
| --- | --- | --- | --- |
| R01 | When and where did John and Antina marry and immigrate? | 1950 census records both as naturalized. Searches for the two names together and conventional aliases yielded no matched original. NY statewide marriage-index OCR for 1917–1919, 1921–1922, and 1924–1927 yielded no exact readable surname hit; 1920 and 1923 OCR retrieval timed out. Neither OCR misses nor missing years prove absence. | [Orleans County naturalizations](https://www.familysearch.org/en/search/collection/1999177), the [Western District index](https://www.familysearch.org/en/search/collection/1854307), or an original marriage certificate naming both people. The [state marriage-index collection](https://archive.org/details/nymarriageindex) can be checked visually. Distinguish U.S. arrival, first local appearance and naturalization date. |
| R02 | What Italian town and parents belong to John or Antina? | Census gives country only. The name form Giovanni appears in a member tree. A 1890 Sturno passenger named Felice-A. Misso was 26 and is not John; no evidence presently makes him a relative. | An original petition, manifest, civil registration or parish record with identifying family details; then search Italy’s [Antenati archive](https://archivi.cultura.gov.it/strumenti-di-ricerca-online/i-portali-tematici/portale-antenati). |
| R03 | Did John serve, work in aviation, or suffer a wartime gas injury? | No matched service or employment record. His 1940 census entry says unable to work, without a specific diagnosis or link to service. His 1950 line did not receive the supplemental veteran question. No date or unit is known. Roger’s Marine service was a different person and era. | For U.S. service: [NY State Archives war service series](https://www.archives.nysed.gov/research/records-relating-to-wwi), especially B0808. [Draft cards](https://www.archives.gov/research/military/ww1/draft-registration) may identify an occupation and place but are not service records. For Italian service: establish municipality and then check the conscription and service rolls. If a unit is identified, look at its records. A death certificate might show cause of death but does not establish the history of an exposure. |
| R04 | Are the unsupported family stories substantiated? | No credible evidence was found for the organized-crime claim. Same-name people and surname associations are not corroboration. | Contemporaneous documents with enough unique identifiers to link the actual person. No allegation is asserted in the tree. |
| R05 | Where are the older Misso censuses? | Original 1940 and 1950 sheets verified as S13 and S01. 1940 records the same address in 1935. No 1930, 1925 or 1920 family sheet yet verified. | Search those years and require multiple household identifiers, allowing surname variants and different addresses. |
| R06 | Can John’s date, occupation and burial be obtained from a contemporary source? | NY death index strong match, May 17, 1963 #39450. Index locality numeric code is preserved as transcribed; no underlying death certificate was obtained. | [NY genealogy certificate request](https://www.health.ny.gov/vital_records/genealogy); search issues of the Medina paper dated May 17–24, 1963, using [Lee-Whedon’s newspaper collection](https://leewhedon.org/digital-resources/). For Antina’s death notice, search May 8–15, 1953. |
| R07 | Which exact records belong to each sibling? | Anna’s obituary confirms the sibling list, and the 1950 census separates John Sr. and Jr. Multiple Otto candidates have substantially different ages. | Use vital records, birthplaces, parents’ names, housemates and spouses to resolve identities. Treat unanchored database names as candidates. |

## Additional military archive routes

- [VA Master Index, 1917–1940](https://catalog.archives.gov/id/76193916) and [NARA guide to VA claims](https://www.archives.gov/files/st-louis/pdf/va-claim-files-and-ww1-burial-files.pdf): a claim file may have contemporaneous medical or service detail if a U.S. veteran actually filed one. This is not an identified file.
- [Gorrell’s Air Service roster guidance](https://www.archives.gov/publications/prologue/1998/fall/military-service-in-world-war-one.html) is useful if a U.S. Air Service unit surfaces. [Italy’s Fondo Aviatori Grande Guerra guide, PDF page 217](https://www.difesa.it/assets/allegati/37745/milite_ignoto_web_21luglio_finale.pdf#page=217) describes dossiers for pilots, observers and air gunners; it should not be assumed to cover civilian or ground engineering work.
- [Buffalo library Curtiss collection](https://digital.buffalolib.org/collections/show/19) and [Museum of Flight Curtiss records](https://archives.museumofflight.org/repositories/2/resources/73) are conditional employer leads, not evidence of employment. The Fairley Joseph Misso WWI draft hit from Colombo is a different person. Public results did not establish a VA match; the interactive BIRLS index was not comprehensively searched.

## Earlier Doyle generation

The 1940 original (S14) directly identifies Earl’s parents. The older lead connecting the household through Jay’s death notice and shared cemetery plot is now corroboration, not the only basis. S06’s sample line 7 records Frances’s father as born in England and her mother in the United States. Neither parent has been identified. Frances’s maiden name, a marriage record, or an earlier household with her parents is the next anchor. The Irish surname/family clue is noted but does not yet identify any particular immigrant.

## Fackler–Allis research

The family’s German-origin recollection belongs to the maternal grandmother’s side. S09 and S12 anchor her parents, John and Pearl; they do not prove German origin or which earlier ancestor carried it. See the [country study](studies/country-density/README.md). No attempt was made to locate or disclose a living relative’s current address.

The Western District federal naturalization name index produced only Frank for exact Misso and no aligned John/Giovanni under Musso or Antina under Paolini in the visible results. This does not rule out county court naturalization, another district, derivative citizenship, or other variants.

The Allis branch is now connected through the 1930, 1900, and 1875 census transcriptions and the Hillside Cemetery transcription. Where birth or death dates disagree the person page records the conflict. [Thomas’s compiled profile](https://ancestors.familysearch.org/en/KHKK-VLB/thomas-wells-allis-1798-1875) suggests Elijah Allis and Lydia Warren, but they remain provisional and are not used for the country study. No German ancestry claim has been inferred from Fackler or any surname.

## Provisional life events

An asterisk marks a claim that has not been verified in an original record or is not securely linked yet.

| Person or lead | Date | Possible event and why it is retained |
| --- | --- | --- |
| Elijah Allis | 1773-12-05 \* | The [1919 Allis genealogy](https://archive.org/details/genealogyofwilli00alli), printed pp. 56–57, #161, gives a Conway, Massachusetts birth and identifies Thomas Wells Allis as Elijah and Lydia Warren’s son. Thomas independently reports that his unnamed father died in 1805; the Ontario County Childs sketch supplies corroborating evidence through the proposed sister Dimmis. No original naming the father of this Thomas is in hand. |
| Lydia Warren | Before 1798 \* | The same compiled account identifies her as Thomas’s mother and reports a later marriage to Daniel Bale. Search original vital, probate or church records before placing her in the main directory. |
| Lucius Allis and Mary Wells | 1773 \* | The same book, printed pp. 29–31, entry #79, links Elijah to this couple. The dependency is through the unverified Elijah-to-Thomas relationship. These people are not counted as linked ancestors. |
| Unnamed father of Frances E. Doyle | Before c. 1894 \* | Frances’s 1950 census response reports his birth in England. Name, dates and parish unknown; the linked events are in Frances’s timeline. |
| Angelina Paolini Pescara | 1931 \* | A [daughter’s obituary](https://www.cooperfuneralhome.com/obituaries/emma-pescara-molisani) gives a Medina birthplace and names Angelina (Paolini). Same maiden surname and town only; there is no record linking Angelina to Antina. |

## Misso pre-1940 search bounds

The original 1923 New York birth index is a strong match for Otto and independently supports the family’s Medina connection before the 1940 census. The index does not name his parents. A bounded visual screen of [1930 reel 1634](https://archive.org/details/newyorkcensus00reel1634), Medina/Shelby EDs 37-25 and 37-26, frames n1030–1075, and of rural Shelby reel 1635 around frames n3–17 found no securely readable household match. Faint frames and other districts remain open; this is not evidence that the family was absent. Orleans County court naturalization originals are still the most direct route to the Italian municipality.

## Ida Mead, Fackler and the earlier Allis branches

- The 1954 state index lists Ida P. Allis, age 64, Albion, December 10, file 77915 (S26). This is a strong match, not the full death certificate. Her 1930 household gives Ohio for her birthplace, Vermont for her father and New Hampshire for her mother. The 1906 Clarendon newspaper notice (S151), civil marriage record and the full death record are the best routes to their names; none has been inferred from similar names.
- Phyllis's father is J. Edward Fackler (S09, S10, S12). The later 1915 and 1930 census transcriptions and cemetery database support John Philip Jr. and Mary A. Cook as his parents (S48, S50, S52). These links are integrated with transcription-supported status; the original records remain to inspect. The 1903 directory alone did not establish that relationship. See the [Fackler evidence review](pkg/kinship-data/src/kinship_data/research/fackler-evidence.md).
- Thomas Wells Allis personally reported Gorham, Ontario County, as his birthplace and November 1, 1798 as his birth date (S27), not Hopewell in Dutchess County. His father’s 1805 death aligns with the proposed Elijah, and the Childs sketch (S28) adds collateral support through Dimmis. Keep Elijah and Lydia Warren provisional: the 1917 Conway history assigns Elizabeth Clements’s husband to a same-name Thomas in Solomon’s branch, whereas the 1919 genealogy distinguishes that Thomas and his spouses from the Gorham-born man. The 1801 deed index and Lucius’s will finding aid (S29, S31) are leads, not proofs.
- Inquiries sent December 5 to Clarence, SUNY Brockport, and Memorial Libraries (Deerfield) for the marriage record, newspaper notice and will respectively. No fees authorized. SUNY Brockport supplied the Allis–Mead notice (S151), which corrects the indexed locality to Clarendon and identifies the officiant, but does not name Ida’s parents.

## How new branches get researched

Review every document for all relevant people, not only its subject. For each
person mentioned, attach supported facts to that person's independent record and
turn each actionable clue into queued work with its source, person ID, question,
identity confidence and next archive or record. This source-led sub-traversal
applies to direct relatives, indirect connections, associates and disconnected
candidates. Repeat it for each new document. Reuse existing person/question work
and retain unresolved matches separately; a shared name is not a relationship.
For example, a spouse described as a veteran triggers that spouse's military
record lookup even when branch, dates and unit are absent. An occupation,
institution, migration, marriage, named relative or death reference likewise
opens the relevant records. Keep both unfinished parent research and its child
leads in coverage. A summary or pending question alone is not a completed search.
See [document follow-ups](docs/research.md#follow-every-person-in-a-document).

Validate records with `kinship --root . contracts check` before research or rendering.
The attrs models own the schema; use `kinship --root . contracts schema --write`
after a model change. Preserve original relationship wording in `label`, use a
supported `kind`, and keep evidence status independent of the relationship type.
Household IDs cannot stand in for person endpoints. See [the contract guide](docs/contracts.md)
for semantic checks, export, migration and examples.

For each identified person, follow the parents, children, siblings, spouses and the spouses’ families; use neighbors, lodgers, witnesses and business associates when a record gives a reason to follow them. Expand the resulting leads in the same way, keeping a stable person ID, relationship type, source, confidence and next record so a name already researched is not searched repeatedly. Historical co-residence and business associations are evidence to test, never substitutes for a parent–child record. Unknown links remain unmerged and get an asterisk when mentioned in the tree. Use names for living relatives only when approved; leave unknown or unverified identities as relationship placeholders.

Marriage links two people without merging their identities. A divorce, if documented, ends the marriage relation without deleting that historical link or changing parentage. Only the directed ancestry layer would normally be expected to be acyclic; the whole kinship and association graph need not be. This is a distinction for reading evidence, not a graph-shape requirement.

For a later-life remarriage, retain the relative's marriage and new spouse, but do
not expand into that spouse's children or ancestors unless an independent blood
relationship connects them to the subject. This exception narrows the recursive
rule above. An obituary's unallocated grandchildren remain uncertain; pause their
branch expansion until parentage or another blood relationship is established.
See the [scope decisions](pkg/kinship-data/src/kinship_data/research/scope.md).

See the separate [Albion Fackler research cluster](studies/fackler-leads/README.md) for the first pass.

### Extended tree

Whole tree remains the canonical graph, with its existing filters and coordinates.
Extended tree overlays reviewed deceased collateral people by traversing at most
three direct, sourced links beyond core endpoints. Record each identity, death or
deceased-by source, relation and exact evidence locator in the supplemental
archive, not an unreviewed result or duplicate profile. Missing proof leaves
branches unchanged. Review newly visible paths as leads; do not turn co-parentage
or a path into a new marriage or parentage claim.
