# Worldwide record search contract

The authoritative types live in `kinship_questions.domain.jurisdictions` (`attrs`). The default tree and script inventory are `kinship_questions/jurisdictions.json`. The runner and compiler read that same package resource; there are no archive-local copies or compatibility fallbacks. Generate the contract with `kinship-questions schema --kind jurisdictions`. `show`, detailed listings, and the blocking runner use the same packet builder. This is a small starter registry, not a claim of worldwide coverage.

- Add a reviewed country or historical polity when a record points there; add its native regional, district, local, parish or other custody levels instead of forcing US-style geography. The compiler normalizes alias lookup keys while retaining original labels. Ambiguous names yield all candidates. Model historical boundary or custody changes with distinct IDs and date windows; today's administrative tree is not evidence for past custody.
- Use `kinship-questions jurisdiction-plan --place us-ny-orleans-albion-town --year 1900` or `compile_registry(...).plan(place_id, event_year)` to enumerate the central record taxonomy for every applicable jurisdiction level. Empty adapter lists are unchecked gaps, not negative evidence. Label inaccessible/restricted, explicitly inapplicable, and searched-within-bounds outcomes separately. Check other relevant language, spellings, routes, archives and dates when the evidence points there; don't brute-force countries unrelated to the subject.
- Register each new discovery, query, pull, parser, or interpretation script in the same registry: stable ID, repository-relative path, stage, input record type, exact source route, allowed access mode, and limits. Bind it at its real custody level. The existing NY death and Suffolk deed adapters remain the transport/parser implementations; they are referenced here rather than duplicated. Do not replace provider-specific contract checks or distinct raw source ledgers with guesses from the hierarchy. Run only reviewed, scoped adapters and record the exact input and resulting provenance or coverage gap. An index or parsed row is not proof of identity.
- Privacy gates still apply before asking a historical question or looking up a person. This contract does not authorize sign-in, purchases, outreach, access-wall bypass, or research on restricted people or minors.

## Historical example: Pescara

Pescara province was created by [the 1927 decree](https://www.gazzettaufficiale.it/eli/gu/1927/01/11/7/sg/pdf#page=12). The [Abruzzo regional government began operating in 1970](https://www.regione.abruzzo.it/sites/default/files/allegati/ricerca-presidenti-regione.pdf#page=8). The registry therefore uses a dated province branch directly under Italy for 1927–1969 and the provincial branch under Abruzzo from 1970. It does not assert an unreviewed intermediate tier or backdate the modern administration. Undated searches return both candidate paths.

Current custody is a separate research lead, not a historical parent. The [State Archive of Pescara inventory](https://sias-archivi.cultura.gov.it/cgi-bin/pagina.pl?Chiave=453508&RicFrmChiaveClassificazioneCaL1=5&RicFrmChiaveClassificazioneCaL2=44&RicPag=2&RicSez=fondiclass&TipoPag=comparc) describes civil registers from before the province existed. Verify a collection's place and date scope before using it; it is not an automated adapter.


## Canada: national, provincial, territorial, and named local routes

The Canadian branch has federal discovery guides, each of the ten provinces and
three territories, and a reviewed municipal example (Montréal). Portal entries
are attached to their actual level of custody. They retain official/local-language
authority names and record types, and distinguish public indexes, manual indexes,
finding aids and restricted requests. A route is not a coverage assertion: confirm
collection dates, local exceptions, predecessor custody and whether there are scans.
Where known, the optional portal year windows route by the event date, not the
upload date: Nova Scotia births in 1882 route to delayed registration, with
separate church sources; Nunavut directs eligible pre-April-1999 birth cases to
NWT. At a transition year, read both authorities' exact date rules. A paused
route remains visible for review but is never a negative search result (PEI's
online Public Archives database is the example). Municipal, First
Nations, Inuit, Métis, church and local-court holdings are not enumerated or assumed.
Add a named, sourced child only as actual custody is verified; keep a separately
dated branch when the historical authority is different from current boundaries.

Run `kinship-questions jurisdiction-plan --place ca-qc-montreal` for federal,
Québec and Montréal checks. The printed `portals` are manual discovery references;
only `adapters` are implemented scripts. The historic releases, closed series,
CAPTCHAs, reading-room conditions and registered-person eligibility are not
permission to collect private data or bypass access controls. No Canadian search
or collector is executed merely by planning.

A new importable Python adapter can supply its implementation module alongside the
real repository-relative script path, for example
`kinship.research.vitals.ny_death`. Use explicit stable ASCII identifiers and
valid dotted Python module names, never derive an import path from an accented
authority name or alias. A new uniform adapter can implement
`PythonAdapter.lookup(AdapterRequest) -> tuple[SourceLead, ...]`; the request
carries the reviewed place, record type, terms, year and result bound, and a lead
needs a source URL and locator. The planner never imports or executes these modules;
legacy scripts may retain their existing entrypoints. Do not reserve a fake module
or add a script binding until there is reviewed code to bind.
