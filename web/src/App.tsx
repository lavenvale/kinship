import type { PlotlyHTMLElement } from 'plotly.js';
import { LocalityControls } from './LocalityControls';
import type { TreeNodeSize } from './TreeMap';
import { indexWork, workColors } from './workLayer';
import { localityColor, localityIndex, matchesLocalityEvent, multipleLocalitiesColor, unknownLocalityColor } from './locality';
import { timelineCategory } from './timelineCategories';
import { extendedResearchView, extendedDepthOptions, readExtendedDepth, withExtendedTree } from './extendedTree';
import { AncestorPicker } from './AncestorPicker';
import { RelationshipLegend } from './TreeRelationshipCard';
import "./lavenvale-footer.css";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, CalendarDays, Check, ChevronDown, Download, FileJson, GitBranch, Library, Search, Share2, SlidersHorizontal, TreePine, Users } from 'lucide-react';
import type { WebArchive } from './archive.generated';
import { archiveDirectory, branchNames, indexArchive, isWideTree, lifeLabel, searchPeople, selectView } from './model';
import { Details } from './Details';
import { Markdown } from './Markdown';
import { Timeline } from './Timeline';
import { TimelineMinimap } from './TimelineMinimap';
import { useDropdownDismiss } from './useDropdownDismiss';
import { historyGroups, selectHistory } from './history';
import { DEFAULT_TREE_HREF, readRoute, routeHref } from './routes';
import { filterLifeDates, lifespanSortLabel, sortDirectory, sortNames } from './directory';
import type { LifeFilter, PeopleSort } from './directory';
import { cousinLabel, cousinOptions, cousinsOf, matchesCousin, traceAncestry } from './kinship';
import { branchColor, plotColors } from './theme';
import { relationshipDisplayKinds, relationshipEvidenceKinds, relationshipStyle, relationshipStyles } from './treeRelationships';
import { unplacedResearchLeads } from './treeGeometry';
import './directory-features.css';
import './workspace-trays.css';
import './plot-actions.css';
import './question-graph.css';
import { WorkspaceTrayHandle } from './WorkspaceTray';
import type { CSSProperties, MouseEvent } from 'react';
import type { Route } from './routes';
import { publicQuestions } from './publicQuestions';

const QuestionGraph = lazy(() => import('./QuestionGraph').then(module => ({ default: module.QuestionGraph })));

const TreeMap = lazy(() => import('./TreeMap').then(module => ({ default: module.TreeMap })));

/** Fetch one allowlisted document on demand; changing documents cancels the old request. */
function DocumentReader({ path, archive, anchor }: { path: string; archive: WebArchive; anchor: string }) {
  const [text, setText] = useState<string>();
  const [error, setError] = useState('');
  const record = archive.documents.find(item => item.path === path);
  useEffect(() => {
    if (!record) return;
    const controller = new AbortController();
    void fetch(new URL(record.url, document.baseURI), { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error('Document unavailable');
      const content = await response.text();
      if (!controller.signal.aborted) setText(content);
    }).catch(error => { if (error.name !== 'AbortError') setError('This record could not be loaded. Try again or open its source below.'); });
    return () => controller.abort();
  }, [record]);
  useEffect(() => {
    if (text && anchor) document.getElementById(anchor)?.scrollIntoView({ block: 'start' });
  }, [text, anchor]);
  if (!record) return <div className="document-empty"><BookOpen size={40} /><h2>Choose a record</h2><p>Browse research, family pages, studies and the original source register.</p></div>;
  const source = `https://github.com/${archive.repository}/blob/${archive.revision}/${path}`;
  return <article className="document-reader">
    <div className="document-meta"><span>ARCHIVE RECORD</span><a href={source} target="_blank" rel="noreferrer">View source</a></div>
    {error ? <p role="alert">{error}</p> : text === undefined ? <p role="status">Opening the record...</p> : <Markdown text={text} from={path} archive={archive} />}
  </article>;
}

