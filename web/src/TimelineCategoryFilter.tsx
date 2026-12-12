import { BriefcaseBusiness, FileQuestion, Footprints, HeartHandshake, House, MapPinHouse, Shield, Sprout, Sunset, Tags } from 'lucide-react';
import { timelineCategories } from './timelineCategories.ts';
import type { TimelineCategory } from './timelineCategories.ts';
import { useDropdownDismiss } from './useDropdownDismiss';
import './timeline-categories.css';

const categoryIcons = {
  birth: Sprout,
  marriage: HeartHandshake,
  death: Sunset,
  residence: House,
  travel: Footprints,
  work: BriefcaseBusiness,
  service: Shield,
  property: MapPinHouse,
  other: FileQuestion,
};

export function TimelineCategoryIcon({ category, size = 15 }: { category: TimelineCategory; size?: number }) {
  const Icon = categoryIcons[category];
  return <Icon size={size} aria-hidden="true" />;
}

export function TimelineCategoryLabel({ category }: { category: TimelineCategory }) {
  return <span className="timeline-category-label" data-event-category={category}>
    <TimelineCategoryIcon category={category} />{timelineCategories.find(({ id }) => id === category)?.label}
  </span>;
}

export function TimelineCategoryFilter({ hidden, available, onChange }: {
  hidden: readonly TimelineCategory[];
  available: ReadonlySet<TimelineCategory>;
  onChange: (hidden: TimelineCategory[]) => void;
}) {
  const { ref, onKeyDown } = useDropdownDismiss();
  return <details ref={ref} onKeyDown={onKeyDown} className="timeline-category-filter">
    <summary><Tags size={16} aria-hidden="true" /> Event types
      <span className="quiet-note">{timelineCategories.length - hidden.length}/{timelineCategories.length}</span>
    </summary>
    <fieldset>
      <legend>Include event types</legend>
      <div className="timeline-category-actions">
        <button type="button" disabled={!hidden.length} onClick={() => onChange([])}>Show all types</button>
        <button type="button" disabled={![...available].some(id => !hidden.includes(id))}
          onClick={() => onChange(timelineCategories.map(({ id }) => id))}>Hide all types</button>
      </div>
      {timelineCategories.map(({ id }) => <label key={id}>
        <input type="checkbox" checked={!hidden.includes(id)} disabled={!available.has(id)}
          onChange={event => onChange(event.currentTarget.checked ? hidden.filter(value => value !== id) : [...hidden, id])} />
        <TimelineCategoryLabel category={id} />
      </label>)}
    </fieldset>
  </details>;
}
