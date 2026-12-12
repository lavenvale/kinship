import { useState } from 'react';
import type { WebArchive } from './archive.generated';
import { originalRecordAssets } from './originalRecords';
import type { OriginalAsset } from './originalRecords';
import type { SourceGroup } from './timelineEvidence';
import { sourceHref } from './sourceReferences';
import './timeline-record-options.css';

export type TimelineRecordPreferences = {
  details: boolean;
  sources: boolean;
  related: boolean;
  additionalObservations: boolean;
  originals: boolean;
};

export const defaultTimelineRecordPreferences: TimelineRecordPreferences = {
  details: true,
  sources: true,
  related: true,
  additionalObservations: true,
  originals: false,
};

const optionLabels: ReadonlyArray<[keyof TimelineRecordPreferences, string]> = [
  ['details', 'Record details'],
  ['sources', 'Sources'],
  ['related', 'Related people'],
  ['additionalObservations', 'Additional observations'],
  ['originals', 'Detailed view'],
];

export function TimelineRecordOptions({ options, onChange, disabled = false }: {
  options: TimelineRecordPreferences;
  disabled?: boolean;
  onChange: (options: TimelineRecordPreferences) => void;
}) {
  return <fieldset className="timeline-record-options" disabled={disabled}>
    <legend>Show on timeline</legend>
    {optionLabels.map(([key, label]) => <label key={key}>
      <input type="checkbox" checked={options[key]}
        onChange={event => onChange({ ...options, [key]: event.currentTarget.checked })} />
      {label}
    </label>)}
  </fieldset>;
}

/** Mount original images only after the viewer opens this card, never on a normal timeline load. */
export function OriginalRecords({ archive, sourceIds, destinations, groups }: {
  archive: WebArchive;
  sourceIds: readonly string[];
  destinations?: ReadonlyMap<string, OriginalAsset[]>;
  groups?: readonly SourceGroup[];
}) {
  const [open, setOpen] = useState(false);
  const records = [...new Set(sourceIds)].flatMap(id => {
    const source = archive.sources.find(candidate => candidate.id === id);
    return source ? [source] : [];
  });
  if (!records.length) return null;
  return <details className="timeline-originals" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Original records</summary>
    {open && records.map(source => {
      const assets = destinations?.get(source.id) ?? originalRecordAssets(source, archive);
      const role = groups?.find(group => group.id === source.id)?.role;
      return <section key={source.id} aria-label={`Original record ${source.id}`}>
        {role && <p>{role}</p>}
        {assets.map(asset => <figure key={asset.href}>
          {asset.kind === 'image' && <img src={asset.href} alt={`${asset.label} (${source.id})`}
            loading="lazy" decoding="async" referrerPolicy="no-referrer" />}
          <figcaption><a href={asset.href} target="_blank" rel="noopener noreferrer">
            Open {asset.label} ({source.id})
          </a></figcaption>
        </figure>)}
        <a href={sourceHref(source.id)}>{assets.length ? `Source notes (${source.id})` : `Open ${source.id} in the Records Library`}</a>
      </section>;
    })}
  </details>;
}
