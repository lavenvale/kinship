import { useCallback, useEffect, useRef } from 'react';
import type { KeyboardEvent, RefObject } from 'react';

/** Observe outside pointers without consuming focus, activation or Plotly's pointer gesture. */
export function useOutsidePointerDismiss<T extends HTMLElement>(container: RefObject<T | null>, dismiss: () => void, active = true) {
  useEffect(() => {
    if (!active) return;
    const outside = (event: PointerEvent) => {
      const root = container.current;
      if (root && !event.composedPath().includes(root)) dismiss();
    };
    document.addEventListener('pointerdown', outside, { capture: true, passive: true });
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [active, container, dismiss]);
}

/** Use native summary/keyboard semantics; only enhance details used as actual dropdowns. */
export function useDropdownDismiss() {
  const ref = useRef<HTMLDetailsElement>(null);
  const dismiss = useCallback(() => {
    if (ref.current?.open) ref.current.open = false;
  }, []);
  useOutsidePointerDismiss(ref, dismiss);
  const onKeyDown = (event: KeyboardEvent<HTMLDetailsElement>) => {
    if (event.key !== 'Escape' || !event.currentTarget.open) return;
    event.preventDefault();
    event.stopPropagation();
    dismiss();
    event.currentTarget.querySelector('summary')?.focus();
  };
  return { ref, onKeyDown, dismiss };
}
