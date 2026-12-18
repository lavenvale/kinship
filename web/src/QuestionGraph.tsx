import { useEffect, useRef } from 'react';
import type { Data, PlotlyHTMLElement, PlotMouseEvent } from 'plotly.js';
import Plotly from 'plotly.js-basic-dist-min';
import type { WebArchive, WebPerson } from './archive.generated';
import { questionStatus } from './publicQuestions';
import type { ResearchQuestion } from './publicQuestions';
import { plotText } from './model';
import { sourceHref } from './sourceReferences';

type Point = { x: number; y: number };
function orbit(count: number, radius: number): Point[] {
  return Array.from({ length: count }, (_, index) => {
    const angle = (index / count - .25) * Math.PI * 2;
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
  });
}

type Props = {
  person: WebPerson;
  archive: WebArchive;
  questions: ResearchQuestion[];
  activeId: string;
  onSelect: (id: string) => void;
  onPerson: (id: string) => void;
  onBack: () => void;
};

type Node = Point & { id: string; label: string; text: string; color: string; size: number; action?: () => void };
type Edge = [Point, Point];
function QuestionPlot({ nodes, spokes, links, extent, activeId, person }: {
  nodes: Node[]; spokes: Edge[]; links: Edge[]; extent: number; activeId: string; person: WebPerson;
}) {
  const element = useRef<HTMLDivElement>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => {
    const div = element.current!;
    let disposed = false;
    const lines = (edges: Edge[], color: string, dash: 'dot' | 'solid'): Data => ({
      type: 'scatter', mode: 'lines', hoverinfo: 'skip',
      x: edges.flatMap(([a, b]) => [a.x, b.x, null]), y: edges.flatMap(([a, b]) => [a.y, b.y, null]),
      line: { color, width: 1.5, dash },
    });
    const render = async () => {
      if (disposed) return;
      const current = (div as HTMLElement & Partial<PlotlyHTMLElement>).layout;
      const range = (axis: 'xaxis' | 'yaxis') => current?.[axis]?.range?.slice() ?? [-extent, extent];
      const chart = await Plotly.react(div, [
        lines(spokes, '#ae9bb7', 'solid'), lines(links, '#79638b', 'dot'),
        { type: 'scatter', mode: 'text+markers', x: nodes.map(node => node.x), y: nodes.map(node => node.y),
          customdata: nodes.map(node => node.id), text: nodes.map(node => node.text),
          textposition: 'middle center', textfont: { color: 'white', size: 12 },
          hovertext: nodes.map(node => plotText(node.label)), hoverinfo: 'text',
          marker: { color: nodes.map(node => node.color), size: nodes.map(node => node.size),
            line: { color: nodes.map(node => activeId && node.id === activeId ? '#342143' : '#fff'),
              width: nodes.map(node => activeId && node.id === activeId ? 3 : 1.5) } } },
      ], {
        dragmode: 'pan', hovermode: 'closest', showlegend: false, autosize: true,
        margin: { l: 6, t: 6, r: 6, b: 6 }, paper_bgcolor: '#fbf8fc', plot_bgcolor: '#fbf8fc',
        xaxis: { visible: false, range: range('xaxis') },
        yaxis: { visible: false, range: range('yaxis'), scaleanchor: 'x', scaleratio: 1 },
        uirevision: person.person.id,
      }, { displayModeBar: false, scrollZoom: false }) as PlotlyHTMLElement & {
        removeAllListeners: (name: string) => void;
      };
      if (disposed) return;
      chart.removeAllListeners('plotly_click');
      chart.on('plotly_click', (event: PlotMouseEvent) => {
        const id = event.points[0]?.customdata;
        nodes.find(node => node.id === id)?.action?.();
      });
    };
    queue.current = queue.current.then(render).catch(console.error);
    return () => { disposed = true; };
  }, [nodes, spokes, links, extent, person, activeId]);
  useEffect(() => {
    const div = element.current!;
    let active = true;
    const observer = new ResizeObserver(() => {
      if (active && div.clientWidth && div.clientHeight && div.classList.contains('js-plotly-plot')) void Plotly.Plots.resize(div);
    });
    observer.observe(div);
    return () => {
      active = false; observer.disconnect();
      queue.current = queue.current.then(() => { if (!div.isConnected) Plotly.purge(div); });
    };
  }, []);
  const zoom = (factor: number) => {
    const chart = element.current as PlotlyHTMLElement | null;
    if (!chart?.layout) return;
    const update: Record<string, number[]> = {};
    for (const axis of ['xaxis', 'yaxis'] as const) {
      const range = chart.layout[axis]?.range;
      if (factor === 0) { update[axis + '.range'] = [-extent, extent]; continue; }
      if (!range || typeof range[0] !== 'number' || typeof range[1] !== 'number') return;
      const center = (range[0] + range[1]) / 2;
      const half = (range[1] - range[0]) * factor / 2;
      update[axis + '.range'] = [center - half, center + half];
    }
    void Plotly.relayout(chart, update);
  };
  return <div>
    <div className="question-plot-actions" role="group" aria-label="Research graph zoom controls">
      <button type="button" className="branch-select" onClick={() => zoom(.72)}>Zoom in</button>
      <button type="button" className="branch-select" onClick={() => zoom(1 / .72)}>Zoom out</button>
      <button type="button" className="branch-select" onClick={() => zoom(0)}>Fit questions</button>
    </div>
    <div className="question-diagram" role="img" aria-label={`Question graph for ${person.person.name}; use the Questions list to select a question`}
      ref={element} data-testid="question-plot" />
  </div>;
}

