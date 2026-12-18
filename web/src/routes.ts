import { readLocalityMode, readLocalityPlace } from './locality.ts';
import type { LocalityMode } from './locality.ts';
import { defaultExtendedDepth, readExtendedDepth } from './extendedTree.ts';
import type { ExtendedDepth } from './extendedTree.ts';
import { isWideTree } from './model.ts';
import type { Scope } from './model';
import type { LifeFilter, PeopleSort } from './directory';
import { parseHiddenRelationshipEvidence, parseHiddenRelationshipKinds } from './treeRelationships.ts';
import type { RelationshipDisplayKind, RelationshipEvidenceKind } from './treeRelationships';
import { parseHiddenTimelineCategories } from './timelineCategories.ts';
import type { TimelineCategory } from './timelineCategories.ts';

export const DEFAULT_TREE_HREF = '#view=tree&person=tree-proband&scope=all';

export const detailTabs = ['overview', 'family', 'timeline', 'sources'] as const;
export const treeScopes = ['all', 'nearby', 'ancestors', 'extended'] as const satisfies readonly Scope[];
export const viewNames = ['tree', 'library', 'timeline'] as const;
export type DetailTab = typeof detailTabs[number];
export type ViewName = typeof viewNames[number];

function isOneOf<T extends string>(options: readonly T[], value: string | null): value is T {
  return value !== null && options.some(option => option === value);
}
export type Route = {
  view: ViewName; person: string; doc: string; anchor: string; tab: DetailTab;
  scope: Scope; branch: string; depth: number; extendedDepth: ExtendedDepth; labels: boolean; details: boolean;
  query: string; event: string; year: string;
  sort: PeopleSort; lifeFilter: LifeFilter; cousins: string; reported: boolean; highlighted: boolean;
  ancestryEvidence: 'recorded' | 'sourced';
  hiddenLinks: RelationshipDisplayKind[];
  hiddenEvidence: RelationshipEvidenceKind[];
  showAncestorShortcuts: boolean;
  showUnverifiedLinks?: boolean;
  localityMode?: LocalityMode;
  workLayer?: boolean;
  localityPlace?: string;
  hiddenTimelineCategories?: TimelineCategory[];
  questionGraph?: boolean;
  question?: string;
};

/** Decode shareable view state, accepting the original person/doc links and bounded control values. */
export function readRoute(hash: string, defaultDetails = false): Route {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const doc = params.get('doc') ?? '';
  const requestedView = params.get('view');
  const view = isOneOf(viewNames, requestedView) ? requestedView : null;
  const activeView = view === 'timeline' ? 'timeline' : view === 'library' || (doc && view !== 'tree') ? 'library' : 'tree';
  const tab = params.get('tab');
  const scope = params.get('scope');
  const depth = Number(params.get('depth') ?? 1);
  const year = params.get('year') ?? '';
  const sort = params.get('sort');
  const lifeFilter = params.get('life');
  const cousins = params.get('cousins') ?? '';
  const isDefaultTree = !hash || hash === DEFAULT_TREE_HREF;
  const question = params.get('question') ?? '';
  return {
    view: activeView,
    person: params.get('person') || 'tree-proband', doc, anchor: params.get('anchor') ?? '',
    tab: isOneOf(detailTabs, tab) ? tab : 'overview',
    scope: isOneOf(treeScopes, scope) ? scope : !params.has('person') ? 'all' : 'nearby', branch: params.get('branch') ?? '',
    depth: Number.isInteger(depth) && depth >= 1 && depth <= 3 ? depth : 1,
    extendedDepth: readExtendedDepth(params.get('extended-depth')),
    labels: params.get('labels') !== '0',
    details: params.has('details') ? params.get('details') !== '0' : (!isDefaultTree && params.has('person')) || defaultDetails,
    query: params.get('q') ?? '', event: params.get('event') ?? '',
    year: /^(\d{4}|undated)$/.test(year) ? year : '',
    sort: sort === 'longest' || sort === 'shortest' || sort === 'earliest' || sort === 'latest' ? sort : 'name',
    lifeFilter: lifeFilter === 'birth' || lifeFilter === 'complete' || lifeFilter === 'unknown' ? lifeFilter : '',
    cousins: /^(any|recorded|[1-9]\d*:\d+)$/.test(cousins) ? cousins : '',
    reported: params.get('reported') === '1',
    ancestryEvidence: params.get('ancestry') === 'sourced' || (scope === 'ancestors' && params.get('reported') === '0')
      ? 'sourced' : 'recorded',
    highlighted: params.get('highlight') === '1',
    workLayer: params.get('work') === '1',
    questionGraph: (view === 'tree' || (!view && !doc)) && params.get('questions') === '1',
    question: /^[a-z0-9-]{1,80}$/.test(question) ? question : '',
    localityMode: readLocalityMode(params.get('locality-by')),
    localityPlace: readLocalityMode(params.get('locality-by')) ? readLocalityPlace(params.get('locality')) : '',
    hiddenLinks: parseHiddenRelationshipKinds(params.get('hide-links')),
    hiddenEvidence: parseHiddenRelationshipEvidence(params.get('hide-evidence')),
    showAncestorShortcuts: params.get('ancestor-shortcuts') === '1',
    showUnverifiedLinks: activeView === 'tree' && scope === 'extended' ? params.get('unverified') !== '0' : undefined,
    hiddenTimelineCategories: params.has('hide-events') ? parseHiddenTimelineCategories(params.get('hide-events')) : undefined,
  };
}

