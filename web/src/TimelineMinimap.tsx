import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent, RefObject } from 'react';
import { TimelineCategoryIcon } from './TimelineCategoryFilter';
import { timelineCategories } from './timelineCategories';
import type { TimelineCategory } from './timelineCategories';
import './timeline-minimap.css';

type Box = { x: number; y: number; width: number; height: number };
type Card = Box & { id: string; name: string; category: TimelineCategory; fill: string; accent: string; selected: boolean };
type Band = { key: string; title: string; top: number; height: number; spineX: number; label: Box; cards: Card[] };
type Geometry = { contentHeight: number; contentWidth: number; visibleHeight: number;
  trackHeight: number; trackWidth: number; background: string; bands: Band[] };
const initial: Geometry = { contentHeight: 0, contentWidth: 0, visibleHeight: 0,
  trackHeight: 0, trackWidth: 0, background: '', bands: [] };
const clamp = (value: number, high: number) => Math.max(0, Math.min(value, high));
const yearBadgeHeight = 19;

function MinimapYear({ title, x, y, width }: { title: string; x: number; y: number; width: number }) {
  return <g className="timeline-minimap-year-label">
    <rect x={x - width / 2} y={y} width={width} height={yearBadgeHeight}
      rx="3" className="timeline-minimap-year" />
    <text x={x} y={y + 14} textAnchor="middle">{title}</text>
  </g>;
}

