/** The loudspeaker beside the menu: a tap silences everything or brings it back, a long press opens the volume, and the records of a world that has some. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { TargetedPointerEvent } from 'preact';
import { t } from '../i18n';
import { hushed, set, settings } from '../app/settings';
import { DEFAULT_LEVELS } from '../audio/sounds';
import { app } from './app-context';
import { useAway } from './away';
import { Icon } from './icons';
import { Records } from './records';

/** How long a press is long, how far a finger may stray before it counts as something else, and how far it goes from silent to full. */
const LONG = 450, STRAY = 12, REACH = 170;

/** The level that is really heard. */
const heard = (): number => (hushed.value ? 0 : settings.value.levels.all);
const level = (all: number): void => { hushed.value = false; set({ levels: { ...settings.value.levels, all } }); };

interface Press {
  x: number; y: number; at: number;
  /** Whether the panel was open before, and how loud it was. */
  was: boolean; hushed: boolean; all: number; from: number;
  timer: ReturnType<typeof setTimeout>; long: boolean; strayed: boolean;
  /** Along means the volume, down the records: settled as the finger comes to them. */
  way?: 'along' | 'down';
  /** What it is over, there. */
  on?: HTMLElement | null;
}

export function Speaker() {
  const [open, setOpen] = useState(false), at = useRef<HTMLDivElement>(null), volume = heard(), records = !!app().sound.music.now.value;
  const press = useRef<Press | null>(null);
  /** When a finger or the mouse was last dealt with: the click that follows says the same thing again. */
  const dealt = useRef(-1e9);
  const show = () => { setOpen(true); const p = press.current; if (p) { p.long = true; p.from = heard(); p.hushed = hushed.value; p.all = settings.value.levels.all; } };
  const toggle = () => {
    if (heard()) { hushed.value = true; return; }
    if (settings.value.levels.all) hushed.value = false; else level(DEFAULT_LEVELS.all);
    app().sound.unlock(); app().sound.tick(true);
  };
  const down = (e: TargetedPointerEvent<HTMLButtonElement>) => {
    if (!e.isPrimary || e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    clearTimeout(press.current?.timer);
    press.current = { x: e.clientX, y: e.clientY, at: e.timeStamp, was: open, hushed: false, all: 0, from: 0, timer: setTimeout(show, LONG), long: false, strayed: false };
  };
  // The finger that opened the volume can go straight on and set it, or down to a record and be lifted there.
  const move = (e: TargetedPointerEvent<HTMLButtonElement>) => {
    const p = press.current;
    if (!p || !e.isPrimary) return;
    const by = e.clientX - p.x, down = e.clientY - p.y, below = at.current?.querySelector('.records');
    if (!p.long) { if (Math.hypot(by, down) > STRAY) { p.strayed = true; clearTimeout(p.timer); } return; }
    if (!p.way && below && e.clientY > below.getBoundingClientRect().top) {
      p.way = Math.abs(by) > down ? 'along' : 'down';
      // On its way down it may have touched the volume, and did not mean to.
      if (p.way === 'down') { hushed.value = p.hushed; set({ levels: { ...settings.value.levels, all: p.all } }); }
    }
    if (p.way === 'down') point(p, document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.records button') ?? null);
    else if (Math.abs(by) > STRAY) level(Math.round(Math.min(1, Math.max(0, p.from + (by - Math.sign(by) * STRAY) / REACH)) * 100) / 100);
  };
  const point = (p: Press, on: HTMLElement | null) => { if (p.on !== on) { p.on?.classList.remove('under'); on?.classList.add('under'); p.on = on; } };
  const drop = () => { const p = press.current; clearTimeout(p?.timer); p?.on?.classList.remove('under'); press.current = null; };
  // The lifting counts, not the click: browsers leave the click out when a tap follows closely on a drag.
  const up = (e: TargetedPointerEvent<HTMLButtonElement>) => {
    const p = press.current;
    drop();
    if (!p) return;
    dealt.current = performance.now();
    // On a phone out of breath the timer can beat a finger that has long been lifted: its own times say whether it was a tap.
    if (p.long && e.timeStamp - p.at < LONG) { setOpen(p.was); toggle(); } else if (p.on) p.on.click(); else if (!p.long && !p.strayed) toggle();
  };
  useEffect(() => drop, []);
  useAway(at, open, () => setOpen(false));
  return (
    <div class="speaker-corner" ref={at}>
      <button
        type="button" class="btn bare square" aria-label={volume ? t('Mute') : t('Turn the sound on')} aria-expanded={open} data-tip={open ? undefined : `${volume ? t('Mute') : t('Turn the sound on')}  ${records ? t('hold for the volume and the music') : t('hold for the volume')}`}
        onClick={() => { if (performance.now() - dealt.current > 400) toggle(); }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={drop}
        // A right click, the keyboard's menu key, and what some phones make of a long press.
        onContextMenu={(e) => { e.preventDefault(); if (!open) show(); }}
      ><Icon name={volume ? 'sound' : 'mute'} /></button>
      {open && (
        <div class="panel volume" role="group" aria-label={records ? t('Sound') : t('Volume')}>
          <div class="level">
            <input type="range" min={0} max={100} value={Math.round(volume * 100)} style={{ '--v': volume }} aria-label={t('Volume')} aria-valuetext={volume ? `${Math.round(volume * 100)}%` : t('off')} onInput={(e) => level(Number(e.currentTarget.value) / 100)} />
            <output>{volume ? Math.round(volume * 100) : t('off')}</output>
          </div>
          <Records brief />
        </div>
      )}
    </div>
  );
}
