/** The loudspeaker beside the menu: a tap silences everything or brings it back, a long press opens the volume. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { TargetedPointerEvent } from 'preact';
import { t } from '../i18n';
import { hushed, set, settings } from '../app/settings';
import { DEFAULT_LEVELS } from '../audio/sounds';
import { app } from './app-context';
import { Icon } from './icons';

/** How long a press is long, how far a finger may stray before it counts as something else, and how far it goes from silent to full. */
const LONG = 450, STRAY = 12, REACH = 170;

/** The level that is really heard. */
const heard = (): number => (hushed.value ? 0 : settings.value.levels.all);
const level = (all: number): void => { hushed.value = false; set({ levels: { ...settings.value.levels, all } }); };

export function Speaker() {
  const [open, setOpen] = useState(false), at = useRef<HTMLDivElement>(null), volume = heard();
  const press = useRef<{ x: number; y: number; at: number; was: boolean; from: number; timer: ReturnType<typeof setTimeout>; long: boolean; strayed: boolean } | null>(null);
  /** When a finger or the mouse was last dealt with: the click that follows says the same thing again. */
  const dealt = useRef(-1e9);
  const show = () => { setOpen(true); const p = press.current; if (p) { p.long = true; p.from = heard(); } };
  const toggle = () => {
    if (heard()) { hushed.value = true; return; }
    if (settings.value.levels.all) hushed.value = false; else level(DEFAULT_LEVELS.all);
    app().sound.unlock(); app().sound.tick(true);
  };
  const down = (e: TargetedPointerEvent<HTMLButtonElement>) => {
    if (!e.isPrimary || e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    clearTimeout(press.current?.timer);
    press.current = { x: e.clientX, y: e.clientY, at: e.timeStamp, was: open, from: 0, timer: setTimeout(show, LONG), long: false, strayed: false };
  };
  // The finger that opened the volume can go straight on and set it.
  const move = (e: TargetedPointerEvent<HTMLButtonElement>) => {
    const p = press.current;
    if (!p || !e.isPrimary) return;
    const by = e.clientX - p.x;
    if (p.long) { if (Math.abs(by) > STRAY) level(Math.round(Math.min(1, Math.max(0, p.from + (by - Math.sign(by) * STRAY) / REACH)) * 100) / 100); } else if (Math.hypot(by, e.clientY - p.y) > STRAY) { p.strayed = true; clearTimeout(p.timer); }
  };
  const drop = () => { clearTimeout(press.current?.timer); press.current = null; };
  // The lifting counts, not the click: browsers leave the click out when a tap follows closely on a drag.
  const up = (e: TargetedPointerEvent<HTMLButtonElement>) => {
    const p = press.current;
    drop();
    if (!p) return;
    dealt.current = performance.now();
    // On a phone out of breath the timer can beat a finger that has long been lifted: its own times say whether it was a tap.
    if (p.long && e.timeStamp - p.at < LONG) { setOpen(p.was); toggle(); } else if (!p.long && !p.strayed) toggle();
  };
  useEffect(() => drop, []);
  useEffect(() => {
    if (!open) return;
    const off = new AbortController(), { signal } = off;
    addEventListener('pointerdown', (e) => { if (!at.current?.contains(e.target as Node)) setOpen(false); }, { signal, capture: true });
    addEventListener('keydown', (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); at.current?.querySelector('button')?.focus(); } }, { signal, capture: true });
    return () => off.abort();
  }, [open]);
  return (
    <div class="speaker-corner" ref={at}>
      <button
        type="button" class="btn bare square" aria-label={volume ? t('Mute') : t('Turn the sound on')} aria-expanded={open} data-tip={open ? undefined : `${volume ? t('Mute') : t('Turn the sound on')}  ${t('hold for the volume')}`}
        onClick={() => { if (performance.now() - dealt.current > 400) toggle(); }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={drop}
        // A right click, the keyboard's menu key, and what some phones make of a long press.
        onContextMenu={(e) => { e.preventDefault(); if (!open) show(); }}
      ><Icon name={volume ? 'sound' : 'mute'} /></button>
      {open && (
        <div class="panel volume" role="group" aria-label={t('Volume')}>
          <input type="range" min={0} max={100} value={Math.round(volume * 100)} style={{ '--v': volume }} aria-label={t('Volume')} aria-valuetext={volume ? `${Math.round(volume * 100)}%` : t('off')} onInput={(e) => level(Number(e.currentTarget.value) / 100)} />
          <output>{volume ? Math.round(volume * 100) : t('off')}</output>
        </div>
      )}
    </div>
  );
}
