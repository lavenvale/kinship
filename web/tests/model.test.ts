import { localityColor, localityIndex, matchesLocalityEvent, personLocalities } from '../src/locality.ts';
import { extendedResearchView, withExtendedTree } from '../src/extendedTree.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { indexArchive, lifeLabel, personEdges, plotText, resolveLink, searchPeople, selectView, traverse } from '../src/model.ts';
import type { WebArchive } from '../src/archive.generated';
import { readableLabels } from '../src/labels.ts';
import { treeGeometry, unplacedResearchLeads } from '../src/treeGeometry.ts';
import { isProvisional, matchesRelationshipEvidence, nearbyRelationships, relationshipLabel, relationshipStyle } from '../src/treeRelationships.ts';
import { sourceHref, sourceParts } from '../src/sourceReferences.ts';
import { DEFAULT_TREE_HREF, readRoute, routeHref } from '../src/routes.ts';
import { filterLifeDates, lifespanWindow, sortDirectory } from '../src/directory.ts';
import type { WebEdge, WebPerson } from '../src/archive.generated';
import { cousinLabel, cousinsOf, matchesCousin, traceAncestry } from '../src/kinship.ts';
import { historyGroups, selectHistory } from '../src/history.ts';
import { publicQuestions } from '../src/publicQuestions.ts';

const archive: WebArchive = JSON.parse(readFileSync(new URL('../public/data/archive.json', import.meta.url), 'utf8'));
const index = indexArchive(archive);

test('citation tokens keep exact IDs, surrounding punctuation and unknown text', () => {
  const text = '(S06), S12/S06; L01. XS06 S06a S999 S06_suffix';
  const parts = sourceParts(text, new Set(['S06', 'S12', 'L01']));
  assert.equal(parts.map(part => part.text).join(''), text);
  assert.deepEqual(parts.filter(part => part.id).map(part => part.id), ['S06', 'S12', 'S06', 'L01']);
  const route = new URLSearchParams(sourceHref('S06').slice(1));
  assert.equal(route.get('doc'), 'pkg/kinship-data/src/kinship_data/sources/README.md');
  assert.equal(route.get('anchor'), 'source-S06');
  assert.deepEqual(sourceParts('', new Set()), []);
});

test('whole-tree navigation retains every identity, disconnected leads and parallel source edges', () => {
  const view = selectView(archive, index, 'tree-proband', 'all', '');
  assert.deepEqual(view.people.map(row => row.person.id), archive.people.map(row => row.person.id));
  assert.deepEqual(view.edges, archive.edges);
  assert.equal(new Set(view.people.map(row => row.person.id)).size, archive.people.length);
});

test('bounded traversal terminates on cycles and preserves isolated people', () => {
  const adjacency = new Map([['a', new Set(['b'])], ['b', new Set(['a', 'c'])], ['c', new Set(['b'])], ['alone', new Set<string>()]]);
  assert.deepEqual([...traverse(adjacency, 'a', 1)], ['a', 'b']);
  assert.deepEqual([...traverse(adjacency, 'a', Infinity)], ['a', 'b', 'c']);
  assert.deepEqual([...traverse(adjacency, 'alone', 2)], ['alone']);
  assert.equal(traverse(adjacency, 'missing', 2).size, 0);
});

test('search distinguishes independent namesakes and accepts name/place terms', () => {
  const results = searchPeople(archive.people, 'John Fackler');
  assert.ok(results.length > 1);
  assert.equal(new Set(results.map(row => row.person.id)).size, results.length);
  assert.ok(searchPeople(archive.people, 'impossible nonexistent name').length === 0);
});

test('restricted profiles export no life details and provisional relationships stay provisional', () => {
  for (const row of archive.people.filter(row => !row.profile.search_allowed)) {
    assert.deepEqual(row.events, []);
    assert.equal(row.lifespan, null);
    assert.deepEqual(row.profile.places, []);
    assert.equal(lifeLabel(row), 'Name & relationships');
  }
  assert.ok(personEdges(archive, index, 'elijah-allis').some(edge => edge.status === 'unresolved'));
});