/** Show a public evidence subgraph without modifying the selected family tree or disclosing private jobs. */
export function QuestionGraph({ person, archive, questions, activeId, onSelect, onPerson, onBack }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [person.person.id]);
  const people = new Map(archive.people.filter(row => row.profile.search_allowed).map(row => [row.person.id, row]));
  const related = [...new Set(questions.flatMap(question => question.related))].filter(id => people.has(id));
  const points: Point[] = [];
  let band = 0;
  while (points.length < questions.length) {
    points.push(...orbit(Math.min(8 + band * 7, questions.length - points.length), 90 + band++ * 53));
  }
  const relatedRadius = 96 + band * 53;
  const relatedPoints = new Map<string, Point>();
  let shell = 0;
  while (relatedPoints.size < related.length) {
    const offset = relatedPoints.size;
    const ring = orbit(Math.min(12 + shell * 7, related.length - offset), relatedRadius + shell++ * 48);
    ring.forEach((point, index) => relatedPoints.set(related[offset + index], point));
  }
  const extent = Math.max(150, 90 + (band - 1) * 53 + 35, relatedRadius + (shell - 1) * 48 + 35);
  const chosen = questions.find(question => question.id === activeId);
  const selected = (id: string) => () => onSelect(id);

  return <section className="question-explorer" aria-label="Public research questions" data-testid="question-graph"
    onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); onBack(); } }}>
    <header className="question-explorer-heading">
      <button type="button" className="branch-select" onClick={onBack}>Back to tree</button>
      <h2 ref={heading} tabIndex={-1}>{person.person.name}: Research questions</h2>
      <p>Published evidence and follow-ups only. Blank areas do not mean that no research exists.</p>
    </header>
    {!questions.length ? <p>No research questions or evidence are published for this profile.</p> : <>
      <ul className="question-legend" aria-label="Question statuses">
        {Object.values(questionStatus).map(status => <li key={status.label}>
          <i aria-hidden="true" style={{ backgroundColor: status.color }} />{status.label}</li>)}
        {related.length > 0 && <li><i aria-hidden="true" className="question-related-legend" />Documented people</li>}
      </ul>
      <div className="question-explorer-body">
        <QuestionPlot key={person.person.id} person={person} extent={extent} activeId={activeId}
          spokes={points.map(point => [{ x: 0, y: 0 }, point])}
          links={questions.flatMap((question, index) => question.related.flatMap((id): Edge[] =>
            relatedPoints.has(id) ? [[points[index], relatedPoints.get(id)!]] : []))}
          nodes={[
            { x: 0, y: 0, id: '', label: person.person.name, text: 'Person', color: '#4b2f66', size: 48 },
            ...questions.map((question, index) => ({
              ...points[index], id: question.id, label: `${questionStatus[question.status].label}: ${question.title}`,
              text: String(index + 1), color: questionStatus[question.status].color, size: 34, action: selected(question.id),
            })),
            ...related.map((id, index) => ({
              ...relatedPoints.get(id)!, id: `person:${id}`, label: `Research questions for ${people.get(id)!.person.name}`,
              text: `${String.fromCharCode(65 + index % 26)}${index >= 26 ? 1 + Math.floor(index / 26) : ''}`,
              color: '#79638b', size: 26, action: () => onPerson(id),
            })),
          ]} />
        <div className="question-reader">
          {chosen && <section className="question-evidence" aria-label="Selected question evidence" tabIndex={-1}>
            <strong>{questionStatus[chosen.status].label}</strong>
            <h3>{chosen.title}</h3><p>{chosen.detail}</p>
            {!!chosen.sources.length && <ul aria-label="Supporting sources">{chosen.sources.map(id =>
              <li key={id}><a href={sourceHref(id)} className="source-chip" aria-label={`View source ${id}`}>{id}</a></li>)}</ul>}
            {!!chosen.lookups?.length && <ul aria-label="Public lookup references">{chosen.lookups.map(source =>
              <li key={source.href}><a href={source.href} target="_blank" rel="noopener noreferrer">{source.label}</a></li>)}</ul>}
            {!!chosen.related.length && <ul aria-label="People named by the evidence">{chosen.related.flatMap(id => {
              const item = people.get(id);
              return item ? [<li key={id}><button type="button" onClick={() => onPerson(id)}>{item.person.name}</button></li>] : [];
            })}</ul>}
          </section>}
          <ol className="question-index" aria-label="Questions">
            {questions.map((question, index) => <li key={question.id}>
              <button type="button" aria-pressed={question.id === activeId} onClick={selected(question.id)}>
                <span className="question-index-number" style={{ backgroundColor: questionStatus[question.status].color }}>{index + 1}</span>
                <span>{question.title}<small>{questionStatus[question.status].label}</small></span>
              </button>
            </li>)}
          </ol>
        </div>
      </div>
    </>}
  </section>;
}
