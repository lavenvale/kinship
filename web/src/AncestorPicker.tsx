import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, Users } from 'lucide-react';
import type { WebPerson } from './archive.generated';
import { useOutsidePointerDismiss } from './useDropdownDismiss';
import './ancestor-picker.css';

type Props = { label: string; people: readonly WebPerson[]; selected: string; onSelect: (person: string) => void };

function withoutAccents(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
}

/** Search the existing public root choices without changing the graph until a selection is made. */
export function AncestorPicker({ label, people, selected, onSelect }: Props) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [active, setActive] = useState(0);
  const popup = useRef<HTMLUListElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const dismiss = useCallback(() => setOpen(false), []);
  useOutsidePointerDismiss(container, dismiss, open);
  const selectedName = people.find(row => row.person.id === selected)?.person.name ?? '';
  const matches = useMemo(() => {
    const terms = withoutAccents(search).trim().split(/\s+/).filter(Boolean);
    return people.filter(row => {
      const name = withoutAccents(row.person.name);
      return terms.every(term => name.includes(term));
    });
  }, [people, search]);
  const activeOption = matches[Math.min(active, matches.length - 1)];

  useEffect(() => {
    const list = popup.current;
    if (!open || !list || !activeOption) return;
    const option = list.children[Math.min(active, matches.length - 1)] as HTMLElement | undefined;
    if (!option) return;
    if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop;
    else if (option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = option.offsetTop + option.offsetHeight - list.clientHeight;
    }
  }, [active, activeOption, matches.length, open]);

  const reveal = () => {
    if (open) return;
    setSearch('');
    setActive(Math.max(0, people.findIndex(row => row.person.id === selected)));
    setOpen(true);
  };
  const choose = (id: string) => {
    setOpen(false);
    if (id !== selected) onSelect(id);
  };

  return <div ref={container} className="ancestor-picker">
    <div className="branch-select ancestor-picker-input">
      <Users size={15} aria-hidden="true" />
      <input type="text" role="combobox" aria-label={label} aria-autocomplete="list"
        aria-expanded={open} aria-controls={listId}
        aria-activedescendant={open && activeOption ? `${listId}-${activeOption.person.id}` : undefined}
        autoComplete="off" spellCheck={false}
        value={open ? search : selectedName} placeholder="Search people"
        onFocus={reveal} onClick={reveal} onBlur={event => { if (!container.current?.contains(event.relatedTarget)) dismiss(); }}
        onChange={event => { setSearch(event.target.value); setActive(0); setOpen(true); }}
        onKeyDown={event => {
          if (event.key === 'Escape' && open) {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
          } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (!open) reveal();
            else if (matches.length) setActive(value => Math.max(0, Math.min(matches.length - 1, value + (event.key === 'ArrowDown' ? 1 : -1))));
          } else if (event.key === 'Enter' && open && activeOption) {
            event.preventDefault();
            choose(activeOption.person.id);
          }
        }} />
      <ChevronDown size={14} aria-hidden="true" />
    </div>
    <ul ref={popup} id={listId} role="listbox" aria-label="Matching people" className="ancestor-picker-options" hidden={!open}>
      {open && matches.map((row, index) => <li key={row.person.id} id={`${listId}-${row.person.id}`} role="option"
        aria-selected={activeOption?.person.id === row.person.id} data-current={row.person.id === selected}
        onMouseMove={() => { if (index !== active) setActive(index); }}
        onMouseDown={event => event.preventDefault()}
        onClick={() => choose(row.person.id)}>{row.person.name}</li>)}
    </ul>
    {open && !matches.length && <p role="status" className="ancestor-picker-empty">No matching people</p>}
  </div>;
}
