import { localityColor, multipleLocalitiesColor, personLocalities, unknownLocalityColor } from './locality';
import type { localityIndex, LocalityMode } from './locality';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Data, Layout, PlotlyHTMLElement, PlotMouseEvent } from 'plotly.js';
import Plotly from 'plotly.js-basic-dist-min';
import { Crosshair, Expand, Minus, Network, Plus } from 'lucide-react';
import { lifeLabel, plotText } from './model';
import { isCitedAncestorGap } from './kinship';
import { branchColor, plotColors } from './theme';
import type { indexWork } from './workLayer';
import type { selectView } from './model';
import { labelLines, readableLabels } from './labels';
import { treeGeometry } from './treeGeometry';
import type { PlotPoint } from './treeGeometry';
import { TreeRelationshipCard } from './TreeRelationshipCard';
import { isProvisional, matchesRelationshipDisplay, matchesRelationshipEvidence, nearbyRelationships, relationshipStyle, relationshipStyles } from './treeRelationships';

import type { RelationshipDisplayKind, RelationshipEvidenceKind } from './treeRelationships';

export type TreeNodeSize = 'small' | 'medium' | 'large';
const nodeDimensions = {
  small: { person: 10, selected: 18, household: 4 },
  medium: { person: 14, selected: 24, household: 6 },
  large: { person: 28, selected: 48, household: 12 },
} as const satisfies Record<TreeNodeSize, { person: number; selected: number; household: number }>;

type View = ReturnType<typeof selectView>;
type Highlight = { people: ReadonlySet<string>; edges: ReadonlySet<string> };
type Props = { view: View; unplaced: ReadonlySet<string>; extendedPersonIds: ReadonlySet<string>; selected: string; onSelect: (id: string) => void; onClear: () => void;
  onQuestions: (id: string, trigger: HTMLElement) => void;
  highlight?: Highlight; active: boolean; focus: number; viewKey: string; labels: boolean; nodeSize: TreeNodeSize; hiddenLinks: readonly RelationshipDisplayKind[];
  hiddenEvidence: readonly RelationshipEvidenceKind[]; showAncestorShortcuts: boolean; showUnverifiedLinks: boolean;
  localityMode: LocalityMode; localityPlace: string; localityObservations: ReturnType<typeof localityIndex>['byPerson'];
  workLayer: boolean; work: ReturnType<typeof indexWork> };
type PlotAxis = { _offset: number; d2p: (value: number) => number };
type Chart = PlotlyHTMLElement & { removeAllListeners: (name: string) => void };
type TouchChart = HTMLDivElement & { _fullLayout?: { xaxis: PlotAxis; yaxis: PlotAxis };
  data?: { customdata?: unknown; x?: unknown; y?: unknown }[] };
type Card = { ids: string[]; x: number; y: number; pinned: boolean; browsing?: boolean };
const cardHoverDwell = 150;
const cardDismissGrace = 850;
const config = { responsive: true, scrollZoom: true, displayModeBar: false, displaylogo: false, doubleClick: 'reset' as const };