/** Compose independent search, graph navigation and source-document reading views. */
export function App({ archive: coreArchive }: { archive: WebArchive }) {
  const [defaultDetails] = useState(() => window.matchMedia('(min-width: 1001px)').matches);
  const [route, setRoute] = useState(() => readRoute(window.location.hash, defaultDetails));
  const [plotReset, setPlotReset] = useState(0);
  const { scope, branch, labels, query, extendedDepth, details: detailsOpen, sort, lifeFilter, cousins, reported, ancestryEvidence, hiddenLinks, hiddenEvidence, showAncestorShortcuts } = route;
  const archive = useMemo(() => scope === "extended" && route.view === "tree" ? withExtendedTree(coreArchive, extendedDepth) : coreArchive,
    [coreArchive, route.view, scope, extendedDepth]);
  const extendedPersonIds = useMemo(() => {
    const coreIds = new Set(coreArchive.people.map(row => row.person.id));
    return new Set(archive === coreArchive ? [] : archive.people.map(row => row.person.id).filter(id => !coreIds.has(id)));
  }, [archive, coreArchive]);
  const [filtersExpanded, setFiltersExpanded] = useState(() => Boolean(lifeFilter || cousins || reported));
  const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 700px)').matches);
  const [nodeSizeChoice, setNodeSizeChoice] = useState<TreeNodeSize>();
  const nodeSize = nodeSizeChoice ?? (compact ? 'small' : 'medium');
  const [directoryVisible, setDirectoryVisible] = useState(!compact);
  const [timelineDetailsOpen, setTimelineDetailsOpen] = useState(() => window.innerWidth > 1000);
  const [trayWidths, setTrayWidths] = useState(() => ({ left: 260, right: compact ? 270 : 320 }));
  const [viewport, setViewport] = useState(window.innerWidth);
  const trayMin = 165, trayMax = Math.max(trayMin, Math.min(460, Math.floor(viewport * (compact ? .82 : .32))));
  const leftWidth = Math.min(trayWidths.left, trayMax), rightWidth = Math.min(trayWidths.right, trayMax);
  const directoryToggle = useRef<HTMLDivElement>(null), detailToggle = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const closeDirectory = () => { setDirectoryVisible(false); directoryToggle.current?.focus(); };
  const [focus, setFocus] = useState(0);
  const [copied, setCopied] = useState(false);
  const index = useMemo(() => indexArchive(archive), [archive]);
  const unplaced = useMemo(() => new Set(unplacedResearchLeads(archive.people, archive.edges).map(row => row.person.id)), [archive]);
  const selected = index.people.get(route.person) ?? index.people.get('tree-proband') ?? archive.people[0];
  const selectedId = selected.person.id;
  const selectedUnplaced = unplaced.has(selectedId);
  const baseView = useMemo(() => selectView(archive, index, selectedId, scope, branch, ancestryEvidence === 'recorded'), [archive, index, selectedId, scope, branch, ancestryEvidence]);
  const showUnverifiedLinks = scope === 'extended' && route.showUnverifiedLinks !== false;
  const { view, unplaced: plotUnplaced } = useMemo(() => scope === 'extended'
    ? extendedResearchView(baseView, unplaced, showUnverifiedLinks)
    : { view: baseView, unplaced }, [baseView, unplaced, scope, showUnverifiedLinks]);
  const relationshipKinds = useMemo(() => {
    const available = new Set(view.edges.map(relationshipStyle));
    return relationshipDisplayKinds.filter(kind => available.has(kind));
  }, [view.edges]);
  const filtersHidden = relationshipKinds.filter(kind => hiddenLinks.includes(kind)).length + hiddenEvidence.length;
  const { dismiss: dismissRelationshipMenu, ...relationshipMenu } = useDropdownDismiss();
  const workspace = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);
  const proband = index.people.get('tree-proband') ?? archive.people[0];
  const ancestryHighlight = useMemo(() => isWideTree(scope) && (route.highlighted || selectedId !== proband.person.id)
    ? traceAncestry(archive, selectedId, reported) : undefined, [archive, scope, route.highlighted, selectedId, proband.person.id, reported]);
  const ancestryRoots = useMemo(() => [...archive.people].sort((a, b) =>
    a.person.name.localeCompare(b.person.name) || a.person.id.localeCompare(b.person.id)), [archive.people]);
  const family = useMemo(() => cousinsOf(archive, proband.person.id, reported), [archive, proband.person.id, reported]);
  const familyOptions = useMemo(() => cousinOptions(family), [family]);
  const hasNumberedCousins = familyOptions.some(([key]) => key !== 'recorded');
  const results = useMemo(() => sortDirectory(searchPeople(archive.people, query)
    .filter(row => filterLifeDates(row, lifeFilter) && matchesCousin(family.get(row.person.id), cousins)), sort),
  [archive.people, query, lifeFilter, family, cousins, sort]);
  const isLibrary = route.view === 'library';
  const isTimeline = route.view === 'timeline';
  const isTree = route.view === 'tree';
  const documents = archive.documents.filter(doc => `${doc.title} ${doc.path}`.toLowerCase().includes(query.toLowerCase()));
  const localityMode = route.localityMode ?? '';
  const work = useMemo(() => indexWork(archive.work ?? []), [archive.work]);
  const localities = useMemo(() => localityIndex(archive.localities ?? [], localityMode), [archive.localities, localityMode]);
  const localityPlace = localities.places.some(([id]) => id === route.localityPlace) ? route.localityPlace ?? '' : '';
  const timelineCandidates = useMemo(() => isTimeline ? selectHistory(archive.history, index.people, query, '') : [],
    [archive.history, index, isTimeline, query]);
  const localityCandidates = useMemo(() => timelineCandidates.filter(event => !localityPlace
    || (timelineCategory(event.id, event.record.event) === localityMode
      && matchesLocalityEvent(event, localities.byPerson.get(event.person_id) ?? [], localityPlace))),
  [timelineCandidates, localities, localityMode, localityPlace]);
  const branchAvailability = new Set(localityCandidates
    .filter(event => !route.hiddenTimelineCategories?.includes(timelineCategory(event.id, event.record.event)))
    .map(event => index.people.get(event.person_id)?.person.branch));
  const branchCandidates = useMemo(() => localityCandidates.filter(event =>
    !branch || index.people.get(event.person_id)?.person.branch === branch), [localityCandidates, index, branch]);
  const availableTimelineCategories = new Set(branchCandidates.map(event => timelineCategory(event.id, event.record.event)));
  const history = useMemo(() => branchCandidates.filter(event => !route.hiddenTimelineCategories
    ?.includes(timelineCategory(event.id, event.record.event))), [branchCandidates, route.hiddenTimelineCategories]);
  const groups = useMemo(() => historyGroups(history), [history]);
  const timelineSelection = route.event ? history.find(event => event.id === route.event
    || event.references?.some(reference => reference.id === route.event)) : undefined;
  const timelineYear = route.year ? groups.find(group => group.key === route.year) : undefined;
  const questionMode = isTree && Boolean(route.questionGraph) && selected.profile.search_allowed;
  const questions = useMemo(() => questionMode ? publicQuestions(selected, archive) : [], [questionMode, selected, archive]);
  const questionReturn = useRef<HTMLElement | null>(null);
  const rightVisible = isTree ? detailsOpen && !questionMode : isTimeline && timelineDetailsOpen;
  const leftLabel = isTimeline ? 'timeline index' : isLibrary ? 'records directory' : 'people directory';
  const rightLabel = isTimeline ? 'timeline details' : 'person details';
  const rightId = isTimeline ? 'timeline-details-tray' : 'person-details-tray';
  const resize = (side: 'left' | 'right', width: number) =>
    setTrayWidths(previous => ({ ...previous, [side]: width }));
  const branches = [...new Set(archive.people.map(row => row.person.branch))];
  const link = (changes: Partial<Route>) => routeHref(route, changes.person && changes.view === 'tree' && isWideTree(scope)
    ? { highlighted: true, ...changes } : changes);

  // URL state owns navigation; typing replaces the current entry instead of flooding browser history.
  const navigate = useCallback((changes: Partial<Route>, replace = false) => {
    const current = readRoute(window.location.hash, defaultDetails);
    const leavePerson = changes.person != null && changes.person !== current.person;
    const next = { ...current, ...(leavePerson ? { questionGraph: false, question: '' } : {}), ...changes };
    const href = routeHref(next);
    if (replace) { window.history.replaceState(null, '', href); setRoute(next); }
    else window.location.hash = href;
  }, [defaultDetails]);

  const revealDirectory = useCallback(() => {
    setDirectoryVisible(true);
    if (compact && isTimeline) setTimelineDetailsOpen(false);
    if (compact && isTree && detailsOpen) navigate({ details: false }, true);
  }, [compact, detailsOpen, isTimeline, isTree, navigate]);
  const openDirectory = useCallback(() => {
    revealDirectory();
    requestAnimationFrame(() => searchInput.current?.focus());
  }, [revealDirectory]);
  const closeRight = () => {
    if (isTimeline) setTimelineDetailsOpen(false);
    else navigate({ details: false });
    detailToggle.current?.focus();
  };
  const revealRight = () => {
    if (compact) setDirectoryVisible(false);
    if (isTimeline) setTimelineDetailsOpen(true);
    else navigate({ details: true });
  };

  useEffect(() => {
    const changed = () => setRoute(readRoute(window.location.hash, defaultDetails));
    const media = window.matchMedia('(max-width: 700px)');
    const updateCompact = () => setCompact(media.matches);
    const updateViewport = () => setViewport(window.innerWidth);
    window.addEventListener('resize', updateViewport);
    media.addEventListener('change', updateCompact);
    if (!window.location.hash) window.history.replaceState(null, '', DEFAULT_TREE_HREF);
    const shortcut = (event: KeyboardEvent) => {
      if (event.key === '/' && !(event.target instanceof HTMLElement
        && (event.target.matches('input, textarea, select') || event.target.isContentEditable))) {
        event.preventDefault(); openDirectory();
      }
    };
    window.addEventListener('hashchange', changed);
    window.addEventListener('popstate', changed);
    window.addEventListener('keydown', shortcut);
    return () => { window.removeEventListener('hashchange', changed); window.removeEventListener('popstate', changed); window.removeEventListener('keydown', shortcut); media.removeEventListener('change', updateCompact); window.removeEventListener('resize', updateViewport); };
  }, [defaultDetails, openDirectory]);

  const selectPerson = useCallback((id: string) => {
    navigate({ view: 'tree', person: id, tab: 'overview', details: true, branch: '', query: '', highlighted: isWideTree(scope) });
    if (compact) setDirectoryVisible(false);
  }, [compact, navigate, scope]);
  const treeQuestionSession = useRef<{ person: string; range?: { x: [number, number]; y: [number, number] } } | null>(null);
  const showQuestions = useCallback((id: string, trigger?: HTMLElement) => {
    if (!index.people.get(id)?.profile.search_allowed) return;
    if (!route.questionGraph) {
      const plot = workspace.current?.querySelector<PlotlyHTMLElement>('[data-testid=tree-map]');
      const x = plot?.layout?.xaxis?.range, y = plot?.layout?.yaxis?.range;
      treeQuestionSession.current = { person: selectedId,
        range: x && y && typeof x[0] === 'number' && typeof x[1] === 'number' && typeof y[0] === 'number' && typeof y[1] === 'number'
          ? { x: [x[0], x[1]], y: [y[0], y[1]] } : undefined };
    }
    questionReturn.current = trigger ?? questionReturn.current;
    navigate({ view: 'tree', person: id, questionGraph: true, question: '' });
  }, [index.people, navigate, route.questionGraph, selectedId]);
  const returnToTree = () => {
    const session = treeQuestionSession.current;
    treeQuestionSession.current = null;
    navigate({ questionGraph: false, question: '', ...(session && { person: session.person }) });
    window.requestAnimationFrame(() => {
      const plot = workspace.current?.querySelector<PlotlyHTMLElement>('[data-testid=tree-map]');
      if (plot?.layout && session?.range)
        void import('plotly.js-basic-dist-min').then(({ default: plotly }) =>
          plotly.relayout(plot, { 'xaxis.range': session.range!.x, 'yaxis.range': session.range!.y }));
      const target = questionReturn.current;
      if (target?.isConnected) target.focus();
      else workspace.current?.querySelector<HTMLElement>('[data-testid=tree-map]')?.focus();
    });
  };
  const clearMapSelection = useCallback(() => {
    if (!detailsOpen && !ancestryHighlight) return;
    setFocus(0);
    navigate({ ...(isWideTree(scope) ? { person: proband.person.id } : {}), highlighted: false, details: false, tab: 'overview' });
  }, [detailsOpen, ancestryHighlight, navigate, proband.person.id, scope]);
  const goHome = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    if (window.location.hash !== DEFAULT_TREE_HREF) window.location.hash = DEFAULT_TREE_HREF;
    setRoute(readRoute(DEFAULT_TREE_HREF, defaultDetails));
    setFocus(0);
    setCopied(false);
    setDirectoryVisible(!compact);
    setTimelineDetailsOpen(window.innerWidth > 1000);
    setTrayWidths({ left: 260, right: compact ? 270 : 320 });
    setFiltersExpanded(false);
    dismissRelationshipMenu();
    setPlotReset(value => value + 1);
    requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      workspace.current?.querySelectorAll('aside').forEach(tray => tray.scrollTo(0, 0));
    });
  };
  const downloadPng = async () => {
    if (!workspace.current || exporting) return;
    const viewToCapture = workspace.current;
    setExporting(true);
    setExportFailed(false);
    try {
      const { downloadViewportPng } = await import('./downloadViewportPng');
      await downloadViewportPng(viewToCapture, 'kinship-tree.png');
    } catch {
      setExportFailed(true);
    } finally {
      setExporting(false);
    }
  };

  const share = async () => {
    const url = new URL(window.location.href);
    url.hash = routeHref(route);
    try { await navigator.clipboard.writeText(url.href); setCopied(true); window.setTimeout(() => setCopied(false), 1800); }
    catch { window.location.hash = url.hash; }
  };

  return <div className={isTree ? 'app-shell tree-shell' : 'app-shell'}>
    <a className="skip-link" href="#main-content" onClick={event => { event.preventDefault(); document.getElementById('main-content')?.focus(); }}>Skip to main content</a>
    <header className="app-header"><div className="app-header__inner">
      <a className="brand" href={DEFAULT_TREE_HREF} onClick={goHome} aria-label="Kinship home"><span className="brand-mark"><TreePine size={24} strokeWidth={1.5} aria-hidden="true" /></span><span>Kinship<small>THE FAMILY ARCHIVE</small></span></a>
      <nav aria-label="Main navigation"><a className={isTree ? 'active' : ''} aria-current={isTree ? 'page' : undefined} href={link({ view: 'tree', query: '' })}><GitBranch size={17} />Family tree</a>
        <a className={isLibrary ? 'active' : ''} aria-current={isLibrary ? 'page' : undefined} href={link({ view: 'library', doc: `${archiveDirectory}/research/README.md`, anchor: '', query: '' })}><Library size={17} />Records library</a>
        <a className={isTimeline ? 'active' : ''} aria-current={isTimeline ? 'page' : undefined} href={link({ view: 'timeline', query: '', branch: '', event: '', year: '' })}><CalendarDays size={17} />Timeline</a></nav>
      <div className="archive-label"><span className="archive-status" />A growing, sourced history</div>
    </div></header>
    <div ref={workspace} className="workspace shared-trays"
      style={{ '--tray-left': directoryVisible ? `${leftWidth}px` : '0px',
        '--tray-right': rightVisible ? `${rightWidth}px` : '0px' } as CSSProperties}>
      <WorkspaceTrayHandle side="left" controls="directory-tray" label={leftLabel}
        width={leftWidth} min={trayMin} max={trayMax} open={directoryVisible} handleRef={directoryToggle}
        onOpen={revealDirectory} onToggle={directoryVisible ? closeDirectory : openDirectory} onWidth={width => resize('left', width)} />
      <aside id="directory-tray" className="directory" hidden={!directoryVisible}
        onKeyDown={event => { if (event.key === 'Escape') closeDirectory(); }} aria-label={isLibrary ? 'Document directory' : isTimeline ? 'Timeline directory' : 'People directory'}>
        <div className="directory-heading"><span className="eyebrow">{isLibrary ? 'THE COLLECTION' : isTimeline ? 'THROUGH THE YEARS' : 'FIND YOUR FAMILY'}</span>
          <h2>{isLibrary ? 'Records & research' : isTimeline ? 'One family history' : 'People'}</h2><p>{isLibrary ? `${archive.documents.length} linked documents` : isTimeline ? `${archive.history.length} source observations` : `${archive.people.length} lives, one shared story`}</p></div>
        <label className="search-box"><Search size={18} /><input ref={searchInput} type="search" value={query}
          onChange={event => navigate({ query: event.target.value, event: '', year: '' }, true)}
          placeholder={isLibrary ? 'Find a record...' : isTimeline ? 'Name, date or source...' : 'Name, place or family...'} aria-label={isLibrary ? 'Search documents' : isTimeline ? 'Search timeline' : 'Search all people'} /><kbd>/</kbd></label>
        {isTree && <div className="people-controls">
          <label>Order people<select aria-label="Order people" value={sort}
            onChange={event => navigate({ sort: event.target.value as PeopleSort }, true)}>
            {Object.entries(sortNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <details open={filtersExpanded} onToggle={event => setFiltersExpanded(event.currentTarget.open)}>
            <summary>Filter people{(lifeFilter || cousins) ? ` (${Number(!!lifeFilter) + Number(!!cousins)} active)` : ''}</summary>
            <label>Life dates<select value={lifeFilter} onChange={event => navigate({ lifeFilter: event.target.value as LifeFilter }, true)}>
              <option value="">All records</option><option value="birth">Birth year recorded</option>
              <option value="complete">Both lifespan endpoints recorded</option><option value="unknown">Birth not established</option>
            </select></label>
            <label>Cousins of {proband.person.name}<select value={cousins} onChange={event => navigate({ cousins: event.target.value }, true)}>
              <option value="">All relationships</option><option value="any">Any cousin</option>
              {familyOptions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
              {cousins && cousins !== 'any' && !familyOptions.some(([key]) => key === cousins)
                && <option value={cousins}>No matches for this cousin filter</option>}
            </select></label>
            <label className="include-reported"><input type="checkbox" checked={reported}
              onChange={event => navigate({ reported: event.target.checked, cousins: '' }, true)} /> Include family-reported parent links</label>
            {!hasNumberedCousins && <p className="directory-hint">{reported
              ? 'The archive still does not contain a complete parent path for calculating these cousin degrees.'
              : 'No sourced parent paths establish exact cousin degrees here. You can include family-reported links above; results remain provisional.'}</p>}
          </details>
        </div>}
        <div className="directory-count" aria-live="polite">{isLibrary ? documents.length : isTimeline ? history.length : results.length} {isLibrary ? 'records' : isTimeline ? 'observations' : 'people'}<span>{query ? 'MATCHING SEARCH' : isTimeline ? 'NEWEST FIRST' : isTree ? sortNames[sort] : 'A-Z'}</span></div>
        <div className="directory-list">
          {isLibrary ? documents.map(doc => <a key={doc.path} className={`document-row ${route.doc === doc.path ? 'selected' : ''}`} href={link({ doc: doc.path, anchor: '' })} onClick={() => { if (compact) closeDirectory(); }}><FileJson size={17} /><span>{doc.title}<small>{doc.path.startsWith('studies/') ? 'Study' : doc.path.includes('/sources/') ? 'Source document' : doc.path.includes('/trees/') ? 'Family record' : 'Research & guides'}</small></span></a>)
            : isTimeline ? groups.map(group => <a key={group.key} className={`document-row ${route.year === group.key ? 'selected' : ''}`} href={link({ year: group.key, event: '' })} onClick={() => { if (compact) closeDirectory(); }}><CalendarDays size={17} /><span>{group.key === 'undated' ? 'Undated records' : group.key}<small>{group.events.length} observations</small></span></a>)
            : results.map(row => <a key={row.person.id} className={`person-row ${selectedId === row.person.id ? 'selected' : ''}`} href={link({ view: 'tree', person: row.person.id, tab: 'overview', details: true, query: '', branch: '' })} onClick={() => { if (compact) setDirectoryVisible(false); setFocus(value => value + 1); }} aria-label={`View ${row.person.name}`}>
              <span className="person-monogram" style={{ borderColor: branchColor(row.person.branch) }}>{row.person.name.split(' ').filter(Boolean).slice(0, 2).map(part => part[0]).join('')}</span>
              <span>{row.person.name}<small>{lifeLabel(row)}</small>
              {(sort === 'longest' || sort === 'shortest') && <small>{lifespanSortLabel(row)}</small>}
              {cousins && family.has(row.person.id) && <small>{cousinLabel(family.get(row.person.id)!)}</small>}</span>{selectedId === row.person.id && <span className="selected-bar" />}</a>)}
          {!(isLibrary ? documents.length : isTimeline ? history.length : results.length) && <p className="empty-search">No matches. Try another name or search term.</p>}
        </div>
      </aside>
      <main id="main-content" tabIndex={-1} className={isLibrary ? 'library-main' : isTimeline ? 'history-main' : 'explorer-main'}>
        <div className="view-heading"><div><span className="eyebrow">{isLibrary ? 'FOLLOW THE EVIDENCE' : isTimeline ? 'CONNECTED THROUGH TIME' : 'CONNECTED ACROSS GENERATIONS'}</span><h1>{isLibrary ? 'The records library' : isTimeline ? 'The family timeline' : 'The family tree'}</h1></div>
          <div className="plot-actions view-actions" role="group" aria-label={isTree ? 'Plot actions' : 'Page actions'} data-viewport-export-ignore>
            {isTree && <button type="button" className="branch-select plot-action plot-export" aria-label="Download PNG" title="Download PNG"
              disabled={exporting} onClick={() => void downloadPng()}>
              <Download size={15} aria-hidden="true" />
            </button>}
            <button type="button" className="branch-select plot-action" aria-label="Share" title={copied ? 'Link copied' : 'Share'}
              onClick={() => void share()}>{copied ? <Check size={15} aria-hidden="true" /> : <Share2 size={15} aria-hidden="true" />}</button>
          </div>
          <span className="share-status-sr" role="status" aria-atomic="true">{copied ? 'Link copied' : ''}</span></div>
        {isLibrary ? <DocumentReader key={route.doc} path={route.doc} archive={archive} anchor={route.anchor} />
          : isTimeline ? <Timeline key={plotReset} archive={archive} index={index} groups={groups} route={route}
            availableCategories={availableTimelineCategories} filters={<>
              <label className="branch-select"><SlidersHorizontal size={15} aria-hidden="true" />
                <select aria-label="Timeline family branch" value={branch}
                  disabled={!branch && branchAvailability.size === 0}
                  onChange={event => navigate({ branch: event.target.value, event: '', year: '' })}>
                  <option value="">All branches</option>
                  {branches.map(id => <option key={id} value={id} disabled={!branchAvailability.has(id)}>{branchNames[id] ?? id}</option>)}
                </select><ChevronDown size={14} aria-hidden="true" />
              </label>
              <LocalityControls timeline mode={localityMode} place={localityPlace} places={localities.places}
                onChange={(localityMode, localityPlace) => navigate({ localityMode, localityPlace, year: '', event: '' })} />
              {localityPlace && <span className="quiet-note">Only dated, cited observations in this location.</span>}
            </>} /> : <>
          {questionMode && <Suspense fallback={<p role="status">Opening research questions...</p>}><QuestionGraph person={selected} archive={archive} questions={questions} activeId={route.question ?? ''}
            onSelect={question => navigate({ question })} onPerson={showQuestions} onBack={returnToTree} /></Suspense>}
          <div className="question-tree-shell" hidden={questionMode}>
          <div className="map-toolbar">
            <div className="scope-control" role="group" aria-label="Tree view">{([['nearby', 'Close family'], ['ancestors', 'Ancestors'], ['all', 'Whole tree'], ['extended', 'Extended tree']] as const).map(([id, label]) =>
              <a key={id} aria-current={scope === id ? 'true' : undefined} href={link({ scope: id, depth: 1 })} onClick={() => setFocus(0)}>{label}</a>)}</div>
            {scope === 'extended' && <label className="branch-select">
              Extension depth
              <select aria-label="Extension depth" value={extendedDepth} onChange={event => {
                setFocus(0);
                navigate({ extendedDepth: readExtendedDepth(event.target.value) });
              }}>
                <option value="all">Show all</option>
                {extendedDepthOptions.map(depth => <option key={depth} value={depth}>{depth}</option>)}
              </select><ChevronDown size={14} aria-hidden="true" />
            </label>}
            {scope === 'extended' && <label className="branch-select map-toggle" title="Show existing public leads without treating them as confirmed family">
              <input type="checkbox" checked={showUnverifiedLinks} onChange={event => {
                setFocus(0);
                navigate({ showUnverifiedLinks: event.target.checked });
              }} />
              Show unverified links
            </label>}
            {!isWideTree(scope) && <AncestorPicker label={scope === 'ancestors' ? 'Ancestor root' : 'Close family root'} people={ancestryRoots} selected={selectedId}
              onSelect={person => { setFocus(0); navigate({ person, branch: '', query: '', tab: 'overview' }); }} />}
            {scope === 'ancestors' && <label className="branch-select"><SlidersHorizontal size={15} aria-hidden="true" />
              <select aria-label="Ancestor evidence" value={ancestryEvidence}
                onChange={event => { setFocus(0); navigate({ ancestryEvidence: event.target.value === 'sourced' ? 'sourced' : 'recorded' }); }}>
                <option value="recorded">Sources, family reports &amp; inferred links</option><option value="sourced">Sourced links only</option>
              </select><ChevronDown size={14} aria-hidden="true" /></label>}
            <label className="branch-select"><SlidersHorizontal size={15} /><select aria-label="Family branch" value={branch} onChange={event => navigate({ branch: event.target.value })}><option value="">All branches</option>{branches.map(id => <option key={id} value={id}>{branchNames[id] ?? id}</option>)}</select><ChevronDown size={14} /></label>
            <label className="branch-select">Node size
              <select value={nodeSize} onChange={event => {
                const value = event.currentTarget.value;
                setNodeSizeChoice(value === 'small' || value === 'large' ? value : 'medium');
              }}><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></select>
              <ChevronDown size={14} aria-hidden="true" />
            </label>
            <label className="branch-select map-toggle"><input type="checkbox" checked={labels} onChange={event => navigate({ labels: event.target.checked })} /> Names</label>
            <label className="branch-select map-toggle"><input type="checkbox" checked={route.workLayer ?? false}
              onChange={event => navigate({ workLayer: event.currentTarget.checked })} /> Life's work</label>
            <LocalityControls mode={localityMode} place={localityPlace} places={localities.places}
              onChange={(localityMode, localityPlace) => navigate({ localityMode, localityPlace })} />
            {relationshipKinds.length > 0 && <details {...relationshipMenu} className="relationship-display">
              <summary className="branch-select"><SlidersHorizontal size={15} aria-hidden="true" />
                Relationship filters{filtersHidden ? ` (${filtersHidden} hidden)` : ''}<ChevronDown size={14} aria-hidden="true" />
              </summary>
              <fieldset className="relationship-display-options">
                <legend>Show relationship types</legend>
                {relationshipKinds.map(kind => <label key={kind}>
                  <input type="checkbox" checked={!hiddenLinks.includes(kind)} onChange={event => {
                    const next = new Set(hiddenLinks);
                    if (event.target.checked) next.delete(kind); else next.add(kind);
                    navigate({ hiddenLinks: relationshipDisplayKinds.filter(option => next.has(option)) });
                  }} />
                  <span>{relationshipStyles[kind].label}</span>
                </label>)}
                <p><strong>Show by evidence</strong></p>
                {relationshipEvidenceKinds.map(kind => <label key={kind}>
                  <input type="checkbox" checked={!hiddenEvidence.includes(kind)} onChange={event => {
                    const next = new Set(hiddenEvidence);
                    if (event.target.checked) next.delete(kind); else next.add(kind);
                    navigate({ hiddenEvidence: relationshipEvidenceKinds.filter(option => next.has(option)) });
                  }} />
                  <span>{kind === 'sourced' ? 'Sourced connections' : scope === 'extended' ? 'Unverified connections' : 'Inferred connections'}</span>
                </label>)}
                <label><input type="checkbox" checked={showAncestorShortcuts}
                  onChange={event => navigate({ showAncestorShortcuts: event.target.checked })} />
                  <span>Show redundant grandparent links</span>
                </label>
                <button type="button" disabled={!hiddenLinks.length && !hiddenEvidence.length}
                  onClick={() => navigate({ hiddenLinks: [], hiddenEvidence: [] })}>Show all relationships</button>
              </fieldset>
            </details>}
            {exporting && <span role="status" className="share-status-sr" data-viewport-export-ignore>Preparing PNG…</span>}
            {exportFailed && <span role="alert" className="plot-export-error" data-viewport-export-ignore>
              Couldn’t prepare the PNG. Try again.
            </span>}
          </div>
          <div className="selection-strip"><span><Users size={15} /><strong>{selected.person.name}</strong>{selectedUnplaced ? ' · Unplaced research lead. No family relationship has been established.' : scope === 'nearby' ? ' and immediate family' : scope === 'ancestors' ? ' and direct ancestors' : scope === 'extended' ? ' in the extended archive' : ' in the complete archive'}</span></div>
          <Suspense fallback={<div className="map-frame map-loading" role="status">Opening the family map...</div>}><TreeMap key={plotReset} view={view} unplaced={plotUnplaced} extendedPersonIds={extendedPersonIds} selected={selectedId} onSelect={selectPerson} onClear={clearMapSelection} onQuestions={showQuestions} highlight={selectedUnplaced ? undefined : ancestryHighlight} active={detailsOpen || Boolean(ancestryHighlight)} focus={focus} labels={labels} nodeSize={nodeSize} hiddenLinks={hiddenLinks} hiddenEvidence={hiddenEvidence} showAncestorShortcuts={showAncestorShortcuts} showUnverifiedLinks={showUnverifiedLinks} localityMode={localityMode} localityPlace={localityPlace} localityObservations={localities.byPerson} workLayer={route.workLayer ?? false} work={work} viewKey={`${scope}:${branch}:${isWideTree(scope) ? '' : selectedId}:${scope === 'ancestors' ? ancestryEvidence : scope === 'extended' ? `${extendedDepth}:${showUnverifiedLinks}` : ''}`} /></Suspense>
          {scope === 'ancestors' && !branch && view.people.length === 1 && <p className="directory-hint">
            No direct parent path is available for this person{ancestryEvidence === 'recorded' ? '.' : ' from cited records. Choose the broader evidence filter to also show provisional links.'}
          </p>}
          <div className="map-legend">{localityMode ? <>
            <span><i style={{ background: unknownLocalityColor }} />No matched locality</span>
            <span><i style={{ background: multipleLocalitiesColor }} />Multiple or differing recorded places</span>
            {localityPlace && <span><i style={{ background: localityColor(localityPlace) }} />{localities.places.find(([id]) => id === localityPlace)?.[1]} · other nodes dimmed, connections retained</span>}
          </> : <><span><i style={{ background: branchColor('maternal-misso-paolini') }} />Misso & Paolini</span><span><i style={{ background: branchColor('paternal-doyle') }} />Doyle & Barry</span>{scope === 'extended' && <span><i style={{ background: plotColors.extendedPerson }} />Extended family</span>}</>}<RelationshipLegend />{(scope !== 'extended' || showUnverifiedLinks) && <span><i className="uncertain-line" />{scope === 'extended' ? 'Unverified / family reported' : 'Provisional / family reported'}</span>}{showUnverifiedLinks && <span>Open circles: unresolved identities; the side column has no assigned generation.</span>}</div>
          {route.workLayer && <div className="map-legend" role="group" aria-label="Life's work outline colors">
            <strong>Life's work (node outlines)</strong>
            {Object.entries(workColors).map(([label, color]) => <span key={label}>
              <i aria-hidden="true" style={{ background: 'transparent', border: `2px solid ${color}` }} />{label}</span>)}
            <span>No colored outline: no public documented work shown</span>
          </div>}
          <div className="map-footnote">Names appear where space permits; zoom in or hover to read more. Layout is for navigation; source details explain each relationship.</div>
          </div>
        </>}
      </main>
      {!isLibrary && !questionMode && <WorkspaceTrayHandle side="right" controls={rightId} label={rightLabel}
        width={rightWidth} min={trayMin} max={trayMax} open={rightVisible} handleRef={detailToggle}
        onOpen={revealRight} onToggle={rightVisible ? closeRight : revealRight} onWidth={width => resize('right', width)} />}
      {isTimeline && <aside id="timeline-details-tray" className="timeline-details" hidden={!timelineDetailsOpen}
        aria-label="Timeline details" onKeyDown={event => { if (event.key === 'Escape') closeRight(); }}>
        <div className="timeline-details-content">
          {timelineSelection ? <p className="timeline-selection-detail"><strong>{index.people.get(timelineSelection.person_id)?.person.name}</strong><br />{timelineSelection.record.date}</p>
            : timelineYear ? <p className="timeline-selection-detail"><strong>{timelineYear.key === 'undated' ? 'Undated records' : timelineYear.key}</strong><br />{timelineYear.events.length} observations</p> : null}
          <TimelineMinimap workspace={workspace} />
        </div>
      </aside>}
      {isTree && <Details hidden={!rightVisible} key={selectedId} row={selected} archive={archive} index={index} route={route} onClose={closeRight} onQuestions={showQuestions} />}
    </div>
    <footer className="lavenvale-footer"><div className="lavenvale-footer__inner">
      <div><a className="lavenvale-footer__brand" href="https://lavenvale.com/" aria-label="Lavenvale home"><img src={import.meta.env.BASE_URL+"lavenvale-organization-mark.png"} alt="" width="44" height="44" loading="lazy" decoding="async" />Lavenvale</a><p className="lavenvale-footer__tagline">Independent research and analysis</p></div>
      <div className="lavenvale-footer__properties" role="navigation" aria-label="Lavenvale sites"><strong>Explore Lavenvale</strong><div role="list"><span role="listitem"><a href="https://government.lavenvale.com/">Government</a></span><span role="listitem"><a href="https://enterprise.lavenvale.com/">Enterprise</a></span><span role="listitem"><a href="https://kinship.lavenvale.com/" aria-current="page">Kinship</a></span></div></div>
      <div className="lavenvale-footer__meta"><span>Kinship · Names, connections, evidence</span><a href="data/archive.json" download>Download tree data</a><a href="openapi.json">OpenAPI</a><a href="THIRD_PARTY_NOTICES.txt" target="_blank" rel="noreferrer">Licenses</a><a href={`https://github.com/${archive.repository}/tree/${archive.revision}`} target="_blank" rel="noreferrer">Source {archive.revision.slice(0, 7)}{archive.dirty ? ' · local preview' : ''}</a>
      <a className="github-link" href={`https://github.com/${archive.repository}`} target="_blank" rel="noopener noreferrer" aria-label="View project on GitHub" title="View project on GitHub"><img src="github-mark.svg" width="22" height="22" alt="" /></a>
    </div>
    </div></footer>
  </div>;
}