/** Mirror the filtered reader's layout and public card headings, not its evidence or body text. */
export function TimelineMinimap({ workspace }: { workspace: RefObject<HTMLDivElement | null> }) {
  const reader = useRef<HTMLDivElement | null>(null);
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointer: number; offset: number } | null>(null);
  const [geometry, setGeometry] = useState(initial);
  const [scrollTop, setScrollTop] = useState(0);
  useEffect(() => {
    const main = workspace.current?.querySelector<HTMLDivElement>('.history-reader');
    const rail = track.current;
    if (!main || !rail) return;
    reader.current = main;
    let measureFrame = 0;
    let scrollFrame = 0;
    let sections: HTMLElement[] = [];
    function readScroll() {
      if (scrollFrame) return;
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0;
        setScrollTop(main!.scrollTop);
      });
    }
    function measure() {
      measureFrame = 0;
      if (!main || !rail) return;
      if (!rail.clientHeight || !main.clientWidth) return;
      const bounds = main.getBoundingClientRect();
      const readerTop = bounds.top + main.clientTop - main.scrollTop;
      const readerLeft = bounds.left + main.clientLeft - main.scrollLeft;
      const box = (rect: DOMRect): Box => ({ x: rect.left - readerLeft, y: rect.top - readerTop,
        width: rect.width, height: rect.height });
      const bands = sections.map(section => {
        const sectionBox = box(section.getBoundingClientRect());
        const spineLeft = getComputedStyle(section, '::before').left;
        const spineOffset = parseFloat(spineLeft) * (spineLeft.endsWith('%') ? sectionBox.width / 100 : 1);
        const label = section.querySelector('.history-year-label a');
        const labelBox = label ? box(label.getBoundingClientRect()) : sectionBox;
        const labelHost = section.querySelector('.history-year-label');
        const cards = [...section.querySelectorAll('.history-event')].map(node => {
          const style = getComputedStyle(node);
          const category = timelineCategories.find(({ id }) => id === node.getAttribute('data-event-category'))?.id ?? 'other';
          return { ...box(node.getBoundingClientRect()), id: node.id,
            name: node.querySelector('article > h4 a')?.textContent?.trim() ?? '', category,
            fill: style.backgroundColor, accent: style.borderTopColor, selected: node.classList.contains('selected-event') };
        });
        return {
          key: section.getAttribute('aria-labelledby')?.replace(/^year-/, '') ?? '',
          title: label?.textContent?.trim() ?? '',
          top: sectionBox.y, height: sectionBox.height,
          spineX: sectionBox.x + (Number.isFinite(spineOffset) ? spineOffset : sectionBox.width / 2),
          // Measure the badge, but use its natural position rather than its sticky offset.
          label: { ...labelBox, y: sectionBox.y + (labelHost ? labelBox.y - box(labelHost.getBoundingClientRect()).y : 0) },
          cards,
        };
      });
      const readerStyle = getComputedStyle(main);
      setGeometry({ contentHeight: main.scrollHeight, contentWidth: main.clientWidth, visibleHeight: main.clientHeight,
        trackHeight: rail.clientHeight, trackWidth: rail.clientWidth,
        background: readerStyle.getPropertyValue('--timeline-canvas').trim()
          || readerStyle.getPropertyValue('--lv-canvas').trim(), bands });
      setScrollTop(main.scrollTop);
    }
    function schedule() {
      if (!measureFrame) measureFrame = requestAnimationFrame(measure);
    }
    const resizing = new ResizeObserver(schedule);
    resizing.observe(main);
    resizing.observe(rail);
    function watchSections() {
      for (const section of sections) resizing.unobserve(section);
      sections = [...main!.querySelectorAll<HTMLElement>('.history-year')];
      for (const section of sections) resizing.observe(section);
      schedule();
    }
    const changes = new MutationObserver(entries => {
      if (entries.some(entry => entry.type === 'childList')) watchSections();
      else schedule();
    });
    changes.observe(main, { childList: true, characterData: true, subtree: true, attributes: true,
      attributeFilter: ['class', 'data-event-category', 'open'] });
    main.addEventListener('scroll', readScroll, { passive: true });
    watchSections();
    return () => {
      main.removeEventListener('scroll', readScroll);
      reader.current = null;
      changes.disconnect();
      resizing.disconnect();
      cancelAnimationFrame(measureFrame);
      cancelAnimationFrame(scrollFrame);
    };
  }, [workspace]);

  const { contentHeight, contentWidth, visibleHeight, trackHeight, trackWidth, background, bands } = geometry;
  const maxScroll = Math.max(0, contentHeight - visibleHeight);
  // On long timelines, preview a moving slice so cards don't collapse into hairlines.
  // The viewport still travels the full rail and represents the visible reader exactly.
  // Keep some surrounding records on the map even when the controls leave
  // only a short reader viewport. Scale the thumb with the same geometry.
  const previewHeight = Math.max(visibleHeight / .32, 640);
  const thumbHeight = trackHeight * visibleHeight / Math.max(visibleHeight, Math.min(contentHeight, previewHeight), 1);
  const travel = Math.max(0, trackHeight - thumbHeight);
  const thumbTop = maxScroll > 0 ? travel * clamp(scrollTop, maxScroll) / maxScroll : 0;
  const scaleY = thumbHeight / Math.max(1, visibleHeight);
  const scaleX = trackWidth / Math.max(1, contentWidth);
  const previewStart = clamp(scrollTop, maxScroll) - thumbTop / Math.max(scaleY, .001);
  const previewEnd = previewStart + trackHeight / Math.max(scaleY, .001);
  const previewBands = bands.filter(band => band.top < previewEnd && band.top + band.height > previewStart);
  const y = (position: number) => (position - previewStart) * scaleY;
  const enabled = maxScroll > 0 && travel > 0 && bands.length > 0;
  const percentage = maxScroll > 0 ? Math.round(100 * clamp(scrollTop, maxScroll) / maxScroll) : 0;
  const activeBand = bands.find(band => band.top + band.height > scrollTop);
  const nearby = activeBand?.key;
  const badgeWidth = (title: string) => Math.min(trackWidth - 4, Math.max(46, title.length * 8 + 12));
  const visibleLabels: { band: Band; left: number; top: number; width: number }[] = [];
  let nextLabelTop = yearBadgeHeight + 7;
  for (const band of previewBands) {
    const top = y(band.label.y);
    const width = badgeWidth(band.title);
    if (band.key === nearby || !band.title || width < 32 || top < nextLabelTop || top + yearBadgeHeight > trackHeight) continue;
    const left = Math.max(width / 2 + 2, Math.min(trackWidth - width / 2 - 2, band.spineX * scaleX));
    visibleLabels.push({ band, left, top, width });
    nextLabelTop = top + yearBadgeHeight + 3;
  }
  const positionText = nearby === 'undated' ? `${percentage}% · undated records`
    : nearby ? `${percentage}% · around ${nearby}` : `${percentage}%`;

  function goTo(position: number) {
    const main = reader.current;
    if (main) main.scrollTop = clamp(position, maxScroll);
  }
  function placeThumb(offset: number) {
    if (travel > 0) goTo(maxScroll * clamp(offset, travel) / travel);
  }
  function start(event: PointerEvent<HTMLDivElement>) {
    if (!enabled || !event.isPrimary || event.button !== 0) return;
    const y = event.clientY - event.currentTarget.getBoundingClientRect().top;
    const inside = y >= thumbTop && y <= thumbTop + thumbHeight;
    const offset = inside ? y - thumbTop : thumbHeight / 2;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointer: event.pointerId, offset };
    if (!inside) placeThumb(y - offset);
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current || drag.current.pointer !== event.pointerId) return;
    placeThumb(event.clientY - event.currentTarget.getBoundingClientRect().top - drag.current.offset);
  }
  function end(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointer === event.pointerId) drag.current = null;
  }
  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    if (!enabled) return;
    const current = reader.current?.scrollTop ?? 0;
    const small = Math.max(40, visibleHeight * .18);
    const destinations: Partial<Record<string, number>> = {
      ArrowDown: current + small, ArrowRight: current + small, ArrowUp: current - small, ArrowLeft: current - small,
      PageDown: current + visibleHeight, PageUp: current - visibleHeight, Home: 0, End: maxScroll,
    };
    const destination = destinations[event.key];
    if (destination === undefined) return;
    event.preventDefault();
    goTo(destination);
  }

  return <section className="timeline-minimap" aria-label="Timeline minimap">
    <h3>Minimap</h3>
    <div className="timeline-minimap-track" ref={track} role="slider" tabIndex={enabled ? 0 : -1}
      aria-label="Timeline scroll position" aria-orientation="vertical"
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentage} aria-valuetext={positionText}
      aria-disabled={!enabled} onPointerDown={start} onPointerMove={move} onPointerUp={end}
      onPointerCancel={end} onLostPointerCapture={end} onKeyDown={keyboard}>
      <svg aria-hidden="true" viewBox={`0 0 ${Math.max(1, trackWidth)} ${Math.max(1, trackHeight)}`}
        style={{ background: background || undefined }}>
        {previewBands.map(({ key, top, height, spineX, cards }) => <g key={key} data-minimap-year={key}>
          <line x1={spineX * scaleX} x2={spineX * scaleX} y1={y(top)} y2={y(top + height)}
            className="timeline-minimap-spine" />
          {cards.filter(card => card.y < previewEnd && card.y + card.height > previewStart).map(card =>
            <g key={card.id} data-minimap-card="" data-minimap-event={card.id} data-minimap-category={card.category}>
              <line x1={spineX * scaleX} x2={(card.x > spineX ? card.x : card.x + card.width) * scaleX}
                y1={y(card.y + 29)} y2={y(card.y + 29)} stroke={card.accent} strokeOpacity=".48" />
              <rect x={card.x * scaleX} y={y(card.y)} width={card.width * scaleX}
                height={card.height * scaleY} rx="2.5" fill={card.fill} stroke={card.accent}
                strokeOpacity={card.selected ? .9 : .35} strokeWidth={card.selected ? 1.3 : .65} />
              <line x1={card.x * scaleX + 2} x2={(card.x + card.width) * scaleX - 2}
                y1={y(card.y) + 1} y2={y(card.y) + 1} stroke={card.accent} strokeWidth="1.4" />
              {card.name && card.width * scaleX >= 29 && card.height * scaleY >= 17 &&
                <foreignObject x={card.x * scaleX + 3} y={y(card.y) + 2}
                  width={card.width * scaleX - 6} height={card.height * scaleY - 3}>
                  <div className="timeline-minimap-card-label"
                    title={`${card.name} · ${timelineCategories.find(({ id }) => id === card.category)?.label}`}>
                    <TimelineCategoryIcon category={card.category} size={12} />
                    <span>{card.name}</span>
                  </div>
                </foreignObject>}
            </g>)}
        </g>)}
        {visibleLabels.map(({ band, left, top, width }) =>
          <MinimapYear key={band.key} title={band.title} x={left} y={top} width={width} />)}
        {activeBand?.title && trackWidth >= 36 && <g data-active-minimap-year={activeBand.key}>
          <MinimapYear title={activeBand.title} x={trackWidth / 2} y={3} width={badgeWidth(activeBand.title)} />
        </g>}
      </svg>
      {bands.length > 0 && <span className="timeline-minimap-window" aria-hidden="true"
        style={{ top: thumbTop, height: thumbHeight }} />}
    </div>
    <p className="timeline-minimap-note">{bands.length ? positionText : 'No observations to map.'}</p>
  </section>;
}
