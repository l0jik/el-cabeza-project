import type { RefObject } from 'preact';
import { useEffect } from 'preact/hooks';

/** What a button has opened goes again at a touch anywhere else, and at Escape, which gives the button the keyboard back. */
export function useAway(at: RefObject<HTMLElement | null>, open: boolean, close: () => void): void {
  useEffect(() => {
    if (!open) return;
    const off = new AbortController(), { signal } = off;
    addEventListener('pointerdown', (e) => { if (!at.current?.contains(e.target as Node)) close(); }, { signal, capture: true });
    addEventListener('keydown', (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); at.current?.querySelector('button')?.focus(); } }, { signal, capture: true });
    return () => off.abort();
  }, [open]);
}
