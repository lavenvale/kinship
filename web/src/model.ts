import { traceAncestry } from './kinship.ts';
import type { WebArchive, WebEdge, WebPerson } from './archive.generated';

export type Scope = 'nearby' | 'ancestors' | 'all' | 'extended';
export const isWideTree = (scope: Scope): boolean => scope === 'all' || scope === 'extended';
export type Index = ReturnType<typeof indexArchive>;
export const archiveDirectory = 'pkg/kinship-data/src/kinship_data';
export const sourceDocument = `${archiveDirectory}/sources/README.md`;
export const branchNames: Record<string, string> = {
  'maternal-misso-paolini': 'Misso & Paolini',
  'paternal-doyle': 'Doyle & Barry',
  both: 'Shared family',
  'fackler-leads': 'Fackler research',
};
export { branchColors } from './theme.ts';
const parentKinds = new Set(['parent-child', 'biological-parent-child', 'adoptive-parent-child',
  'grandparent-grandchild', 'great-grandparent-great-grandchild', 'lineage']);
const immediateParents = new Set(['parent-child', 'biological-parent-child', 'adoptive-parent-child']);
const immediatePeers = new Set(['sibling', 'half-sibling', 'spouse', 'partner']);
const immediateEvidence = new Set(['documented', 'transcription-supported', 'family-reported']);

function closeFamily(archive: WebArchive, index: Index, selected: string): Set<string> {
  if (!index.people.has(selected)) return new Set();
  const family = new Set([selected]), parents = new Set<string>();
  const edges = archive.edges.filter(edge => immediateEvidence.has(edge.status) && edge.a !== edge.b
    && index.people.has(edge.a) && index.people.has(edge.b));
  for (const { a, b, kind } of edges) {
    if (immediateParents.has(kind)) {
      if (a === selected) family.add(b);
      if (b === selected) { parents.add(a); family.add(a); }
    } else if (immediatePeers.has(kind)) {
      if (a === selected) family.add(b);
      if (b === selected) family.add(a);
    }
  }
  // One shared parent is enough for a sibling; do not traverse sibling or spouse links.
  for (const { a, b, kind } of edges) {
    if (immediateParents.has(kind) && parents.has(a)) family.add(b);
  }
  return family;
}


/** Index independent identities; expanding a household supplies navigation only. */
export function indexArchive(archive: WebArchive) {
  const people = new Map(archive.people.map(row => [row.person.id, row]));
  const households = new Map(archive.households.map(row => [row.id, row]));
  const documents = new Map(archive.documents.map(row => [row.path, row]));
  const sources = new Map(archive.sources.map(row => [row.id, row]));
  const adjacent = new Map(archive.people.map(row => [row.person.id, new Set<string>()]));
  const parents = new Map(archive.people.map(row => [row.person.id, new Set<string>()]));
  const expand = (id: string): string[] => households.get(id)?.members ?? [id];
  for (const edge of archive.edges) {
    for (const a of expand(edge.a)) {
      for (const b of expand(edge.b)) {
        if (a === b) continue;
        adjacent.get(a)?.add(b);
        adjacent.get(b)?.add(a);
        if (parentKinds.has(edge.kind)) parents.get(b)?.add(a);
      }
    }
  }
  return { people, households, documents, sources, adjacent, parents };
}

/** Traverse bounded research links without treating a path as proved kinship. */
export function traverse(adjacency: Map<string, Set<string>>, start: string, depth: number): Set<string> {
  const found = new Set<string>();
  if (!adjacency.has(start)) return found;
  const queue: [string, number][] = [[start, 0]];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const [id, distance] = queue[cursor];
    if (found.has(id)) continue;
    found.add(id);
    if (distance < depth) {
      for (const neighbor of adjacency.get(id) ?? []) queue.push([neighbor, distance + 1]);
    }
  }
  return found;
}

/** An explicit shared-family label belongs to both main branch views, not research leads. */
function isInFamilyBranch(personBranch: string, branch: string): boolean {
  return !branch || personBranch === branch || (personBranch === 'both'
    && (branch === 'paternal-doyle' || branch === 'maternal-misso-paolini'));
}

