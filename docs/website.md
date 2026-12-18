# Interactive family explorer

[Open the family tree](https://tree.aperiodicity.com/).

Search a name or historical place in the people directory. Select a person to read
their summary, recorded family connections, timeline and source citations. Close
family shows a bounded neighborhood; Ancestors follows recorded earlier links;
Whole tree retains every independent identity, including disconnected candidates.
Drag to pan, scroll or pinch to zoom, and use Fit tree to recover the current view.
The people directory provides the same selection path for keyboard users.

The records library serves family-specific research, person records, evidence studies,
and the source register. Repository and developer guides remain in GitHub and are
not included in the public site's search, document manifest or Markdown assets.
An older link to an excluded guide shows the record chooser. Source links open the
original archive or a retained file's GitHub raw URL at the site's exact Git revision.

The [grave-location register](../pkg/kinship-data/src/kinship_data/research/burials.md)
is available in the records library. Individual timelines include cemetery and
plot findings with their sources, including explicit planned or unverified
locations. Unknown plots and unresolved people remain visible in the register.
Scans, book pages, magazines, PDFs and full-size figures remain outside the frontend
build and load only when their links are opened. Shared links use URL fragments,
so views and records work on GitHub Pages without a routing server. Each household
diamond stays between its couple. It is a navigation connector, not a person or
an independently proved marriage. Provisional and family-reported links are dotted;
open circles mark unresolved identities. Evidence classifications remain attached
to each statement in the details panel.

Source and lead IDs in prose, such as S06 and L01, link to the exact entry in the
source register. That entry retains the original record links and evidence limits.
Existing Markdown links and code examples keep their original behavior. Generated
navigation comments are hidden while their table-of-contents links remain usable.
The lower-right GitHub icon opens the repository; the adjacent source revision
link opens the precise version used for the site.

## Share a view or observation

Main tabs, people and record directories, person-information tabs and tree-scope
controls are links. Copy a link, open it in another tab, or use **Copy view link**.
Reload and browser Back/Forward restore the person, detail tab, tree scope, family
branch, relationship reach, name visibility and search. Typing updates the current
history entry rather than adding one per letter. Zoom, panning and opening the
mobile directory remain local reading controls.

- [Roger's timeline](https://tree.aperiodicity.com/#view=tree&person=roger&tab=timeline).
- [Complete family timeline](https://tree.aperiodicity.com/#view=timeline).
- [Observations around 1950](https://tree.aperiodicity.com/#view=timeline&year=1950).

## Public research questions

Select a historical person's marker and choose **Explore research questions** in
the popup (also available from the person's keyboard-accessible details). A
focused Plotly diagram shows the person at the center and the already-published
questions or evidence items around them. Pan or use **Zoom in**, **Zoom out**,
and **Fit questions** to adjust the view. Select a numbered marker or use the
equivalent keyboard-accessible question list to inspect the evidence; each registered citation opens the public source
register.

**Answered** means that the public record supplies an exact, cited value.
**Evidence found** means that a public, cited observation exists without claiming
that the whole research question is complete. **Open** labels an existing
published follow-up. **Unresolved** describes an explicitly uncertain or
disputed public record. Related-person spokes follow only independently published
cited relationships or the people an exact, cited record explicitly names.
Name-only profiles and private questionnaire definitions, reports, and progress
are not included. The graph is not an inventory of private research or a count
of remaining work.

The shareable tree URL can reopen the question view and selected public item.
Use **Back to tree** to close it and restore the previous tree selection and camera.

The **Timeline** tab compiles permitted detailed timelines, lifespan registers,
and travel records into cards. Each card has its own link, original date expression,
evidence status, citations and related-person links. Search and branch filters are
retained in the URL. Undated evidence appears separately; name-only profiles get
one undated placeholder without life details.

Cards run newest first around a shared spine, using the tree's branch colors.
Spacing follows the text, not elapsed time. Ranges and open bounds retain their
wording and are grouped by calendar anchors, which do not assert exact event dates.
The linked full-size study retains the linear calendar scale. Exact repeated claims and individually reviewed summaries share one card, with
original narratives and citations in **Additional source observations**. Old
observation links still open the combined card. Dates alone never establish that
two observations are the same event; conflicting dates and unrelated records
remain separate. Source-only notes such as the date someone shared a family recollection remain evidence under the historical event; they do not get dates or counts of their own in the timeline.

## Local development

Prerequisites: the root Poetry environment, Graphviz, the Node version in
`.tool-versions`, and Chrome or Chromium for browser checks. From the repository root:

```sh
poetry sync
npm ci --prefix web --ignore-scripts
poetry run python -m scripts.website
npm run dev --prefix web
```

Open the localhost URL printed by Vite. Data export reads the existing public
archive; it does not research or alter people. Rerun the exporter after archive
changes. `--debug` adds bounded diagnostic logs on stderr. `GITHUB_REPOSITORY`
supplies the source-link destination in CI; local runs resolve the GitHub origin,
or accept an explicit `--repo OWNER/REPO`. Source identity is resolved once at the
CLI boundary and passed into the exporter. Dirty local previews are labeled.

Build and verify from the same root:

```sh
poetry run python -m scripts.website --check
npm run build --prefix web
npm exec --prefix web -- playwright install chromium
npm run test:browser --prefix web
```

On macOS, the installed Chrome can be used without another browser download:

```sh
PUPPETEER_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' npm run test:browser --prefix web
```

Browser tests launch an isolated profile and a localhost preview. They require
local socket and process permissions. The browser configuration owns those
environment inputs; tests consume explicit settings. A preview command does not
deploy the site. Run `npm run preview --prefix web` after a build to review it.

## OpenAPI and public discovery

The [OpenAPI 3.1 description](https://kinship.lavenvale.com/openapi.json) covers
the public static shell, project overview, crawler directives, sitemap, and
descriptor itself. The browser-only `view` selector is documented as an enum in
an extension, not as a callable HTTP parameter. Browsers do not send fragments
to the server. There are no HTTP operations for family data, records, or
timeline or research queries in this contract.

The checked-in JSON is generated from an explicit allowlist, not from the
archive export. Run `npm run openapi --prefix web -- --write` after changing the
contract. The frontend checks reject stale generated output.

## Data and rendering

`scripts/website/models.py` owns the attrs contract. The exporter validates the
existing topology, profiles, events and lifespans, preserves every relationship,
lineage and membership statement, and places nodes using the existing relative
generation rules and Graphviz. Layout coordinates are navigation geometry, not
dates or newly established kinship. Parallel source statements are retained even
when they draw over one another; the details panel exposes them separately.
Household chains are packed as contiguous units after Graphviz supplies the initial
order. Neighborhood compaction preserves each complete couple's midpoint.

The exporter writes `web/public/data/archive.json`, its generated JSON Schema and
allowlisted Markdown documents. TypeScript declarations are generated from that
schema before checks and builds; the browser validates downloaded data against
the same schema. These generated directories are ignored and rebuilt in CI.
Documents load on demand; Plotly loads separately from the search and reading UI.
React, Plotly and the fonts are bundled locally. There is no analytics, account,
database or application-server dependency.

The website includes approved names and relationships for restricted subjects.
Their aliases, places, event timelines, lifespan details, obituary bodies and
research instructions are omitted from the browser profile. The existing reviewed
public documents retain their own scope. The exporter allowlists tracked family
records and evidence-study assets, not repository guides, operational research
journals, or runtime question state. Original scans remain linked to their
retained repository copies or cited custodians. Markdown cannot execute raw HTML;
unsafe URL schemes are rejected and external images are links rather than automatic
third-party requests.

The published static files are public and remain available until replaced. Git
source and source-linked records retain their normal repository history. No claim
is made that a later site update erases earlier published copies.

## GitHub Pages delivery

The repository already uses workflow-based Pages and the custom domain
`tree.aperiodicity.com`. DNS and the Pages domain are managed through the existing
repository configuration, not overwritten by the build. The `github-pages`
environment permits the primary branch.

The website stage runs alongside Python tests, quality, package and security jobs
in the existing CI workflow. It exports the immutable checked-out source, checks
the frontend, builds it, exercises desktop/mobile behavior, then uploads the tested
artifact. The CI gate requires all five source stages. Only a successful push or
manual run on `master` may deploy that exact artifact; PRs, feature branches,
tags, failed checks and cancelled runs cannot publish the site. Deployment uses
GitHub's official pinned Pages actions and short-lived OIDC permission. Concurrent
deployments are serialized. Staging artifacts and failure traces expire after two
days; the served site persists.

Check the **Publish family explorer** job for the actual Pages URL and result.
A successful source build does not establish successful deployment or domain TLS.
HTTPS enforcement belongs to Pages once its custom-domain certificate is ready.

## Upstream contracts

- [Plotly React integration](https://plotly.com/javascript/react/) and
  [Plotly function lifecycle](https://plotly.com/javascript/plotlyjs-function-reference/).
  This application owns a small React lifecycle wrapper around the basic Plotly bundle.
- [Plotly scroll and zoom configuration](https://plotly.com/javascript/configuration-options/).
- [Graphviz JSON output](https://graphviz.org/docs/outputs/json/).
- [Vite static deployment](https://vite.dev/guide/static-deploy.html).
- [GitHub Pages custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

Versions are pinned in `web/package.json` and `web/package-lock.json`. TypeScript
6.0.3 is the newest stable line accepted by the pinned typescript-eslint peer
contract; TypeScript 7 is deferred until that integration supports it.


### Locality controls

Tree color and timeline locality filters read the reviewed geography observations,
not the general places listed on each profile. The URL keeps both the basis
(`locality-by=birth|death|residence`) and optional place ID (`locality`).
Unmatched and withheld places stay neutral. Without a place selection, a
person with several recorded places uses a separate color, with each place
named on hover. Selecting a locality emphasizes its matching nodes without
removing anyone or any connection. In the timeline a location selection
narrows the cards to observations of the same type with matching date bounds
and citations; it does not assign unrelated events to a person's locality.


### Extended tree research layer

Use **Show unverified links** in Extended tree to overlay the archive's already-public
historical leads. Dotted lines distinguish tentative claims, and open circles
mark unresolved identities. Undated, unplaced candidates sit in a separate column
rather than being assigned a generation. The option starts checked in Extended
tree. If turned off, shared Extended tree links preserve that choice. It never
changes the family records or publishes private research. Whole tree and Ancestors retain their own evidence settings.