/** Own Plotly's imperative lifecycle and retain camera state across detail-only selections. */
export function TreeMap({ view, unplaced, extendedPersonIds, selected, onSelect, onClear, onQuestions, highlight, active, focus, viewKey, labels, nodeSize, hiddenLinks, hiddenEvidence, showAncestorShortcuts, showUnverifiedLinks, localityMode, localityPlace, localityObservations, workLayer, work }: Props) {
  const dimensions = nodeDimensions[nodeSize];
  const element = useRef<HTMLDivElement>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const clear = useRef(onClear), select = useRef(onSelect);
  const touchHandledAt = useRef(-Infinity);
  const pendingPointer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => { clear.current = onClear; select.current = onSelect; }, [onClear, onSelect]);
  const [failure, setFailure] = useState('');
  const [questionPopup, setQuestionPopup] = useState<{ id: string; x: number; y: number } | null>(null);
  const people = useMemo(() => view.people.filter(row => !unplaced.has(row.person.id)), [view, unplaced]);
  const unplacedSelection = unplaced.has(selected);
  // Use only plotted evidence to decide whether a shortcut is redundant.
  // Hidden relationships do not remove parent nodes or reflow other curves.
  const eligibleEdges = useMemo(() => view.edges.filter(edge => matchesRelationshipDisplay(edge, hiddenLinks)
    && matchesRelationshipEvidence(edge, hiddenEvidence, showUnverifiedLinks)), [view.edges, hiddenLinks, hiddenEvidence, showUnverifiedLinks]);
  const { paths: allPaths, points } = useMemo(
    () => treeGeometry(people, view.households, eligibleEdges, showAncestorShortcuts),
    [people, view.households, eligibleEdges, showAncestorShortcuts],
  );
  const shownEdges = useMemo(() => eligibleEdges.filter(edge => allPaths.has(edge.id)), [eligibleEdges, allPaths]);
  const hasHighlightedGap = highlight && shownEdges.some(edge => highlight.edges.has(edge.id) && isCitedAncestorGap(edge));
  const paths = useMemo(() => new Map(shownEdges.map(edge => [edge.id, allPaths.get(edge.id)!])), [shownEdges, allPaths]);
  const households = useMemo(() => {
    const connected = new Set(shownEdges.flatMap(edge => [edge.a, edge.b]));
    return hiddenLinks.length || hiddenEvidence.length ? view.households.filter(group => connected.has(group.id)) : view.households;
  }, [view.households, shownEdges, hiddenLinks.length, hiddenEvidence.length]);
  const names = useMemo(() => new Map(people.map(row => [row.person.id, row.person.name])), [people]);
  const entries = useMemo(() => new Map(shownEdges.map(edge =>
    [edge.id, { edge, from: names.get(edge.a) ?? 'Household connector',
      to: names.get(edge.b) ?? 'Household connector' }])), [shownEdges, names]);
  const geometry = useRef({ paths, entries, highlight });
  const [card, setCard] = useState<Card | null>(null);
  const cardState = useRef<Card | null>(null);
  const dismiss = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const browserButton = useRef<HTMLButtonElement>(null);
  const holdCard = useCallback(() => { clearTimeout(dismiss.current); dismiss.current = undefined; }, []);
  const showCard = useCallback((next: Card | null) => {
    holdCard();
    cardState.current = next;
    setCard(next);
  }, [holdCard]);
  const leaveCard = useCallback(() => {
    if (!cardState.current || cardState.current.pinned || dismiss.current) return;
    dismiss.current = setTimeout(() => showCard(null), cardDismissGrace);
  }, [showCard]);
  const closeCard = () => {
    const browsing = cardState.current?.browsing;
    showCard(null);
    if (browsing) browserButton.current?.focus();
  };
  const chooseRelationship = (id: string) => {
    const next = cardState.current;
    if (!next) return;
    showCard({ ...next, pinned: true, ids: [id, ...next.ids.filter(candidate => candidate !== id)] });
  };
  useEffect(() => {
    geometry.current = { paths, entries, highlight };
    const current = cardState.current;
    if (current?.browsing ? !entries.size : current && !current.ids.some(id => entries.has(id))) showCard(null);
  }, [paths, entries, highlight, showCard]);

  const data = useMemo((): Data[] => {
    const traces: Data[] = [];
    // Draw dimmed edges behind highlighted ones and lay direct partner claims over
    // incidental household lines. Dots encode evidence; hue encodes relationship type.
    for (const dimmed of highlight ? [true, false] : [false]) {
      for (const [kind, style] of Object.entries(relationshipStyles)) {
        const variants = [
          { dash: 'solid', multiple: false }, { dash: 'solid', multiple: true },
          { dash: 'dot', multiple: false }, { dash: 'dash', multiple: false },
        ] as const;
        for (const { dash, multiple } of variants) {
          const x: (number | null)[] = [], y: (number | null)[] = [];
          for (const edge of shownEdges) {
            if (relationshipStyle(edge) !== kind || (highlight && dimmed === highlight.edges.has(edge.id))) continue;
            const edgeDash = isCitedAncestorGap(edge) ? 'dash' : isProvisional(edge) ? 'dot' : 'solid';
            const multipleMarriageSources = edgeDash === 'solid'
              && (edge.kind === 'spouse' || edge.kind === 'former-spouse') && new Set(edge.sources).size > 1;
            if (edgeDash !== dash || multipleMarriageSources !== multiple) continue;
            const path = paths.get(edge.id);
            if (!path) continue;
            x.push(...path.map(point => point.x), null);
            y.push(...path.map(point => point.y), null);
          }
          if (!x.length) continue;
          traces.push({ type: 'scatter', mode: 'lines', x, y, line: {
            color: dimmed ? '#cec7d1' : style.color, width: highlight && !dimmed ? 2.4 : multiple && !dimmed ? 2.0 : 1.4,
            dash,
          }, hoverinfo: 'skip', name: dash === 'dash' ? 'Cited link across generations' : style.label });
        }
      }
    }
    traces.push({ type: 'scatter', mode: 'markers', x: households.map(row => row.position.x),
      y: households.map(row => row.position.y), marker: { symbol: 'diamond', size: dimensions.household, color: highlight ? '#b2aab7' : plotColors.household },
      text: households.map(() => 'Household connector, not a person'), hoverinfo: 'text' });
    const byPlace = people.map(({ person }) => personLocalities(localityObservations.get(person.id) ?? []));
    const byWork = people.map(({ person }) => workLayer ? work.get(person.id) : undefined);
    const matches = byPlace.map(places => !localityPlace || places.some(([id]) => id === localityPlace));
    traces.push({ type: 'scatter', mode: 'text+markers', cliponaxis: false,
      x: people.map(row => row.position.x), y: people.map(row => row.position.y),
      customdata: people.map(row => row.person.id),
      // Initial names let Plotly reserve label space before collision filtering.
      text: people.map(row => labels ? labelLines(row.person.name).map(plotText).join('<br>') : ''),
      textposition: 'bottom center', textfont: { size: 14, color: people.map((row, i) => !matches[i] || (highlight && !highlight.people.has(row.person.id)) ? '#716a74' : plotColors.ink), family: 'system-ui, sans-serif' },
      hovertext: people.map((row, i) => `${plotText(row.person.name)}<br>${plotText(lifeLabel(row))}<br>${plotText(row.person.status.replaceAll('-', ' '))}${localityMode ? `<br>${plotText(byPlace[i].map(([, name]) => name).join(' · ') || 'No matched locality')}` : ''}${byWork[i] ? `<br>Life's work: ${plotText(byWork[i].roles.join(' · '))}` : ''}`),
      hoverinfo: 'text',
      marker: {
        size: people.map(row => active && row.person.id === selected ? dimensions.selected : dimensions.person),
        color: people.map(({ person }, i) => {
          if (localityMode) {
            if (!matches[i]) return '#cec7d1';
            if (localityPlace) return localityColor(localityPlace);
            if (byPlace[i].length > 1) return multipleLocalitiesColor;
            return byPlace[i].length ? localityColor(byPlace[i][0][0]) : unknownLocalityColor;
          }
          const dimmed = highlight && !highlight.people.has(person.id);
          if (extendedPersonIds.has(person.id)) return dimmed ? plotColors.extendedPersonDimmed : plotColors.extendedPerson;
          return dimmed ? '#b2aab7' : branchColor(person.branch);
        }),
        symbol: people.map(row => row.person.status === 'unresolved' ? 'circle-open' : 'circle'),
        line: {
          color: byWork.map((row, i) => row && matches[i] && (!highlight || highlight.people.has(people[i].person.id)) ? row.color : plotColors.canvas),
          width: byWork.map((row, i) => row && matches[i] && (!highlight || highlight.people.has(people[i].person.id)) ? 4 : 2),
        },
      },
    });
    return traces;
  }, [people, shownEdges, households, selected, paths, labels, highlight, active, extendedPersonIds, localityMode, localityPlace, localityObservations, workLayer, work, dimensions]);
  const layout = useMemo((): Partial<Layout> => ({
    autosize: true, showlegend: false, dragmode: 'pan', hovermode: 'closest',
    uirevision: viewKey, margin: { l: 34, r: 34, t: 30, b: 60 },
    paper_bgcolor: plotColors.canvas, plot_bgcolor: plotColors.canvas,
    xaxis: { visible: false, zeroline: false }, yaxis: { visible: false, zeroline: false },
    hoverlabel: { bgcolor: plotColors.plum, bordercolor: plotColors.plum, font: { color: plotColors.paper, size: 14 } },
  }), [viewKey]);

  // Serialize chart updates; a stale render must not attach handlers after unmount.
  useEffect(() => {
    let cancelled = false;
    const div = element.current;
    if (!div) return;
    queue.current = queue.current.then(async () => {
      if (cancelled) return;
      const chart = await Plotly.react(div, data, layout, config) as Chart;
      if (cancelled) return;
      const context = document.createElement('canvas').getContext('2d');
      const compact = div.clientWidth < 600;
      const labelSize = compact ? 12 : 14;
      if (context) context.font = `${labelSize}px system-ui`;
      if (compact) await Plotly.restyle(chart, { 'textfont.size': labelSize } as Data, [data.length - 1]);
      if (cancelled) return;
      const updateLabels = () => {
        const x = chart.layout.xaxis?.range, y = chart.layout.yaxis?.range;
        if (!x || !y || !context) return;
        const plotWidth = div.clientWidth - 68, plotHeight = div.clientHeight - 90;
        // The controls occupy only the top-right corner, not a full-height strip.
        const chartBounds = div.getBoundingClientRect();
        const controls = div.parentElement?.querySelector('.camera-controls')?.getBoundingClientRect();
        const reserved = controls ? [{ x: controls.left - chartBounds.left - 4, y: controls.top - chartBounds.top - 4,
          width: controls.width + 8, height: controls.height + 8 }] : [];
        const visible = labels ? readableLabels(people.map(row => ({ id: row.person.id, name: row.person.name,
          x: 34 + (row.position.x - Number(x[0])) / (Number(x[1]) - Number(x[0])) * plotWidth,
          y: 30 + (Number(y[1]) - row.position.y) / (Number(y[1]) - Number(y[0])) * plotHeight,
        })), selected, div.clientWidth, div.clientHeight - 42, text => context.measureText(text).width, reserved) : [];
        const text = new Map(visible.map(label => [label.id, label.lines.map(plotText).join('<br>')]));
        void Plotly.restyle(chart, { text: [people.map(row => text.get(row.person.id) ?? '')] }, [data.length - 1]);
      };
      chart.removeAllListeners('plotly_click');
      chart.removeAllListeners('plotly_relayout');
      chart.on('plotly_click', (event: PlotMouseEvent) => {
        if (performance.now() - touchHandledAt.current < 400) return;
        const id = event.points[0]?.customdata;
        if (typeof id === 'string') {
          clearTimeout(pendingPointer.current);
          showCard(null);
          const input = event.points[0];
          const axes = (div as TouchChart)._fullLayout;
          setQuestionPopup({ id, x: axes ? axes.xaxis._offset + axes.xaxis.d2p(Number(input.x)) : 8,
            y: axes ? axes.yaxis._offset + axes.yaxis.d2p(Number(input.y)) : 40 });
          onSelect(id);
        }
      });
      chart.on('plotly_relayout', updateLabels);
      updateLabels();
    }).catch(() => setFailure('The map could not be drawn. You can still browse people and records from the sidebar.'));
    return () => { cancelled = true; };
  }, [data, layout, onSelect, people, labels, selected, showCard]);

  useEffect(() => {
    const div = element.current;
    if (!div) return;
    const observer = new ResizeObserver(() => {
      if (div.clientWidth && div.clientHeight && div.classList.contains('js-plotly-plot')) void Plotly.Plots.resize(div);
    });
    observer.observe(div);
    return () => { observer.disconnect(); void queue.current.then(() => Plotly.purge(div)); };
  }, []);

  // Plotly captures mouse release on an overlay outside this node while panning.
  // Wait for Plotly's point click, with geometric hit testing as a fallback.
  useEffect(() => {
    const div = element.current;
    if (!div) return;
    let down: { id: number; x: number; y: number; moved: boolean } | null = null;
    const withinPlot = (event: PointerEvent) => {
      const box = div.querySelector('.nsewdrag')?.getBoundingClientRect();
      return !!box && event.clientX >= box.left && event.clientX <= box.right
        && event.clientY >= box.top && event.clientY <= box.bottom;
    };
    let pendingHover: Card | undefined;
    let hoverTimer: ReturnType<typeof setTimeout> | undefined;
    let frame = 0;
    const cancelHover = () => {
      clearTimeout(hoverTimer);
      pendingHover = undefined;
    };
    const start = (event: PointerEvent) => {
      cancelHover();
      cancelAnimationFrame(frame);
      down = event.isPrimary && event.button === 0 && withinPlot(event)
        ? { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false } : null;
    };
    const hit = (event: PointerEvent) => {
      const chart = div as TouchChart;
      const trace = chart.data?.find(series => Array.isArray(series.customdata));
      const axes = chart._fullLayout;
      if (!axes) return {};
      const box = div.getBoundingClientRect();
      const cursor = { x: event.clientX - box.left, y: event.clientY - box.top };
      const project = (p: PlotPoint) => ({
        x: axes.xaxis._offset + axes.xaxis.d2p(p.x), y: axes.yaxis._offset + axes.yaxis.d2p(p.y),
      });
      let selectedId: string | undefined, nearest = event.pointerType === 'touch' ? 15 : 9;
      if (trace && Array.isArray(trace.x) && Array.isArray(trace.y) && Array.isArray(trace.customdata)) {
        for (let i = 0; i < trace.customdata.length; i++) {
          const { x, y } = project({ x: Number(trace.x[i]), y: Number(trace.y[i]) });
          const distance = Math.hypot(x - cursor.x, y - cursor.y), id = trace.customdata[i];
          if (typeof id === 'string' && distance < nearest) { nearest = distance; selectedId = id; }
        }
      }
      if (selectedId) return { selectedId, cursor };
      const { paths, entries, highlight } = geometry.current;
      const projected = new Map([...paths].map(([id, path]) => [id, path.map(project)]));
      const hits = nearbyRelationships(cursor, projected, event.pointerType === 'touch' ? 12 : 5);
      const rank = Object.keys(relationshipStyles);
      const priority = (id: string) => {
        const edge = entries.get(id)?.edge;
        return (highlight?.edges.has(id) ? 8 : 0) + (edge ? rank.indexOf(relationshipStyle(edge)) : 0);
      };
      hits.sort((a, b) => Math.round(a.distance) - Math.round(b.distance) || priority(b.id) - priority(a.id));
      return { cursor, ids: hits.map(candidate => candidate.id) };
    };
    const track = (event: PointerEvent) => {
      if (down?.id === event.pointerId && Math.hypot(event.clientX - down.x, event.clientY - down.y) > 6) down.moved = true;
    };
    const preview = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || down || cardState.current?.pinned) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (down || cardState.current?.pinned) return;
        const { cursor, ids } = withinPlot(event) ? hit(event) : {};
        if (!cursor || !ids?.length) { cancelHover(); leaveCard(); return; }
        if (cardState.current?.ids[0] === ids[0]) { cancelHover(); holdCard(); return; }
        const candidate = { ids, x: cursor.x, y: cursor.y, pinned: false };
        if (pendingHover?.ids[0] === ids[0]) { pendingHover = candidate; return; }
        cancelHover();
        pendingHover = candidate;
        hoverTimer = setTimeout(() => {
          const settled = pendingHover;
          pendingHover = undefined;
          if (settled && !down && !cardState.current?.pinned && settled.ids.some(id => geometry.current.entries.has(id))) showCard(settled);
        }, cardHoverDwell);
      });
    };
    const stopPreview = () => { cancelAnimationFrame(frame); cancelHover(); leaveCard(); };
    const finish = (event: PointerEvent) => {
      if (down?.id !== event.pointerId) return;
      track(event);
      if (!down.moved && withinPlot(event)) {
        const { selectedId, cursor, ids } = hit(event);
        const applyPointer = () => {
          if (!selectedId && cursor && ids?.length) {
            setQuestionPopup(null);
            showCard({ ids, x: cursor.x, y: cursor.y, pinned: true });
          } else {
            showCard(null);
            if (selectedId && cursor) {
              setQuestionPopup({ id: selectedId, x: cursor.x, y: cursor.y });
              select.current(selectedId);
            } else {
              setQuestionPopup(null);
              clear.current();
            }
          }
        };
        if (event.pointerType === 'touch') {
          touchHandledAt.current = performance.now();
          applyPointer();
        } else {
          pendingPointer.current = setTimeout(applyPointer, 0);
        }
      }
      down = null;
    };
    const cancel = () => { down = null; };
    div.addEventListener('pointerdown', start, true);
    div.addEventListener('pointermove', preview);
    div.addEventListener('pointerleave', stopPreview);
    window.addEventListener('pointermove', track, true);
    window.addEventListener('pointerup', finish, true);
    window.addEventListener('pointercancel', cancel, true);
    return () => {
      clearTimeout(pendingPointer.current);
      holdCard();
      cancelHover();
      cancelAnimationFrame(frame);
      div.removeEventListener('pointermove', preview);
      div.removeEventListener('pointerleave', stopPreview);
      div.removeEventListener('pointerdown', start, true);
      window.removeEventListener('pointermove', track, true);
      window.removeEventListener('pointerup', finish, true);
      window.removeEventListener('pointercancel', cancel, true);
    };
  }, [holdCard, leaveCard, showCard]);

  // A search or an explicit focus request recenters without relying on URL reloads.
  useEffect(() => {
    if (!focus) return;
    const point = points.get(selected);
    const div = element.current;
    if (point && div) {
      queue.current = queue.current.then(() => Plotly.relayout(div, {
        'xaxis.range': [point.x - 680, point.x + 680], 'yaxis.range': [point.y - 360, point.y + 360],
      }));
    }
  }, [focus, selected, points]);

  const camera = (action: 'in' | 'out' | 'fit' | 'focus') => {
    const chart = element.current as PlotlyHTMLElement | null;
    if (!chart) return;
    if (action === 'fit') { void Plotly.relayout(chart, { 'xaxis.autorange': true, 'yaxis.autorange': true }); return; }
    const point = points.get(selected);
    if (action === 'focus' && point) {
      void Plotly.relayout(chart, { 'xaxis.range': [point.x - 680, point.x + 680], 'yaxis.range': [point.y - 360, point.y + 360] }); return;
    }
    const multiplier = action === 'in' ? 0.65 : 1 / 0.65;
    const next: Record<string, number[]> = {};
    for (const axis of ['xaxis', 'yaxis'] as const) {
      const range = chart.layout[axis]?.range;
      if (!range || typeof range[0] !== 'number' || typeof range[1] !== 'number') return;
      const center = (range[0] + range[1]) / 2, half = (range[1] - range[0]) * multiplier / 2;
      next[`${axis}.range`] = [center - half, center + half];
    }
    void Plotly.relayout(chart, next);
  };

  const selectedEntry = card?.ids[0] ? entries.get(card.ids[0]) : undefined;
  const cardEntries = card?.browsing
    ? [...(selectedEntry ? [selectedEntry] : []), ...[...entries.values()].filter(entry => entry !== selectedEntry)]
    : (card?.ids.flatMap(id => entries.has(id) ? [entries.get(id)!] : []) ?? []);
  return <div className="map-frame">
    <div ref={element} className="tree-plot" data-testid="tree-map" role="img" tabIndex={0} onKeyDown={event => { if (event.key === 'Escape') {
      if (questionPopup) setQuestionPopup(null);
      if (cardState.current) closeCard(); else onClear();
    } }}
      aria-label={`Family tree showing ${people.length} people. ${highlight ? 'Selected ancestral line highlighted. ' : ''}${hasHighlightedGap ? 'Dashed links skip generations without identifying intermediate parents. ' : ''}Use the people list or Browse relationships to navigate with a keyboard.`} />
    {failure && <p role="alert" className="map-error">{failure}</p>}
    {!people.length && !unplacedSelection && <div className="map-empty">No people in this view. Choose another branch or search the full archive.</div>}
    <div className="camera-controls" aria-label="Map controls">
      <button onClick={() => camera('in')} aria-label="Zoom in" title="Zoom in"><Plus size={19} /></button>
      <button onClick={() => camera('out')} aria-label="Zoom out" title="Zoom out"><Minus size={19} /></button>
      <span />
      <button onClick={() => camera('fit')} aria-label="Fit tree" title="Fit this tree"><Expand size={18} /></button>
      <button onClick={() => camera('focus')} disabled={!points.has(selected)} aria-label="Center selected person" title="Center selected person"><Crosshair size={19} /></button>
      <button ref={browserButton} aria-label="Browse relationships" title="Browse relationships" disabled={!entries.size}
        aria-expanded={Boolean(card?.browsing)} onClick={() => {
          if (card?.browsing) closeCard();
          else showCard({ ids: [], x: 8, y: 40, pinned: true, browsing: true });
        }}><Network size={17} /></button>
    </div>
    {questionPopup?.id === selected && !card && people.some(row => row.person.id === selected && row.profile.search_allowed) &&
      <section className="tree-relationship-card tree-question-popup" aria-label="Person graph actions"
        style={{ left: `max(8px, min(${questionPopup.x + 9}px, 100% - 288px))`,
          top: `max(8px, min(${questionPopup.y + 9}px, 100% - 100px))` }}
        onKeyDown={event => { if (event.key === 'Escape') {
          event.stopPropagation(); setQuestionPopup(null); onClear(); element.current?.focus();
        } }}>
        <strong>{names.get(selected)}</strong>
        <button type="button" className="branch-select"
          onClick={event => onQuestions(selected, event.currentTarget)}>Explore research questions</button>
        <button type="button" className="close-relationship-card" aria-label="Close person actions"
          onClick={() => { setQuestionPopup(null); element.current?.focus(); }}>×</button>
      </section>}
    {card && (cardEntries.length > 0 || card.browsing) && <TreeRelationshipCard entries={cardEntries}
      key={card.browsing ? 'browse' : cardEntries[0]?.edge.id} selectedId={card.ids[0]}
      pinned={card.pinned} browsing={Boolean(card.browsing)}
      left={card.x + 10} top={card.y + 10}
      onChoose={chooseRelationship} onHold={holdCard} onLeave={leaveCard} onClose={closeCard} />}
    <div className="map-tip">{highlight ? `Ancestors in color · ${hasHighlightedGap ? 'Dashed links skip generations · ' : ''}Select blank space to clear` : 'Drag to explore · Scroll or pinch to zoom · Select a person or line'}</div>
    <div className="map-count">{view.people.length} people <span>/ {paths.size} source links</span>{view.people.length !== people.length && <span> / {view.people.length - people.length} unplaced</span>}</div>
  </div>;
}
