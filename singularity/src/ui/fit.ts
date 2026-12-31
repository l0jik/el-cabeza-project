import type { RefObject } from 'preact';
import { useLayoutEffect } from 'preact/hooks';

/** Makes writing smaller where its longest line would not fit in the room there is. Its own size is the style's. */
export function useFit(ref: RefObject<HTMLElement | null>, on: boolean, room: (el: HTMLElement) => number, again: readonly unknown[]): void {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!on || !el) return;
    const range = document.createRange(), lines = (): number => Math.max(...[...(el.children.length ? el.children : [el])].map((w) => { range.selectNodeContents(w); return range.getBoundingClientRect().width; }));
    const fit = () => {
      el.style.fontSize = '';
      const space = room(el);
      if (space <= 0 || lines() <= space) return;
      // A phone set to larger text enlarges whatever size it is given, and says so in the computed one. So the size is tried, not read.
      let size = 40;
      el.style.fontSize = `${size}px`;
      for (let i = 0; i < 3; i++) {
        const need = lines();
        if (i && need <= space) break;
        size = Math.floor((size * space * 10) / need) / 10;
        el.style.fontSize = `${size}px`;
      }
    };
    const sizes = new ResizeObserver(fit);
    sizes.observe(el.parentElement!);
    document.fonts.addEventListener('loadingdone', fit);
    // Its size goes by the window's, also where the room does not.
    addEventListener('resize', fit);
    fit();
    return () => { sizes.disconnect(); removeEventListener('resize', fit); document.fonts.removeEventListener('loadingdone', fit); };
  }, [on, ...again]);
}

/** Letters small enough for the whole of a text to end above `foot`, if it says where: from their own size down to `least`. */
export function useFitAbove(ref: RefObject<HTMLElement | null>, foot: (el: HTMLElement) => number | null, least: number, again: readonly unknown[]): void {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.fontSize = '';
      const end = foot(el);
      if (end === null) return;
      for (let size = parseFloat(getComputedStyle(el).fontSize) - 0.5; size >= least && el.offsetTop + el.offsetHeight > end; size -= 0.5) el.style.fontSize = `${size}px`;
    };
    document.fonts.addEventListener('loadingdone', fit);
    addEventListener('resize', fit);
    fit();
    return () => { document.fonts.removeEventListener('loadingdone', fit); removeEventListener('resize', fit); };
  }, again);
}