/** Encode navigable state in a static-host-safe URL; DOM IDs are carried inside the fragment route. */
export function routeHref(route: Route, changes: Partial<Route> = {}): string {
  const next = { ...route, ...changes };
  const params = new URLSearchParams({ view: next.view, person: next.person });
  if (next.tab !== 'overview') params.set('tab', next.tab);
  params.set('scope', next.scope);
  if (next.branch) params.set('branch', next.branch);
  if (next.depth !== 1) params.set('depth', String(next.depth));
  if (next.scope === 'extended' && next.extendedDepth !== defaultExtendedDepth) params.set('extended-depth', String(next.extendedDepth));
  if (next.view === 'tree' && next.scope === 'extended' && next.showUnverifiedLinks === false) params.set('unverified', '0');
  if (!next.labels) params.set('labels', '0');
  if (next.hiddenLinks.length) params.set('hide-links', parseHiddenRelationshipKinds(next.hiddenLinks.join(',')).join(','));
  if (next.hiddenEvidence.length) params.set('hide-evidence', parseHiddenRelationshipEvidence(next.hiddenEvidence.join(',')).join(','));
  if (next.showAncestorShortcuts) params.set('ancestor-shortcuts', '1');
  if (!next.details) params.set('details', '0');
  else if (changes.details === true || (route.person === 'tree-proband' && next.person === 'tree-proband' && next.view === 'tree')) params.set('details', '1');
  if (next.query) params.set('q', next.query);
  if (next.sort !== 'name') params.set('sort', next.sort);
  if (next.lifeFilter) params.set('life', next.lifeFilter);
  if (next.cousins) params.set('cousins', next.cousins);
  if (next.reported) params.set('reported', '1');
  if (next.ancestryEvidence === 'sourced') params.set('ancestry', 'sourced');
  if (next.highlighted && next.view === 'tree' && isWideTree(next.scope)) params.set('highlight', '1');
  if (next.view === 'tree' && next.workLayer) params.set('work', '1');
  if (next.view === 'tree' && next.questionGraph) {
    params.set('questions', '1');
    if (next.question && /^[a-z0-9-]{1,80}$/.test(next.question)) params.set('question', next.question);
  }
  if (next.view !== 'library' && next.localityMode) {
    params.set('locality-by', next.localityMode);
    if (next.localityPlace) params.set('locality', next.localityPlace);
  }
  if (next.view === 'library') {
    if (next.doc) params.set('doc', next.doc);
    if (next.anchor) params.set('anchor', next.anchor);
  }
  if (next.view === 'timeline') {
    if (next.hiddenTimelineCategories?.length) params.set('hide-events', parseHiddenTimelineCategories(next.hiddenTimelineCategories.join(',')).join(','));
    if (next.event) params.set('event', next.event);
    if (next.year) params.set('year', next.year);
  }
  return `#${params}`;
}