/** Select a view while retaining the full source archive and parallel edge statements. */
export function selectView(archive: WebArchive, index: Index, selected: string, scope: Scope, branch: string, includeReportedAncestors = true) {
  const lineage = scope === 'ancestors' ? traceAncestry(archive, selected, includeReportedAncestors, includeReportedAncestors) : undefined;
  const ids = lineage?.people ?? (isWideTree(scope) ? new Set(index.people.keys()) : closeFamily(archive, index, selected));
  const people = archive.people.filter(row => ids.has(row.person.id) && isInFamilyBranch(row.person.branch, branch));
  const visible = new Set(people.map(row => row.person.id));
  // A household or other relationship is not evidence of a biological parent link.
  const households = lineage ? [] : archive.households.filter(group => scope === 'nearby'
    ? group.members.length > 0 && group.members.every(id => visible.has(id)) : group.members.some(id => visible.has(id)));
  for (const group of households) visible.add(group.id);
  const edges = archive.edges.filter(edge => visible.has(edge.a) && visible.has(edge.b)
    && (!lineage || lineage.edges.has(edge.id))
    && (scope !== 'nearby' || (immediateEvidence.has(edge.status)
      && (immediateParents.has(edge.kind) || immediatePeers.has(edge.kind) || edge.kind === 'lineage')) || edge.kind === 'membership'));
  if (isWideTree(scope)) return { people, households, edges };

  // Compact an induced neighborhood without changing its generation order or source claims.
  const rows = new Map<number, { id: string; x: number }[]>();
  for (const node of [...people.map(row => ({ id: row.person.id, ...row.position })), ...households.map(row => ({ id: row.id, ...row.position }))]) {
    const row = rows.get(node.y) ?? [];
    row.push(node); rows.set(node.y, row);
  }
  const positions = new Map<string, { x: number; y: number }>();
  [...rows.keys()].sort((a, b) => a - b).forEach((level, rowIndex) => {
    const row = rows.get(level)!.sort((a, b) => a.x - b.x || a.id.localeCompare(b.id));
    row.forEach((node, column) => positions.set(node.id, { x: (column - (row.length - 1) / 2) * 240, y: rowIndex * 160 }));
  });
  // Compaction may change spacing, but a complete couple still owns the connector midpoint.
  for (const group of households) {
    const members = group.members.map(id => positions.get(id)).filter(point => point !== undefined);
    if (members.length !== group.members.length || members.length < 2) continue;
    positions.set(group.id, {
      x: members.reduce((sum, point) => sum + point.x, 0) / members.length,
      y: members.reduce((sum, point) => sum + point.y, 0) / members.length,
    });
  }
  return {
    people: people.map(row => ({ ...row, position: positions.get(row.person.id)! })),
    households: households.map(row => ({ ...row, position: positions.get(row.id)! })), edges,
  };
}

/** Keep direct statements and the selected person's household ancestry in their own layer. */
export function personEdges(archive: WebArchive, index: Index, id: string): WebEdge[] {
  const groups = new Set(archive.households.filter(group => group.members.includes(id)).map(group => group.id));
  return archive.edges.filter(edge => edge.a === id || edge.b === id
    || (groups.has(edge.a) && index.people.has(edge.b))
    || (groups.has(edge.b) && index.people.has(edge.a)));
}

/** Preserve approximate, conflicting and missing endpoints in compact life labels. */
export function lifeLabel(row: WebPerson): string {
  if (!row.profile.search_allowed) return 'Name & relationships';
  if (!row.lifespan) return 'Dates not established';
  const endpoint = (kind: 'birth' | 'death') => {
    const range = row.lifespan?.[`${kind}_year_range`];
    const value = row.lifespan?.[`${kind}_year`];
    if (range) return `${range[0]}-${range[1]}`;
    return value == null ? '?' : `${row.lifespan?.[`estimated_${kind}`] ? 'c. ' : ''}${value}`;
  };
  return `${endpoint('birth')} / ${endpoint('death')}`;
}

/** Match names, permitted aliases and historical places across accent variants. */
export function searchPeople(people: WebPerson[], query: string): WebPerson[] {
  const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
  return people.filter(row => {
    const haystack = normalize([row.person.name, ...(row.profile.aliases ?? []), ...(row.profile.places ?? [])].join(' '));
    return terms.every(term => haystack.includes(term));
  }).sort((a, b) => a.person.name.localeCompare(b.person.name));
}

/** Resolve source-relative links without permitting scripts or escaping the repository. */
export function resolveLink(href: string, from: string, archive: WebArchive): string | undefined {
  if (/^https?:\/\//i.test(href)) return href;
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//')) return undefined;
  const base = new URL(from, 'https://archive.invalid/');
  const resolved = new URL(href, base);
  const path = decodeURIComponent(resolved.pathname.slice(1));
  if (resolved.origin !== base.origin || !archive.files.includes(path)) return undefined;
  if (archive.documents.some(document => document.path === path)) {
    const params = new URLSearchParams({ doc: path });
    if (resolved.hash) params.set('anchor', resolved.hash.slice(1));
    return `#${params}`;
  }
  const parts = path.split('/').map(encodeURIComponent).join('/');
  return `https://raw.githubusercontent.com/${archive.repository}/${archive.revision}/${parts}${resolved.hash}`;
}

/** Escape Plotly's supported HTML text syntax while preserving names literally. */
export function plotText(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
