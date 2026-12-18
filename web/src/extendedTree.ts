import type { WebArchive, WebEdge, WebPerson } from './archive.generated';
import type { selectView } from './model';
import { isProvisional } from './treeRelationships.ts';

export const extendedDepthOptions = [1, 2, 3, 4, 5, 6] as const;
export type ExtendedDepth = typeof extendedDepthOptions[number] | 'all';
export const defaultExtendedDepth = 'all' satisfies ExtendedDepth;

export function readExtendedDepth(value: string | number | null): ExtendedDepth {
  return extendedDepthOptions.find(depth => String(depth) === String(value)) ?? defaultExtendedDepth;
}

/** Overlay only reviewed peripheral people reachable within the chosen depth of a core endpoint. */
export function withExtendedTree(archive: WebArchive, limit: ExtendedDepth = defaultExtendedDepth): WebArchive {
  if (!archive.extended?.people.length) return archive;
  const base = new Map(archive.people.map(row => [row.person.id, row]));
  const peripheral = new Map(archive.extended.people.map(row => [row.person.id, row]));
  const hasParent = new Set<string>(), hasChild = new Set<string>();
  for (const edge of archive.edges) {
    if (edge.kind !== 'parent-child' && edge.kind !== 'biological-parent-child' && edge.kind !== 'adoptive-parent-child') continue;
    if (!base.has(edge.a) || !base.has(edge.b)) continue;
    if (edge.status !== 'documented' && edge.status !== 'transcription-supported') continue;
    hasChild.add(edge.a);
    hasParent.add(edge.b);
  }
  const adjacent = new Map<string, WebEdge[]>();
  for (const edge of [...archive.extended.edges].sort((a, b) => a.id.localeCompare(b.id))) {
    if (!edge.sources.length || !['documented', 'transcription-supported'].includes(edge.status)) continue;
    for (const id of [edge.a, edge.b]) {
      const incident = adjacent.get(id) ?? [];
      incident.push(edge);
      adjacent.set(id, incident);
    }
  }
  const queue: { row: WebPerson; depth: number }[] = archive.people
    .filter(({ person: { id } }) => adjacent.has(id) && (!hasParent.has(id) || !hasChild.has(id)))
    .sort((a, b) => a.person.id.localeCompare(b.person.id))
    .map(row => ({ row, depth: 0 }));
  const added = new Map<string, WebPerson>();
  const drawn = [...archive.people.map(row => row.position), ...archive.households.map(row => row.position)];
  // Plotly's y-axis increases toward older generations. Preserve the core
  // graph's actual row coordinates, including non-uniform rank spacing.
  const rows = [...new Set(drawn.map(point => point.y))].sort((a, b) => a - b);
  const rank = new Map(rows.map((y, ordinal) => [y, ordinal]));
  const rowAt = (ordinal: number): number => {
    if (ordinal < 0) return rows[0] + ordinal * ((rows[1] ?? rows[0] + 129) - rows[0]);
    if (ordinal < rows.length) return rows[ordinal];
    const last = rows.length - 1;
    return rows[last] + (ordinal - last) * (rows[last] - (rows[last - 1] ?? rows[last] - 129));
  };
  const placedRanks = new Map<string, number>();
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const { row, depth } = queue[cursor];
    if (limit !== 'all' && depth >= limit) continue;
    for (const edge of adjacent.get(row.person.id) ?? []) {
      const id = edge.a === row.person.id ? edge.b : edge.a;
      const person = peripheral.get(id);
      if (!person || added.has(id)) continue;
      const direction = edge.kind !== 'parent-child' ? 0 : (edge.a === id ? 1 : -1);
      const from = placedRanks.get(row.person.id) ?? rank.get(row.position.y)!;
      const ordinal = from + direction;
      const y = rowAt(ordinal);
      let x = row.position.x;
      for (let offset = 0; drawn.some(p => Math.abs(p.y - y) < 80 && Math.abs(p.x - x) < 165); offset++) {
        x = row.position.x + (offset % 2 === 0 ? 1 : -1) * Math.ceil((offset + 1) / 2) * 185;
      }
      const position = { x, y };
      const placed = { ...person, position };
      drawn.push(position);
      placedRanks.set(id, ordinal);
      added.set(id, placed);
      queue.push({ row: placed, depth: depth + 1 });
    }
  }
  const usable = (id: string) => base.has(id) || added.has(id);
  const evidence = [...new Set([...adjacent.values()].flat())].filter(edge => usable(edge.a) && usable(edge.b));
  return { ...archive, people: [...archive.people, ...added.values()], edges: [...archive.edges, ...evidence] };
}


type TreeView = ReturnType<typeof selectView>;

/** Display existing public leads without promoting them or changing ancestry or archive data. */
export function extendedResearchView(view: TreeView, unplaced: ReadonlySet<string>, show: boolean) {
  const historical = new Set(view.people.filter(row => row.profile.search_allowed).map(row => row.person.id));
  const edges = view.edges.filter(edge => !isProvisional(edge) || (show && historical.has(edge.a) && historical.has(edge.b)));
  if (!show) return { view: { ...view, edges }, unplaced };

  // No generational evidence: use a separate column, not a guessed family row.
  const placed = view.people.filter(row => !unplaced.has(row.person.id));
  const leads = view.people.filter(row => unplaced.has(row.person.id) && historical.has(row.person.id));
  if (!leads.length) return { view: { ...view, edges }, unplaced };
  const positions = [...placed.map(row => row.position), ...view.households.map(row => row.position)];
  const x = Math.max(0, ...positions.map(point => point.x)) + 600;
  const top = Math.max(0, ...positions.map(point => point.y));
  const points = new Map([...leads].sort((a, b) => a.person.id.localeCompare(b.person.id))
    .map((row, i) => [row.person.id, { x, y: top - i * 140 }]));
  return {
    view: { ...view, edges, people: view.people.map(row => {
      const position = points.get(row.person.id);
      return position ? { ...row, position } : row;
    }) },
    unplaced: new Set([...unplaced].filter(id => !points.has(id))),
  };
}
