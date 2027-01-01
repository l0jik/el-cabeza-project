/**
 * The clock among the buttons of a world with a time of day. Its hands are at the hour the world is at; a press opens its
 * dial, every hour where it falls on it, and it stays open while the light and the hands go round to the one that was picked.
 */
import type { TargetedKeyboardEvent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { settings } from '../app/settings';
import { language, t } from '../i18n';
import type { WorldOption } from '../scene/world';
import { app } from './app-context';
import { useAway } from './away';
import { Icon } from './icons';

/** Once round the dial, in minutes, and how far from its middle the hours lie. */
const ROUND = 720, OUT = 90;

/** The time of day of the world one is in, if it has one. */
export function hours() {
  const s = app();
  // The scene is no signal: these two change whenever it or its hour does.
  void s.world.value; void settings.value.worldOptions;
  const option = s.stage.worldScene?.options?.find((o: WorldOption) => o.choices.every((c) => c.at !== undefined));
  if (!option) return null;
  const all = option.choices.map((c) => ({ ...c, at: c.at! }));
  return { option, all, now: all.find((c) => c.value === option.value) ?? all[0]! };
}

const told = (at: number): string => new Date(2000, 0, 1, 0, at).toLocaleTimeString(language.value, { hour: 'numeric', minute: '2-digit' });

/** The hands go forwards, as time does, whichever hour was picked. */
function Face({ at, big }: { at: number; big?: boolean }) {
  const shown = useRef(at), m = (shown.current += (((at - shown.current) % ROUND) + ROUND) % ROUND), move = app().stage.reducedMotion ? 'none' : undefined;
  const ray = (i: number, from: number, to: number) => { const a = (i / 6) * Math.PI, s = Math.sin(a), c = Math.cos(a); return { x1: 50 + s * from, y1: 50 - c * from, x2: 50 + s * to, y2: 50 - c * to }; };
  return (
    <svg class={`timepiece ${big ? 'large' : ''} ${at >= 1200 || at < 360 ? 'lit' : ''}`} viewBox="0 0 100 100" aria-hidden="true">
      <circle class="rim" cx={50} cy={50} r={big ? 49 : 42} />
      {/* The quarters make a clock of the small one even where its hands lie in one line, as at five past seven. */}
      {!big && [0, 3, 6, 9].map((i) => <line key={i} class="tick" {...ray(i, 33, 41)} />)}
      {big && <><circle class="plate" cx={50} cy={50} r={46} />
        {Array.from({ length: 12 }, (_, i) => <line key={i} class={i % 3 ? 'tick' : 'tick quarter'} {...ray(i, i % 3 ? 40.5 : 37.5, 44)} />)}
        {[['12', 50, 28.5], ['3', 73, 53.5], ['6', 50, 78], ['9', 27, 53.5]].map(([n, x, y]) => <text key={n} x={x} y={y}>{n}</text>)}</>}
      <line class="hand hour" x1={50} y1={big ? 56 : 50} x2={50} y2={big ? 27 : 32} style={{ transform: `rotate(${m / 2}deg)`, transition: move }} />
      <line class="hand minute" x1={50} y1={big ? 58 : 50} x2={50} y2={big ? 13.5 : 22} style={{ transform: `rotate(${m * 6}deg)`, transition: move }} />
      {big && <circle class="cap" cx={50} cy={50} r={3.4} />}
    </svg>
  );
}

export function Clock() {
  const s = app(), h = hours(), [open, setOpen] = useState(false), at = useRef<HTMLDivElement>(null);
  useAway(at, open, () => setOpen(false));
  // Left open in one world, it isn't open in the next.
  useEffect(() => { if (!h) setOpen(false); }, [!h]);
  if (!h) return null;
  const { option, all, now } = h, name = `${t(now.label)}, ${told(now.at)}`, pick = (value: string) => { s.sound.tick(); s.setOfWorld(option, value); };
  const keys = (e: TargetedKeyboardEvent<HTMLDivElement>) => {
    const by = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    const round = [...all].sort((a, b) => (a.at % ROUND) - (b.at % ROUND)), next = round[(round.findIndex((x) => x.value === now.value) + by + round.length) % round.length]!;
    pick(next.value);
    e.currentTarget.querySelector<HTMLElement>(`[data-hour="${next.value}"]`)?.focus();
  };
  return (
    <div class="clock-corner" ref={at}>
      <button type="button" class="btn bare square" aria-label={`${t(option.label)}: ${name}`} aria-expanded={open} data-tip={open ? undefined : `${t(option.label)}  ${name}`} onClick={() => { s.sound.tick(); setOpen(!open); }}><Face at={now.at} /></button>
      {open && (
        <div class="panel hours">
          <span class="label">{t(option.label)}</span>
          <div class="dial" role="radiogroup" aria-label={t(option.label)} onKeyDown={keys}>
            <Face at={now.at} big />
            {all.map((x) => {
              const a = (x.at / ROUND) * 2 * Math.PI, on = x.value === now.value;
              return <button type="button" role="radio" key={x.value} data-hour={x.value} aria-checked={on} tabIndex={on ? 0 : -1} aria-label={`${t(x.label)}, ${told(x.at)}`} title={`${t(x.label)}, ${told(x.at)}`} style={{ left: `calc(50% + ${(Math.sin(a) * OUT).toFixed(1)}px)`, top: `calc(50% - ${(Math.cos(a) * OUT).toFixed(1)}px)` }} onClick={() => pick(x.value)}><Icon name={x.icon!} /></button>;
            })}
          </div>
          <p aria-live="polite"><b>{t(now.label)}</b><small>{told(now.at)}</small></p>
        </div>
      )}
    </div>
  );
}
