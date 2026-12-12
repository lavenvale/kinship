import { ChevronDown } from 'lucide-react';
import { localityModes, readLocalityMode } from './locality';
import type { LocalityMode } from './locality';

type Props = {
  mode: LocalityMode;
  place: string;
  places: [string, string][];
  timeline?: boolean;
  onChange: (mode: LocalityMode, place: string) => void;
};

/** Native selects remain operable by touch, keyboard and screen readers. */
export function LocalityControls({ mode, place, places, timeline = false, onChange }: Props) {
  return <>
    <label className="branch-select">{timeline ? 'Locality basis' : 'Color by'}
      <select aria-label={timeline ? 'Timeline locality basis' : 'Color by'} value={mode}
        onChange={event => onChange(readLocalityMode(event.target.value), '')}>
        <option value="">{timeline ? 'None' : 'Family branch'}</option>
        {localityModes.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select><ChevronDown size={14} aria-hidden="true" />
    </label>
    {(mode || timeline) && <label className="branch-select">Locality
      <select aria-label={timeline ? 'Timeline locality' : 'Tree locality'} value={place}
        disabled={!mode || (timeline && places.length === 0)}
        onChange={event => onChange(mode, event.target.value)}>
        <option value="">All localities</option>
        {places.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select><ChevronDown size={14} aria-hidden="true" />
    </label>}
  </>;
}