test('source links route documents locally, retain pinned original links and reject unsafe schemes', () => {
  const source = 'pkg/kinship-data/src/kinship_data/sources/README.md';
  assert.match(resolveLink('photos.md', source, archive) ?? '', /^#doc=/);
  const original = archive.files.find(path => path.startsWith('pkg/kinship-data/src/kinship_data/sources/') && path.endsWith('.jpg'))!;
  assert.equal(resolveLink(original.split('/').at(-1)!, source, archive), `https://raw.githubusercontent.com/${archive.repository}/${archive.revision}/${original}`);
  for (const unsafe of ['javascript:alert(1)', 'data:text/html,x', '//other.invalid/x', '../../../../../../../etc/passwd', 'missing.pdf']) {
    assert.equal(resolveLink(unsafe, source, archive), undefined);
  }
  assert.equal(resolveLink('https://example.org/record', source, archive), 'https://example.org/record');
  assert.equal(plotText('<script>&'), '&lt;script&gt;&amp;');
});

test('deep links round-trip navigation state and retain original person/document URLs', () => {
  assert.equal(readRoute('#person=roger').person, 'roger');
  assert.equal(readRoute('#person=roger').scope, 'nearby');
  assert.equal(readRoute('#doc=README.md&anchor=people').view, 'library');
  const state = { ...readRoute('#person=roger'), tab: 'sources' as const, scope: 'all' as const,
    branch: 'maternal-misso-paolini', depth: 3, labels: false, details: false, query: 'John & Mary' };
  assert.deepEqual(readRoute(routeHref(state)), state);
  const timeline = { ...readRoute('#view=timeline'), event: 'timeline:roger:2', year: '1918' };
  assert.deepEqual(readRoute(routeHref(timeline)), timeline);
  for (const value of ['0', '-1', '4', 'NaN', '2.5']) assert.equal(readRoute(`#depth=${value}`).depth, 1);
  assert.equal(readRoute('#tab=invalid&scope=invalid').tab, 'overview');
  assert.equal(readRoute('#tab=invalid&scope=invalid').scope, 'all');
  assert.equal(readRoute('').scope, 'all');
  assert.equal(readRoute(DEFAULT_TREE_HREF).details, false);
  assert.equal(readRoute(DEFAULT_TREE_HREF, true).details, true);
  const filters = { sort: 'oldest', life: 'birth', cousins: '1:2', reported: '1' };
  const directory = readRoute(`#${new URLSearchParams(filters)}`);
  assert.equal(directory.sort, 'name');
  assert.equal(directory.lifeFilter, 'birth');
  assert.equal(directory.cousins, '1:2');
  assert.deepEqual(readRoute(routeHref(directory)), directory);
  assert.equal(readRoute('#scope=nearby').scope, 'nearby');
});

test('all navigation scopes keep each visible couple on opposite sides of its connector', () => {
  for (const scope of ['nearby', 'ancestors', 'all'] as const) {
    for (const row of archive.people) {
      const view = selectView(archive, index, row.person.id, scope, '');
      const points = new Map(view.people.map(person => [person.person.id, person.position]));
      for (const group of view.households) {
        const members = group.members.map(id => points.get(id));
        if (members.some(point => !point) || members.length !== 2) continue;
        const [left, right] = members;
        assert.ok(group.position.x > Math.min(left!.x, right!.x));
        assert.ok(group.position.x < Math.max(left!.x, right!.x));
        assert.equal(group.position.x, (left!.x + right!.x) / 2);
        assert.equal(group.position.y, left!.y);
        assert.equal(left!.y, right!.y);
      }
    }
  }
});

test('complete history groups retain every observation, privacy boundary and date qualification', () => {
  const selected = selectHistory(archive.history, index.people, '', '');
  const groups = historyGroups(selected);
  assert.deepEqual(groups.flatMap(group => group.events), archive.history);
  assert.equal(groups.at(-1)?.key, 'undated');
  assert.equal(new Set(selected.map(event => event.person_id)).size, archive.people.length);
  assert.ok(selected.some(event => event.id.startsWith('travel:')));
  assert.ok(selected.some(event => event.id.startsWith('lifespan:')));
  const janet = selected.find(event => event.person_id === 'janet-barry' && event.record.date === '2021-08-01');
  assert.ok(janet?.references?.some(reference =>
    reference.record.date === 'Before 2021' && reference.record.context_for === janet.record.date));
  assert.ok(!selected.some(event => event.person_id === 'janet-barry' && event.record.date === 'Before 2021'));
  const before = JSON.stringify(archive.history);
  const filtered = selectHistory(archive.history, index.people, 'Roger', 'maternal-misso-paolini');
  assert.ok(filtered.length > 0 && filtered.length < selected.length);
  assert.equal(JSON.stringify(archive.history), before);
  for (const event of selected.filter(event => !index.people.get(event.person_id)!.profile.search_allowed)) {
    assert.equal(event.window.start, null);
    assert.equal(event.window.end, null);
    assert.equal(event.record.date, 'Undated');
    assert.deepEqual(event.record.sources ?? [], []);
  }
});

test('person selection, scope and branch filters never mutate the full archive', () => {
  const before = JSON.stringify(archive);
  for (const row of archive.people) {
    const focused = selectView(archive, index, row.person.id, 'nearby', '');
    assert.ok(focused.people.some(person => person.person.id === row.person.id));
  }
  const maternal = selectView(archive, index, 'tree-proband', 'all', 'maternal-misso-paolini');
  assert.ok(maternal.people.length < archive.people.length);
  assert.ok(maternal.people.every(row => ['maternal-misso-paolini', 'both'].includes(row.person.branch)));
  assert.equal(JSON.stringify(archive), before);
});

test('named branches retain explicitly shared family and existing links, without matching surnames', () => {
  const row = archive.people[0];
  const person = (id: string, name: string, branch: string): WebPerson => ({
    ...row, person: { ...row.person, id, name, branch },
  });
  const people = [
    person('paternal-parent', 'Paternal Parent', 'paternal-doyle'),
    person('maternal-parent', 'Maternal Parent', 'maternal-misso-paolini'),
    person('focus', 'Selected Othername', 'both'),
    person('peer', 'Sibling Othername', 'both'),
    person('same-name', 'Unrelated Doyle', 'fackler-leads'),
  ];
  const parentLink = (a: string, b: string): WebEdge => ({
    id: a + '/' + b, a, b, kind: 'parent-child', status: 'documented',
    label: '', basis: 'Synthetic fixture only', date: '', sources: ['S1'],
  });
  const edges = [
    parentLink('paternal-parent', 'focus'),
    parentLink('paternal-parent', 'peer'),
    parentLink('maternal-parent', 'focus'),
  ];
  const sample = { ...archive, people, edges, households: [] };
  const fixtureIndex = indexArchive(sample);
  const paternal = selectView(sample, fixtureIndex, 'focus', 'all', 'paternal-doyle');
  assert.deepEqual(paternal.people.map(record => record.person.id), ['paternal-parent', 'focus', 'peer']);
  assert.deepEqual(paternal.edges, edges.slice(0, 2));
  assert.deepEqual(selectView(sample, fixtureIndex, 'focus', 'all', 'maternal-misso-paolini')
    .people.map(record => record.person.id), ['maternal-parent', 'focus', 'peer']);
  assert.deepEqual(selectView(sample, fixtureIndex, 'focus', 'all', 'both').people.map(record => record.person.id),
    ['focus', 'peer']);
  assert.deepEqual(selectView(sample, fixtureIndex, 'focus', 'all', 'fackler-leads').people.map(record => record.person.id),
    ['same-name']);
});

test('crowded map labels remain contained and nonoverlapping at different zoom scales', () => {
  const candidates = [
    { id: 'a', name: 'A long family name', x: 100, y: 40 },
    { id: 'b', name: 'Another family name', x: 110, y: 40 },
    { id: 'c', name: 'Third person', x: 230, y: 120 },
  ];
  const before = JSON.stringify(candidates);
  const compact = readableLabels(candidates, 'b', 400, 220, text => text.length * 7);
  assert.ok(compact.some(label => label.id === 'b'));
  assert.ok(!compact.some(label => label.id === 'a'));
  const expanded = readableLabels(candidates.map((row, i) => ({ ...row, x: 100 + i * 220 })), 'b', 700, 220, text => text.length * 7);
  assert.equal(expanded.length, 3);
  for (const labels of [compact, expanded]) {
    for (const a of labels) {
      assert.ok(a.x >= 0 && a.y >= 0);
      for (const b of labels.filter(other => other.id !== a.id)) {
        assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
      }
    }
  }
  assert.equal(JSON.stringify(candidates), before);
});


test('directory orders known and ranged dates without guessing unknown or private endpoints', () => {
  const row = (id: string, birth: number | null, death: number | null): WebPerson => ({
    person: { ...archive.people[0].person, id, name: id },
    profile: { ...archive.people[0].profile, search_allowed: true },
    events: [], position: { x: 0, y: 0 },
    lifespan: { birth_year: birth, death_year: death, sources: ['S01'] },
  });
  const early = row('Early', 1700, 1760);
  const long = row('Long', 1820, 1905);
  const livingUnknown = row('No-death', 1970, null);
  const detailsRestricted = row('Private', 1630, 1730);
  detailsRestricted.profile.search_allowed = false;
  const ranged = row('Range', null, 1900);
  Object.assign(ranged.lifespan!, JSON.parse('{"birth_year_range":[1810,1815]}'));
  const people = [livingUnknown, long, early, detailsRestricted, ranged];
  const ids = (list: WebPerson[]) => list.map(person => person.person.id);
  assert.deepEqual(ids(sortDirectory(people, 'earliest')), ['Early', 'Range', 'Long', 'No-death', 'Private']);
  assert.deepEqual(ids(sortDirectory(people, 'latest')), ['No-death', 'Long', 'Range', 'Early', 'Private']);
  assert.deepEqual(ids(sortDirectory(people, 'longest')), ['Range', 'Long', 'Early', 'No-death', 'Private']);
  assert.deepEqual(ids(sortDirectory(people, 'shortest')), ['Early', 'Long', 'Range', 'No-death', 'Private']);
  assert.deepEqual(lifespanWindow(ranged), { low: 85, high: 90, approximate: true });
  assert.equal(lifespanWindow(livingUnknown), undefined);
  assert.equal(filterLifeDates(detailsRestricted, 'birth'), false);
  assert.equal(filterLifeDates(detailsRestricted, 'unknown'), true);
  assert.equal(filterLifeDates(livingUnknown, 'complete'), false);
  assert.deepEqual(ids(people), ['No-death', 'Long', 'Early', 'Private', 'Range']);
});

test('cousins have symmetric degree and removal with parallel routes, but not inferred from social ties', () => {
  const ids = ['gp1', 'gp2', 'p', 'u', 'a', 'sibling', 'c', 'removed', 'twice', 'lead', 'social', 'recorded', 'isolated'];
  const people = ids.map(id => ({ ...archive.people[0], person: { ...archive.people[0].person, id } }));
  function edge(a: string, b: string, status = 'documented', kind = 'parent-child'): WebEdge {
    return { id: `${a}-${b}-${kind}`, a, b, status, kind, sources: ['S01'], label: kind, date: '', basis: '' };
  }
  const graph = { ...archive, people, households: [], edges: [
    edge('gp1', 'p'), edge('gp2', 'p'), edge('gp1', 'u'), edge('gp2', 'u'), edge('p', 'a'), edge('p', 'sibling'),
    edge('u', 'c'), edge('c', 'removed'), edge('removed', 'twice'), edge('u', 'lead', 'family-reported'),
    edge('u', 'social', 'documented', 'spouse'), edge('u', 'isolated', 'unresolved'), edge('a', 'recorded', 'family-reported', 'cousin'),
  ] };
  const kin = cousinsOf(graph, 'a');
  assert.equal(cousinLabel(kin.get('c')!), 'First cousin');
  assert.equal(cousinLabel(kin.get('removed')!), 'First cousin once removed');
  assert.equal(cousinLabel(kin.get('twice')!), 'First cousin twice removed');
  assert.equal(cousinLabel(cousinsOf(graph, 'twice').get('a')!), 'First cousin twice removed');
  assert.equal(cousinLabel(kin.get('recorded')!), 'Cousin · degree not established');
  const cousin = kin.get('c');
  assert.ok(cousin?.kind === 'calculated');
  assert.deepEqual(cousin.paths.map(path => path.ancestor), ['gp1', 'gp2']);
  for (const id of ['gp1', 'p', 'sibling', 'u', 'lead', 'social', 'isolated']) assert.equal(kin.get(id), undefined);
  assert.ok(matchesCousin(kin.get('twice'), '1:2'));
  assert.equal(matchesCousin(kin.get('c'), '1:2'), false);
  const lead = cousinsOf(graph, 'a', true).get('lead');
  assert.ok(lead?.kind === 'calculated');
  assert.equal(lead.basis, 'family-reported');
});

test('Close family contains the two recorded parents and three siblings, not aunt or cousin links', () => {
  const close = selectView(archive, index, 'tree-proband', 'nearby', '');
  assert.deepEqual(new Set(close.people.map(row => row.person.id)),
    new Set(['tree-proband', 'maternal-link', 'doyle-start', 'lindsey-doyle', 'serena-doyle', 'jillian-doyle']));
  assert.ok(close.edges.every(edge => edge.kind !== 'cousin' && edge.kind !== 'niece-nephew-aunt-uncle'));
  const whole = selectView(archive, index, 'tree-proband', 'all', '');
  assert.ok(whole.edges.some(edge => edge.kind === 'cousin' && edge.a === 'tree-proband'));
});

test('ancestral highlighting follows cited parents only, with explicit reported opt-in', () => {
  const people = ['root', 'mother', 'grandfather', 'reported', 'spouse', 'adoption', 'uncited'].map(id => ({ person: { id } } as WebPerson));
  const edge = (id: string, a: string, b: string, kind: string, status = 'documented', sources = ['S01']) =>
    ({ id, a, b, kind, status, sources } as WebEdge);
  const edges = [
    edge('mother-root', 'mother', 'root', 'parent-child'),
    edge('grandparent-mother', 'grandfather', 'mother', 'biological-parent-child'),
    edge('reported-root', 'reported', 'root', 'parent-child', 'family-reported', []),
    edge('spouse-root', 'spouse', 'root', 'spouse'),
    edge('adoptive-root', 'adoption', 'root', 'adoptive-parent-child'),
    edge('uncited-root', 'uncited', 'root', 'parent-child', 'documented', []),
  ];
  const testArchive = { ...archive, people, edges };
  const strict = traceAncestry(testArchive, 'root');
  assert.deepEqual([...strict.people], ['root', 'mother', 'grandfather']);
  assert.deepEqual([...strict.edges], ['mother-root', 'grandparent-mother']);
  assert.deepEqual([...traceAncestry(testArchive, 'root', true).people], ['root', 'mother', 'reported', 'grandfather']);
  const route = { ...readRoute(DEFAULT_TREE_HREF), highlighted: true };
  assert.equal(readRoute(routeHref(route)).highlighted, true);
  assert.equal(readRoute(routeHref(route, { scope: 'ancestors' })).highlighted, false);
});

test('tree routes same-generation links around intervening people and keeps adjacent spouses horizontal', () => {
  const view = selectView(archive, index, 'lynde-ellis-1815', 'all', '');
  const unplaced = unplacedResearchLeads(archive.people, archive.edges);
  assert.ok(unplaced.some(row => row.person.id === 'lynde-ellis-1815'));
  assert.ok(view.people.some(row => row.person.id === 'lynde-ellis-1815'));
  const people = view.people.filter(row => !unplaced.includes(row));
  const { points, paths, implied } = treeGeometry(people, view.households, view.edges);
  assert.equal(points.has('lynde-ellis-1815'), false);
  for (const { id, a, b } of view.edges) {
    if (points.has(a) && points.has(b) && !implied.has(id)) {
      assert.equal(paths.get(id)?.[0], points.get(a));
      assert.equal(paths.get(id)?.at(-1), points.get(b));
    }
  }
  const spouse = view.edges.find(edge => edge.kind === 'spouse' && edge.a === 'roger' && edge.b === 'grandmother-link')!;
  const arc = paths.get(spouse.id)!;
  assert.ok(arc.length > 2);
  assert.ok(arc.slice(1, -1).every(point => point.y > points.get(spouse.a)!.y));
  const adjacent = view.edges.find(edge => edge.kind === 'spouse' && edge.a === 'leonard' && edge.b === 'elizabeth-dayworker')!;
  assert.equal(paths.get(adjacent.id)?.length, 2);
});

test('the plot prefers a cited two-step parent chain but preserves the explicit source claim', () => {
  const rows = (['grandparent', 'parent', 'child', 'older'] as const).map((id, x): WebPerson => ({
    ...archive.people[0], person: { ...archive.people[0].person, id, status: 'documented' }, position: { x, y: x * 160 },
  }));
  const edge = (id: string, a: string, b: string, kind: WebEdge['kind'] = 'parent-child'): WebEdge => ({
    id, a, b, kind, status: 'documented', sources: ['S06'], label: '', basis: '', date: '',
  });
  const upper = edge('upper', 'grandparent', 'parent');
  const lower = { ...edge('lower', 'parent', 'child', 'biological-parent-child'), status: 'transcription-supported' as const };
  const gap = edge('grandparent-claim', 'grandparent', 'child', 'grandparent-grandchild');
  const older = edge('earliest', 'older', 'grandparent');
  const greatGap = edge('great-claim', 'older', 'child', 'great-grandparent-great-grandchild');
  const wrongDegree = edge('wrong-degree', 'older', 'child', 'grandparent-grandchild');
  const all = [upper, lower, gap, older, greatGap, wrongDegree];
  const geometry = treeGeometry(rows, [], all);
  assert.deepEqual([...geometry.implied], [gap.id, greatGap.id]);
  assert.ok(geometry.paths.has(wrongDegree.id));
  assert.ok(treeGeometry(rows, [], all, true).paths.has(gap.id));
  assert.ok(geometry.paths.has(upper.id) && geometry.paths.has(lower.id) && !geometry.paths.has(gap.id));
  const fixture = { ...archive, people: rows, households: [], edges: all };
  assert.ok(personEdges(fixture, indexArchive(fixture), 'child').some(row => row.id === gap.id));

  for (const weak of [
    { ...lower, status: 'family-reported' }, { ...lower, status: 'inferred' },
    { ...lower, status: 'unresolved' }, { ...lower, sources: [] },
    { ...lower, kind: 'adoptive-parent-child' }, { ...lower, kind: 'lineage' },
    { ...lower, a: 'child', b: 'parent' },
  ]) {
    assert.ok(treeGeometry(rows, [], [upper, weak, gap]).paths.has(gap.id));
  }
  assert.ok(treeGeometry(rows.filter(row => row.person.id !== 'parent'), [], all).paths.has(gap.id));
  const uncertain = rows.map(row => row.person.id === 'parent'
    ? { ...row, person: { ...row.person, status: 'unresolved' as const } } : row);
  assert.ok(treeGeometry(uncertain, [], all).paths.has(gap.id));
});

test('relationship colors do not turn household membership or research into kinship, and curves are hittable', () => {
  const marriage = archive.edges.find(edge => edge.kind === 'spouse')!;
  const membership = archive.edges.find(edge => edge.kind === 'membership')!;
  const guess = archive.edges.find(edge => edge.kind === 'possible-same-person')!;
  assert.equal(relationshipStyle(marriage), 'partners');
  assert.equal(relationshipStyle(membership), 'household');
  assert.equal(relationshipLabel(membership), 'Household membership');
  assert.equal(relationshipStyle(guess), 'context');
  assert.ok(isProvisional(guess));
  const curve = [{ x: 0, y: 0 }, { x: 25, y: 25 }, { x: 50, y: 0 }];
  const hits = new Map([['curve', curve], ['parallel', curve], ['base', [curve[0], curve[2]]]]);
  assert.deepEqual(nearbyRelationships({ x: 15, y: 15 }, hits, 1).map(hit => hit.id), ['curve', 'parallel']);
  assert.deepEqual(nearbyRelationships({ x: 25, y: 0 }, hits, 1).map(hit => hit.id), ['base']);
});

test('map controls reserve only their actual rectangle', () => {
  const candidates = [
    { id: 'top', name: 'Top', x: 230, y: 0 },
    { id: 'bottom', name: 'Bottom', x: 230, y: 120 },
  ];
  const labels = readableLabels(candidates, 'top', 280, 220, text => text.length * 7,
    [{ x: 200, y: 0, width: 80, height: 90 }]);
  assert.deepEqual(labels.map(label => label.id), ['bottom']);
});

test('Ancestors includes existing parent testimony unless explicitly filtered to sourced links', () => {
  const view = selectView(archive, index, 'tree-proband', 'ancestors', '');
  const ids = new Set(view.people.map(row => row.person.id));
  for (const id of ['tree-proband', 'maternal-link', 'doyle-start', 'roger', 'janet-barry', 'earl-james-doyle']) {
    assert.ok(ids.has(id), id);
  }
  assert.deepEqual(ids, traceAncestry(archive, 'tree-proband', true, true).people);
  for (const id of ['john-doyle-uncle', 'james-wooldridge-sr', 'lindsey-doyle', 'scott-miller', 'frances-father', 'elijah-allis', 'lydia-warren']) {
    assert.ok(!ids.has(id), id);
  }
  assert.equal(view.households.length, 0);
  assert.deepEqual(new Set(view.edges.filter(edge => edge.b === 'tree-proband').map(edge => edge.status)), new Set(['family-reported']));
  assert.ok(view.edges.every(edge => ['parent-child', 'biological-parent-child',
    'grandparent-grandchild', 'great-grandparent-great-grandchild'].includes(edge.kind)));
  const earlView = selectView(archive, index, 'earl-james-doyle', 'ancestors', '');
  assert.deepEqual(new Set(earlView.people.map(row => row.person.id)),
    new Set(traceAncestry(archive, 'earl-james-doyle', true, true).people));
  assert.ok(earlView.people.some(row => row.person.id === 'john-m-doyle'));
  assert.ok(!earlView.people.some(row => ['tree-proband', 'janet-barry'].includes(row.person.id)));
  assert.deepEqual(selectView(archive, index, 'tree-proband', 'ancestors', '', false).people.map(row => row.person.id), ['tree-proband']);

  const earlLink = view.edges.filter(edge => edge.a === 'earl-james-doyle' && edge.b === 'doyle-start');
  assert.deepEqual(earlLink.map(edge => [edge.kind, edge.status]), [['parent-child', 'family-reported']]);
  assert.deepEqual(new Set(traceAncestry(archive, 'earl-james-doyle').people),
    new Set(['earl-james-doyle', 'john-m-doyle', 'frances-e-doyle']));
  const citedAllis = [...traceAncestry(archive, 'grandmother-link').people];
  assert.ok(citedAllis.includes('thomas-allis'));
  assert.ok(!citedAllis.includes('elijah-allis'));
  const pearlLink = selectView(archive, index, 'pearl-allis', 'ancestors', '').edges.find(edge => edge.a === 'clement-allis' && edge.b === 'pearl-allis');
  assert.equal(pearlLink?.status, 'documented');
  assert.deepEqual(new Set(pearlLink?.sources), new Set(['S16', 'S25']));

  const legacy = readRoute('#view=tree&person=tree-proband&scope=ancestors&details=1&reported=0');
  assert.equal(legacy.ancestryEvidence, 'sourced');
  assert.equal(legacy.reported, false);
  assert.deepEqual(readRoute(routeHref(legacy)), legacy);
  assert.equal(readRoute('#view=tree&person=tree-proband&scope=ancestors&details=1').ancestryEvidence, 'recorded');
});

test('Ancestors projects upward evidence only, including an explicit gap when the parent is unknown', () => {
  const seed = archive.people[0]!;
  const ids = ['root', 'parent', 'grandparent', 'oldest', 'sibling', 'in-law', 'adopter', 'step', 'weak', 'other'];
  const people = ids.map(id => ({ ...seed, person: { ...seed.person, id } }));
  const edge = (a: string, b: string, kind: WebEdge['kind'], status: WebEdge['status'] = 'documented'): WebEdge =>
    ({ id: a + '/' + b, a, b, kind, status, label: '', basis: '', date: '', sources: ['S01'] });
  const edges = [
    edge('parent', 'root', 'parent-child'), edge('grandparent', 'parent', 'grandparent-grandchild'),
    edge('oldest', 'grandparent', 'biological-parent-child'), edge('parent', 'sibling', 'parent-child'),
    edge('parent', 'in-law', 'spouse'), edge('adopter', 'root', 'adoptive-parent-child'),
    edge('step', 'parent', 'spouse'), edge('weak', 'root', 'parent-child', 'unresolved'),
    edge('other', 'sibling', 'biological-parent-child'), edge('root', 'sibling', 'sibling'),
    edge('other', 'parent', 'spouse'),
  ];
  const fixture = { ...archive, people, edges };
  const indexed = indexArchive(fixture);
  const rootView = selectView(fixture, indexed, 'root', 'ancestors', '', false);
  assert.deepEqual(rootView.people.map(row => row.person.id), ['root', 'parent', 'grandparent', 'oldest']);
  assert.deepEqual(rootView.edges.map(row => row.id), ['parent/root', 'grandparent/parent', 'oldest/grandparent']);
  const siblingView = selectView(fixture, indexed, 'sibling', 'ancestors', '');
  assert.deepEqual(siblingView.people.map(row => row.person.id), ['parent', 'grandparent', 'oldest', 'sibling', 'other']);
  assert.deepEqual(siblingView.edges.map(row => row.id), ['grandparent/parent', 'oldest/grandparent', 'parent/sibling', 'other/sibling']);
});

test('Ancestors renders an inferred parent in the broad view, but never as sourced or highlighted bloodline', () => {
  const inferred: WebEdge = {
    id: 'derived/birth-during-recorded-marriage/james-wooldridge-sr/john-doyle-uncle',
    a: 'james-wooldridge-sr', b: 'john-doyle-uncle', kind: 'biological-parent-child', status: 'inferred',
    label: 'Possible parent', basis: 'Synthetic test fixture only', date: '', sources: ['S38'],
  };
  const sample = { ...archive, edges: [...archive.edges, inferred] };
  const sampleIndex = indexArchive(sample);
  assert.ok(selectView(sample, sampleIndex, inferred.b, 'ancestors', '').edges.some(edge => edge.id === inferred.id));
  assert.ok(!selectView(sample, sampleIndex, inferred.b, 'ancestors', '', false).edges.some(edge => edge.id === inferred.id));
  assert.ok(!traceAncestry(sample, inferred.b, true).edges.has(inferred.id));
  assert.ok(isProvisional(inferred));
});

test('Sadie’s cited grandparent link highlights only the known lineage and does not count as a parent step', () => {
  const sadie = 'sadie-richard-grandchild';
  const { people, edges } = traceAncestry(archive, sadie);
  for (const id of [sadie, 'richard-miller', 'jesse-miller', 'mildred-robertson']) assert.ok(people.has(id), id);
  assert.ok(!people.has('sharon-miller'));
  const shown = archive.edges.filter(edge => edges.has(edge.id) && edge.b === sadie);
  assert.deepEqual(shown.map(edge => [edge.a, edge.kind, edge.status, edge.sources]),
    [['richard-miller', 'grandparent-grandchild', 'documented', ['S87']]]);
  assert.ok(!cousinsOf(archive, sadie).has('richard-miller'));
  const earl = traceAncestry(archive, 'earl-james-doyle');
  assert.ok(earl.people.has('earl-james-doyle'));
  assert.ok(!earl.people.has('janet-barry'));
});

test('display ancestry can traverse a cited two-generation gap but excludes weak and household-only jumps', () => {
  const ids = ['root', 'older', 'oldest', 'uncited', 'candidate', 'reported', 'spouse'];
  const people = ids.map(id => ({ person: { id } } as WebPerson));
  const edge = (id: string, a: string, b: string, kind: string, status = 'documented', sources = ['S01']) =>
    ({ id, a, b, kind, status, sources } as WebEdge);
  const edges = [
    edge('great-grandparent', 'older', 'root', 'great-grandparent-great-grandchild'),
    edge('parent', 'oldest', 'older', 'parent-child'),
    edge('uncited', 'uncited', 'root', 'grandparent-grandchild', 'documented', []),
    edge('candidate', 'candidate', 'root', 'grandparent-grandchild', 'unresolved'),
    edge('reported', 'reported', 'root', 'grandparent-grandchild', 'family-reported'),
    edge('spouse', 'spouse', 'root', 'spouse'),
    edge('group', 'household', 'root', 'grandparent-grandchild'),
  ];
  const ancestry = traceAncestry({ ...archive, people, edges }, 'root', true);
  assert.deepEqual([...ancestry.people], ['root', 'older', 'oldest']);
  assert.deepEqual([...ancestry.edges], ['great-grandparent', 'parent']);
});

test('the extended tree preserves core positions and defaults to every reachable reviewed link', () => {
  const seed = archive.people.find(row => row.person.id === 'edna-allis')!;
  const ids = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
  const people = [...ids, 'disconnected'].map(id => ({ ...seed, person: { ...seed.person, id } }));
  const edge = (a: string, b: string): WebEdge => ({
    id: `extended/${a}/${b}`, a, b, kind: 'parent-child', status: 'documented',
    sources: ['S160'], date: '', label: '', basis: 'fixture',
  });
  const fixture: WebArchive = {
    ...archive, extended: { people, edges: [
      ...ids.map((id, i) => edge(ids[i - 1] ?? 'edna-allis', id)), edge('eight', 'one'),
    ] },
  };
  const expanded = withExtendedTree(fixture);
  assert.deepEqual(expanded.people.slice(0, archive.people.length), archive.people);
  // The cycle closes within the reviewed branch and does not add duplicate nodes.
  assert.deepEqual(expanded.people.slice(archive.people.length).map(row => row.person.id).sort(), [...ids].sort());
  const linear = { ...fixture, extended: { people, edges: ids.map((id, i) => edge(ids[i - 1] ?? 'edna-allis', id)) } };
  assert.deepEqual(withExtendedTree(linear).people.slice(archive.people.length).map(row => row.person.id), ids);
  for (const depth of [1, 3, 6] as const) {
    assert.deepEqual(withExtendedTree(linear, depth).people.slice(archive.people.length).map(row => row.person.id), ids.slice(0, depth));
  }
  assert.equal(readRoute(routeHref(readRoute(''), { scope: 'extended', extendedDepth: 4 })).extendedDepth, 4);
  for (const value of ['all', '0', '-1', '7', 'NaN', '2.5']) assert.equal(readRoute(`#scope=extended&extended-depth=${value}`).extendedDepth, 'all');
  assert.doesNotMatch(routeHref(readRoute('#scope=extended&extended-depth=1'), { extendedDepth: 'all' }), /extended-depth=/);
  assert.equal(readRoute('#scope=extended').extendedDepth, 'all');
  assert.deepEqual(readRoute(routeHref(readRoute(''), { scope: 'extended' })).scope, 'extended');
  assert.deepEqual(readRoute('').scope, 'all');
});

test('reviewed peripheral evidence can connect previously missing family members', () => {
  const expanded = withExtendedTree(archive);
  for (const id of ['barbara-j-ostrowski', 'carmelo-cusimano']) {
    assert.ok(!index.people.has(id));
    assert.equal(expanded.people.filter(row => row.person.id === id).length, 1);
  }
  assert.ok(expanded.edges.some(edge => edge.a === 'edna-allis' && edge.b === 'barbara-j-ostrowski'
    && edge.sources.includes('S160')));
  assert.ok(expanded.edges.some(edge => edge.a === 'carmelo-cusimano' && edge.b === 'barbara-j-ostrowski'
    && edge.sources.includes('S160')));
  assert.equal(expanded.people.find(row => row.person.id === 'carmelo-cusimano')?.lifespan?.death_year ?? null, null);
});

test('extended tree places parents above, children below, and peers on the matching core row', () => {
  const seed = archive.people.find(row => row.person.id === 'edna-allis')!;
  const people = ['test-parent', 'test-child', 'test-sibling', 'test-spouse', 'test-grandchild'].map(id =>
    ({ ...seed, person: { ...seed.person, id } }));
  const edge = (a: string, b: string, kind: WebEdge['kind'] = 'parent-child'): WebEdge => ({
    id: `extended/${kind}/${a}/${b}`, a, b, kind, status: 'documented',
    sources: ['S160'], date: '', label: '', basis: 'fixture',
  });
  const fixture: WebArchive = {
    ...archive, extended: { people, edges: [
      edge('test-parent', seed.person.id), edge(seed.person.id, 'test-child'),
      edge('test-child', 'test-grandchild'), edge('test-child', 'test-sibling', 'sibling'),
      edge(seed.person.id, 'test-spouse', 'spouse'),
    ] },
  };
  const rows = [...new Set(archive.people.map(row => row.position.y))].sort((a, b) => a - b);
  const level = rows.indexOf(seed.position.y);
  const position = new Map(withExtendedTree(fixture).people.map(row => [row.person.id, row.position]));
  assert.equal(position.get('test-parent')?.y, rows[level + 1]);
  assert.equal(position.get('test-child')?.y, rows[level - 1]);
  assert.equal(position.get('test-sibling')?.y, rows[level - 1]);
  assert.equal(position.get('test-spouse')?.y, rows[level]);
  assert.equal(position.get('test-grandchild')?.y, rows[level - 2]);
});

test('Extended ancestry traces a reviewed shared parent, but sourced ancestry does not', () => {
  const root = 'example-child';
  const parent = 'example-parent';
  const grandparent = 'example-grandparent';
  const inferred: WebEdge = {
    id: 'derived/reviewed-sibling-ancestry/example-parent/example-child',
    a: parent, b: root, kind: 'parent-child', status: 'inferred',
    label: 'Possible parent', basis: 'Synthetic test fixture only', date: '', sources: ['S00'],
  };
  const recorded: WebEdge = { ...inferred, id: 'fixture/known-parent', a: grandparent, b: parent, status: 'documented' };
  const people = [root, parent, grandparent].map((id, y) => ({
    ...archive.people[0], person: { ...archive.people[0].person, id, name: id }, position: { x: 0, y },
  }));
  const fixture = { ...archive, people, edges: [inferred, recorded], households: [] };
  const index = indexArchive(fixture);
  const extended = selectView(fixture, index, root, 'ancestors', '', true);
  assert.ok(extended.edges.some(edge => edge.id === inferred.id));
  assert.ok(extended.people.some(row => row.person.id === grandparent));
  assert.ok(!selectView(fixture, index, root, 'ancestors', '', false).edges.some(edge => edge.id === inferred.id));
  assert.ok(!traceAncestry(fixture, root, true).edges.has(inferred.id));
});

test('locality routes, sources and date bounds do not create private or unobserved places', () => {
  const location = '#view=timeline&person=tree-proband&scope=all&locality-by=death&locality=lockport';
  const route = readRoute(location);
  assert.deepEqual(readRoute(routeHref(route)), route);
  assert.equal(readRoute('#locality-by=burial&locality=lockport').localityPlace, '');
  assert.equal(readRoute('#locality-by=death&locality=not%20a%20place').localityPlace, '');
  const observations = archive.localities ?? [];
  assert.ok(observations.length > 0);
  assert.ok(observations.every(row => index.people.get(row.person_id)?.profile.search_allowed && row.sources.length));
  const deaths = localityIndex(observations, 'death');
  const otto = deaths.byPerson.get('otto') ?? [];
  assert.deepEqual(personLocalities(otto).map(([id]) => id), ['lockport']);
  const cards = archive.history.filter(event => event.person_id === 'otto');
  assert.equal(cards.filter(event => matchesLocalityEvent(event, otto, 'lockport')).length, 1);
  assert.ok(cards.every(event => !matchesLocalityEvent(event, otto, 'medina')));
  assert.equal(localityColor('lockport'), localityColor('lockport'));
  assert.notEqual(localityColor('lockport'), localityColor('medina'));
});

test('relationship evidence controls are independent, shareable, and default to both enabled', () => {
  const sourced = archive.edges.find(edge => edge.sources.length && edge.status === 'documented')!;
  const inferred = { ...sourced, status: 'inferred' };
  const reported = { ...sourced, status: 'family-reported' };
  assert.deepEqual(readRoute('').hiddenEvidence, []);
  assert.equal(readRoute('').showAncestorShortcuts, false);
  assert.ok([sourced, inferred, reported].every(edge => matchesRelationshipEvidence(edge, [])));
  assert.deepEqual([sourced, inferred, reported].filter(edge => matchesRelationshipEvidence(edge, ['inferred'])), [sourced]);
  assert.deepEqual([sourced, inferred, reported].filter(edge => matchesRelationshipEvidence(edge, ['sourced'])), [inferred]);
  assert.ok(![sourced, inferred, reported].some(edge => matchesRelationshipEvidence(edge, ['sourced', 'inferred'])));
  const url = routeHref(readRoute(''), { hiddenEvidence: ['inferred'], showAncestorShortcuts: true });
  assert.deepEqual(readRoute(url).hiddenEvidence, ['inferred']);
  assert.equal(readRoute(url).showAncestorShortcuts, true);
});

test('public question projection omits protected people and cites published facts only', () => {
  const base = index.people.get('leonard')!;
  const protectedRow = index.people.get('tree-proband')!;
  const questions = publicQuestions(base, archive);
  assert.ok(questions.some(question => question.status === 'open'));
  assert.ok(questions.some(question => question.status === 'evidence'));
  const oliver = publicQuestions(index.people.get('oliver-graves-allis')!, archive);
  assert.ok(oliver.some(question => question.id === 'birth' && question.status === 'answered'));
  assert.ok(questions.every(question => question.sources.every(id => index.sources.has(id))));
  assert.ok(questions.every(question => question.related.every(id => index.people.get(id)?.profile.search_allowed)));
  assert.ok(questions.filter(question => question.status === 'open').every(question => !question.sources.length));
  assert.deepEqual(publicQuestions(protectedRow, archive), []);
  const noCitations = publicQuestions(base, { ...archive, sources: [] });
  assert.ok(noCitations.length > 0 && noCitations.every(question => question.status === 'open'));
});

test('question graph permalinks preserve tree filters and encode no arbitrary question value', () => {
  const previous = readRoute('#view=tree&scope=nearby&person=leonard&details=0');
  const href = routeHref(previous, { questionGraph: true, question: 'birth' });
  assert.equal(readRoute(href).question, 'birth');
  assert.equal(readRoute(href).questionGraph, true);
  assert.equal(readRoute(href).scope, previous.scope);
  assert.equal(readRoute(href).details, previous.details);
  assert.equal(readRoute(routeHref(previous, { questionGraph: true, question: '<private-looking value>' })).question, '');
  assert.equal(readRoute('#view=library&questions=1&question=birth').questionGraph, false);
});


test('the Extended research layer changes only display and keeps restricted endpoints out', () => {
  const seed = archive.people.find(row => row.person.id === 'edna-allis')!;
  const person = (id: string, search_allowed: boolean): WebPerson => ({
    ...seed, person: { ...seed.person, id, status: 'unresolved' },
    profile: { ...seed.profile, search_allowed },
  });
  const core = person('core', true), lead = person('lead', true), restricted = person('restricted', false);
  const edge = (id: string, b: string, status: WebEdge['status']): WebEdge => ({
    id, a: 'core', b, kind: 'sibling', status, sources: ['S160'], label: '', basis: '', date: '',
  });
  const links = [edge('verified', 'lead', 'documented'), edge('tentative', 'lead', 'unresolved'),
    edge('private-tentative', 'restricted', 'family-reported')];
  const view = { people: [core, lead, restricted], households: [], edges: links };
  const unplaced = new Set(['lead', 'restricted']);
  const off = extendedResearchView(view, unplaced, false);
  const on = extendedResearchView(view, unplaced, true);
  assert.deepEqual(off.view.edges.map(link => link.id), ['verified']);
  assert.deepEqual(on.view.edges.map(link => link.id), ['verified', 'tentative']);
  assert.deepEqual([...off.unplaced], ['lead', 'restricted']);
  assert.deepEqual([...on.unplaced], ['restricted']);
  assert.deepEqual(on.view.people[0], core);
  assert.ok(on.view.people[1].position.x > core.position.x);
  assert.equal(on.view.people[1].person.status, 'unresolved');
  assert.deepEqual(view.people[1], lead);
  assert.equal(view.edges.length, 3);
  assert.equal(matchesRelationshipEvidence(links[1], ['sourced'], true), true);
  assert.equal(matchesRelationshipEvidence(links[1], ['inferred'], true), false);
});

test('Extended tree shows unverified links by default and only encodes explicit opt-out', () => {
  const original = readRoute('#scope=extended&extended-depth=2');
  assert.equal(original.showUnverifiedLinks, true);
  const disabled = routeHref(original, { showUnverifiedLinks: false });
  assert.match(disabled, /unverified=0/);
  assert.equal(readRoute(disabled).showUnverifiedLinks, false);
  assert.equal(readRoute(disabled).extendedDepth, 2);
  const enabled = routeHref(readRoute(disabled), { showUnverifiedLinks: true });
  assert.doesNotMatch(enabled, /unverified=/);
  assert.equal(readRoute(enabled).showUnverifiedLinks, true);
  assert.equal(readRoute('#scope=extended&unverified=1').showUnverifiedLinks, true);
  assert.equal(readRoute('#scope=extended&unverified=anything').showUnverifiedLinks, true);
  const whole = routeHref(readRoute(disabled), { scope: 'all' });
  assert.doesNotMatch(whole, /unverified=/);
  assert.equal(readRoute('#scope=all&unverified=0').showUnverifiedLinks, undefined);
  assert.equal(readRoute('#view=timeline&scope=extended&unverified=0').showUnverifiedLinks, undefined);
  assert.equal(readRoute(routeHref(readRoute(whole), { scope: 'extended' })).showUnverifiedLinks, true);
});
