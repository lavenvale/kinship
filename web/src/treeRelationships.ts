import type { WebEdge } from './archive.generated';
import type { PlotPoint } from './treeGeometry';

export const relationshipStyles = {
  context: { label: 'Context / research', color: '#68737c' },
  household: { label: 'Household links', color: '#967044' },
  ancestry: { label: 'Ancestry', color: '#497053' },
  relatives: { label: 'Other family links', color: '#366885' },
  partners: { label: 'Spouses / partners', color: '#8d497b' },
};

export type RelationshipDisplayKind = keyof typeof relationshipStyles;
export const relationshipDisplayKinds = Object.keys(relationshipStyles) as RelationshipDisplayKind[];

export const relationshipEvidenceKinds = ['sourced', 'inferred'] as const;
export type RelationshipEvidenceKind = typeof relationshipEvidenceKinds[number];

export function parseHiddenRelationshipEvidence(value: string | null): RelationshipEvidenceKind[] {
  const requested = new Set(value?.split(','));
  return relationshipEvidenceKinds.filter(kind => requested.has(kind));
}

export function matchesRelationshipEvidence(edge: WebEdge, hidden: readonly RelationshipEvidenceKind[], includeProvisional = false): boolean {
  // Membership is a layout connector, not a supported or inferred claim.
  if (!hidden.length || edge.kind === 'membership') return true;
  if (edge.status === 'inferred' || (includeProvisional && isProvisional(edge))) return !hidden.includes('inferred');
  return !!edge.sources.length && ['documented', 'transcription-supported'].includes(edge.status)
    && !hidden.includes('sourced');
}

/** Canonical URL order with only known display kinds; an omitted parameter hides nothing. */
export function parseHiddenRelationshipKinds(value: string | null): RelationshipDisplayKind[] {
  const requested = new Set(value?.split(','));
  return relationshipDisplayKinds.filter(kind => requested.has(kind));
}

export function matchesRelationshipDisplay(edge: WebEdge, hidden: readonly RelationshipDisplayKind[]): boolean {
  return !hidden.includes(relationshipStyle(edge));
}

export function relationshipStyle(edge: WebEdge): RelationshipDisplayKind {
  if (['spouse', 'partner', 'divorce', 'former-spouse'].includes(edge.kind)) return 'partners';
  if (edge.kind === 'membership') return 'household';
  if (['lineage', 'parent-child', 'biological-parent-child', 'adoptive-parent-child', 'grandparent-grandchild',
    'great-grandparent-great-grandchild'].includes(edge.kind)) return 'ancestry';
  if (['sibling', 'half-sibling', 'sibling-in-law', 'cousin', 'niece-nephew-aunt-uncle'].includes(edge.kind)) return 'relatives';
  return 'context';
}

export function relationshipLabel(edge: WebEdge) {
  switch (edge.kind) {
    case 'spouse': return 'Spouses';
    case 'partner': return 'Partners';
    case 'lineage': return 'Ancestry link';
    case 'membership': return 'Household membership';
    case 'possible-same-person': return 'Possible same person';
    default: {
      const words = edge.kind.replaceAll('-', ' ');
      return words.charAt(0).toUpperCase() + words.slice(1);
    }
  }
}

export const isProvisional = (edge: WebEdge) => ['unresolved', 'family-reported', 'inferred'].includes(edge.status);

function segmentDistance(p: PlotPoint, a: PlotPoint, b: PlotPoint) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

/** Hit-test the actual plotted paths in screen pixels, including curved and overlapping links. */
export function nearbyRelationships(cursor: PlotPoint, paths: ReadonlyMap<string, PlotPoint[]>, tolerance: number) {
  const hits: { id: string; distance: number }[] = [];
  for (const [id, path] of paths) {
    let distance = Infinity;
    for (let i = 1; i < path.length; i++) distance = Math.min(distance, segmentDistance(cursor, path[i - 1], path[i]));
    if (distance <= tolerance) hits.push({ id, distance });
  }
  return hits;
}
