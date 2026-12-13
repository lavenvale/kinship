import { useMemo, useState } from 'react';
import { BookOpen, Clock3, ExternalLink, FileText, Network } from 'lucide-react';
import type { WebArchive, WebPerson } from './archive.generated';
import { archiveDirectory, branchNames, lifeLabel, personEdges, sourceDocument } from './model';
import type { Index } from './model';
import { Markdown, SourceText } from './Markdown';
import { TimelineCardRecord } from './TimelineRecord';
import { defaultTimelineRecordPreferences, TimelineRecordOptions } from './TimelineRecordOptions';
import { followupSources } from './followupSources';
import { PlaceTags } from './PlaceTags';
import { CousinPanel } from './CousinPanel';
import { sourceHref } from './sourceReferences';
import { personStory } from './personStory';
import { routeHref } from './routes';
import type { Route } from './routes';

type Props = { row: WebPerson; archive: WebArchive; index: Index; route: Route; hidden: boolean; onClose: () => void;
  onQuestions?: (id: string, trigger: HTMLElement) => void };

/** Keep evidence classifications beside each fact and each navigable source statement. */
export function Details({ row, archive, index, route, hidden, onClose, onQuestions }: Props) {
  const [timelineOptions, setTimelineOptions] = useState(defaultTimelineRecordPreferences);
  const tab = route.tab;
  const narrative = tab === 'overview' ? personStory(row.profile.summary ?? '', row.lifespan?.note ?? '',
    row.profile.sources ?? [], row.lifespan?.sources ?? [], new Set(index.sources.keys())) : undefined;
  const edges = useMemo(() => personEdges(archive, index, row.person.id), [archive, index, row]);
  const citations = [...new Set([
    ...(row.profile.sources ?? []), ...(row.lifespan?.sources ?? []),
    ...row.events.flatMap(event => event.sources ?? []), ...edges.flatMap(edge => edge.sources),
  ])].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  const sourceChips = (ids: string[]) => <span className="source-chips">{ids.map(id =>
    <a key={id} href={sourceHref(id)} aria-label={`View source ${id}`}>{id}</a>)}</span>;
  const nodeName = (id: string) => index.people.get(id)?.person.name ?? 'Household connector';
  const nodeLink = (id: string) => index.people.has(id)
    ? <a className="text-link" href={routeHref(route, { person: id, tab: 'overview', details: true, query: '', branch: '' })}>{nodeName(id)}</a>
    : <span>{index.households.get(id)?.members.map(member => nodeName(member)).join(' + ') ?? id} <small>(household)</small></span>;
  const tabs = [{ id: 'overview', label: 'Overview', icon: BookOpen }, { id: 'family', label: 'Family', icon: Network },
    { id: 'timeline', label: 'Timeline', icon: Clock3 }, { id: 'sources', label: 'Sources', icon: FileText }] as const;
  return <aside id="person-details-tray" className="details" hidden={hidden} aria-label="Person details" onKeyDown={event => { if (event.key === 'Escape') onClose(); }}>
    <div className="person-heading">
      <div className="eyebrow">{branchNames[row.person.branch] ?? 'Family archive'}</div>
      <h2>{row.person.name}</h2>
      <p className="lifespan">{lifeLabel(row)}</p>
      <span className={`evidence-tag ${row.person.status === 'unresolved' ? 'uncertain' : ''}`}>{row.person.status.replaceAll('-', ' ')}</span>
    </div>
    <div className="detail-tabs" role="tablist" aria-label="Person information">
      {tabs.map(({ id, label, icon: Icon }) => <a role="tab" key={id} aria-selected={tab === id} href={routeHref(route, { tab: id })}><Icon size={16} />{label}</a>)}
    </div>
    <div className="detail-body" role="tabpanel" aria-label={tabs.find(item => item.id === tab)?.label}>
      {tab === 'overview' && <>
        {!row.profile.search_allowed && <p className="scope-note">Biographical details are intentionally omitted.</p>}
        {narrative && <><h3>The recorded story</h3><p><SourceText text={narrative.story.text} archive={archive} /></p>
          {sourceChips(narrative.story.citations)}</>}
        <PlaceTags places={row.profile.places ?? []} />
        {narrative?.dates && <><h3>About these dates</h3><p><SourceText text={narrative.dates.text} archive={archive} /></p>
          {sourceChips(narrative.dates.citations)}</>}
        {row.profile.search_allowed && onQuestions && <button type="button" className="branch-select"
          onClick={event => onQuestions(row.person.id, event.currentTarget)}>Explore research questions</button>}
        {!!row.profile.next_steps?.length && <><h3>Still to discover</h3><ul>{row.profile.next_steps.map(step => <li key={step}>
          <SourceText text={step} archive={archive} />{followupSources(row.person.id, step).map(source =>
            <span key={source.href}> <a className="source-chip followup-source" href={source.href} target="_blank" rel="noopener noreferrer">{source.label}</a></span>)}
        </li>)}</ul></>}
        {row.person.folder && <a className="document-link" href={`#${new URLSearchParams({ doc: `${archiveDirectory}/${row.person.folder}/README.md` })}`}><BookOpen size={18} /> Read the family record <ExternalLink size={14} /></a>}
        <CousinPanel archive={archive} index={index} person={row.person.id} route={route} compact />
        <p className="quiet-note">Evidence belongs to each individual statement. A named relative or shared household does not prove a missing connection.</p>
      </>}
      {tab === 'family' && <>
        <h3>{edges.length} recorded connections</h3>
        <p className="quiet-note">Original wording and direction are preserved. Repeated citations remain separate statements.</p>
        {edges.map(edge => <article className="relationship" key={edge.id}>
          <div className="relationship-people">{nodeLink(edge.a)}<span className="connection-word">{edge.label}</span>{nodeLink(edge.b)}</div>
          <span className={`evidence-tag ${['unresolved', 'family-reported'].includes(edge.status) ? 'uncertain' : ''}`}>{edge.status.replaceAll('-', ' ')}</span>
          {edge.basis && <p><SourceText text={edge.basis} archive={archive} /></p>}{edge.date && <p>{edge.date}</p>}{sourceChips(edge.sources)}
          {!edge.sources.length && edge.kind !== 'membership' && <p className="quiet-note">Citation not yet attached to this statement.</p>}
        </article>)}
        {!edges.length && <p>No connected relationship has been established for this identity.</p>}
        <CousinPanel archive={archive} index={index} person={row.person.id} route={route} />
      </>}
      {tab === 'timeline' && <>
        <h3>Life in the records</h3><p className="quiet-note">Source observations retain their original dates and qualifications.</p>
        <TimelineRecordOptions options={timelineOptions} onChange={setTimelineOptions} />
        <ol className="timeline">{row.events.map((event, i) => {
          const grouped = archive.history.find(candidate => candidate.person_id === row.person.id &&
            candidate.record.date === event.date && candidate.record.event === event.event);
          return <li key={i}>
            <time>{event.date}</time>
            <TimelineCardRecord record={grouped?.record ?? event} references={grouped?.references} personId={row.person.id}
              archive={archive} index={index} route={route} options={timelineOptions} />
          </li>;
        })}</ol>
        {!row.events.length && <p>{row.profile.search_allowed ? 'No dated observations have been attached yet.' : 'Life details are outside this profile’s name-and-relationship scope.'}</p>}
      </>}
      {tab === 'sources' && <>
        <h3>{citations.length} linked sources</h3><p className="quiet-note">Original pages, indexes and transcriptions retain their distinct evidence limits.</p>
        {citations.map(id => {
          const source = index.sources.get(id);
          return <article className="citation" id={`citation-${id}`} key={id}><span className="citation-id">{id}</span>
            {source ? <><Markdown text={source.record} from={sourceDocument} archive={archive} /><Markdown text={source.note} from={sourceDocument} archive={archive} /></> : <p>Source description unavailable.</p>}
          </article>;
        })}
        <a className="document-link" href={`#${new URLSearchParams({ doc: sourceDocument })}`}><BookOpen size={18} /> Complete source register</a>
      </>}
    </div>
  </aside>;
}
