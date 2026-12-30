/** The plain game shows the board alone. All there is besides is a small mark in the corner, which leads out, and in the end who won. */
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { t } from '../i18n';
import { app } from './app-context';
import { Button } from './kit';
import { moveLine, resultLine } from './words';

/** The way back to the first screen; main.tsx knows it. */
let out = (): void => {};
export const leadOut = (way: () => void): void => { out = way; };

export function Plain() {
  const s = app(), over = s.phase.value === 'over', aimed = s.aimed.value;
  return <>{over ? <Outcome /> : <Way hidden={s.controlsHidden.value} />}<p class="unseen" aria-live="polite">{aimed && !over ? moveLine(aimed.move) : ''}</p></>;
}

function Way({ hidden }: { hidden: boolean }) {
  const [open, setOpen] = useState(false), at = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const off = new AbortController(), { signal } = off;
    addEventListener('pointerdown', (e) => { if (!at.current?.contains(e.target as Node)) setOpen(false); }, { signal, capture: true });
    // Before the board hears of it: what is open closes first.
    addEventListener('keydown', (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); } }, { signal, capture: true });
    return () => off.abort();
  }, [open]);
  return (
    <div class={`way ${open ? 'open' : ''}`} ref={at} hidden={hidden}>
      {open && <button type="button" class="leave" onClick={out}>{t('End game and return to main menu')}</button>}
      <button type="button" class="mark" aria-label={t('Menu')} aria-expanded={open} onClick={() => setOpen(!open)}><i /></button>
    </div>
  );
}

function Outcome() {
  const s = app(), { title, why } = resultLine(s.status.value, s.world.value, s.you.value), st = s.status.value;
  return (
    <section class="panel result" data-panel aria-label={t('The result')}>
      {st.kind === 'won' && <span class={`side ${st.winner}`} aria-hidden="true" />}
      <h2 aria-live="assertive">{title}</h2>
      <p>{why}</p>
      <div class="buttons"><Button kind="solid" onClick={() => s.playAgain()}>{t('Play again')}</Button><Button onClick={out}>{t('Main menu')}</Button></div>
    </section>
  );
}
