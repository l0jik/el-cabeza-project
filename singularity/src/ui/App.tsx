import { WoodsSheet } from './woods';
import { effect, untracked, useSignalEffect } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { t } from '../i18n';
import { plain, settings } from '../app/settings';
import { app, sheet } from './app-context';
import { press } from './commands';
import { Custom } from './custom';
import { Corner, EndGame, Failure, fps, Guide, Head, HoldRing, Notes, ReplayBar, Result, Spare, Stats, TurnBar } from './play';
import { Lesson } from './lesson';
import { Plain } from './plain';
import { ThisGame } from './this-game';
import { Rules } from './rules';
import { Setup, SetOutBar } from './setup';
import { Menu, Moves, SettingsSheet, Watch, Worlds } from './sheets';
import type { Insets } from '../scene/rig';

const IDLE = 4000;
/** Pixels a panel may grow or shrink during play before the board makes room for it. */
const STEADY = 64;

/** Where a panel lies once its entrance is over. */
function resting(p: HTMLElement): { left: number; right: number; top: number; width: number; height: number } {
  const r = p.getBoundingClientRect(), m = new DOMMatrix(getComputedStyle(p).transform), left = r.left - m.e, top = r.top - m.f;
  return { left, right: left + p.offsetWidth, top, width: p.offsetWidth, height: p.offsetHeight };
}

/** Quiet controls fade while nobody is steering, and come back at the first touch. */
function useIdle(): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    let id = 0, last = 0;
    const stir = () => { const now = performance.now(); if (now - last < 200) return; last = now; setIdle(false); clearTimeout(id); id = window.setTimeout(() => setIdle(true), IDLE); };
    const on = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'focusin'] as const;
    for (const e of on) addEventListener(e, stir, { passive: true });
    app().controlsStir = stir;
    stir();
    return () => { clearTimeout(id); for (const e of on) removeEventListener(e, stir); };
  }, []);
  return idle;
}

/** How much of each side the device keeps for itself, for a camera's cut-out or its own bar. */
const kept = (): number[] => getComputedStyle(document.documentElement).getPropertyValue('--kept').trim().split(/\s+/).map((n) => parseFloat(n) || 0);

/** Tells the picture how much of the screen the panels cover, so the board is centred in the rest. */
function useInsets(ref: { current: HTMLElement | null }): void {
  useLayoutEffect(() => {
    const el = ref.current!, seen = new Set<Element>(), s = app(), { rig } = s.stage;
    let last: { w: number; h: number; phase: string; i: Required<Insets> } | null = null;
    /** True once the picture has another part of the screen to itself. `now` is for a view asked for: it goes by the bars as they are. */
    const measure = (now = false): boolean => {
      const w = innerWidth, h = innerHeight, phase = s.phase.peek(), { rows, cols } = s.rules.peek(), hand = rig.handheld;
      // Controls out of sight take no room.
      const bare = s.controlsHidden.peek(), i = { top: hand || bare || plain.peek() ? 0 : Math.min(64, h * 0.1), right: 0, bottom: 0, left: 0, up: 0, over: 0 };
      for (const p of el.querySelectorAll<HTMLElement>('[data-panel]')) {
        const r = resting(p);
        // A sheet arrives with a slide; measure where it will rest.
        if (!r.width || p.dataset.panel === 'top' || (bare && p.closest('.chrome'))) continue;
        if (r.width < w * 0.8 && (r.height > h * 0.6 || (h < 480 && r.width < w * 0.6))) { if (r.left + r.right < w) i.left = Math.max(i.left, r.right); else i.right = Math.max(i.right, w - r.left); } else i.bottom = Math.max(i.bottom, h - r.top);
      }
      i.bottom = Math.min(i.bottom, h * 0.68);
      rig.spot = null;
      if (hand) {
        const [top = 0, right = 0, bottom = 0, left = 0] = kept();
        // The board goes right up to the title and the buttons, but not under them.
        if (!bare) for (const p of el.querySelectorAll<HTMLElement>('.head, .corner-buttons, .lesson')) {
          const r = resting(p);
          if (r.left + r.width > i.left && r.left < w - i.right) i.top = Math.max(i.top, Math.min(top + h * 0.3, r.top + r.height));
        }
        // Nor into the strips the device keeps for itself, a camera's say; but those are nothing to the eye, and the middle is that of what one sees. (The rim that is left free anyway is 4 at the least.)
        const bars = { ...i };
        i.top = Math.max(i.top, top && top - 4); i.right = Math.max(i.right, right && right - 4); i.bottom = Math.max(i.bottom, bottom && bottom - 4); i.left = Math.max(i.left, left && left - 4);
        if (phase !== 'setup') { i.up = (i.top - bars.top - (i.bottom - bars.bottom)) / 2; i.over = (i.left - bars.left - (i.right - bars.right)) / 2; }
        // The plain game's one mark is a small thing in a corner: the board keeps clear of it, and has the rest.
        const mark = el.querySelector('.way .mark i')?.getBoundingClientRect();
        if (mark) rig.spot = { left: mark.left - 8, right: w, top: 0, bottom: mark.bottom + 8 };
      }
      // On a phone held upright the board leaves what height there is to the words above it, and sits by the thumb.
      if (w <= 640 && !plain.peek() && !bare && phase === 'play') i.top = Math.max(i.top, Math.min(hand ? 200 : 150, h - i.bottom - w * 1.06 * (hand ? Math.max(1, rows / cols) : 1)));
      if (last && last.w === w && last.h === h && last.i.left === i.left && last.i.right === i.right && last.i.over === i.over) {
        const moved = Math.max(Math.abs(last.i.top - i.top), Math.abs(last.i.bottom - i.bottom), Math.abs(last.i.up - i.up));
        // The turn's panel is a line taller or shorter from step to step. The picture must not zoom with every one of them, only make room for one that would lie on the board.
        if (moved < 0.5 || (!now && phase === 'play' && last.phase === phase && moved <= STEADY && !(hand && rig.framed && !rig.touched && rig.covered(i)))) { last.phase = phase; return false; }
      }
      last = { w, h, phase, i };
      s.stage.resize(w, h, i);
      return true;
    };
    const fit = () => { if (measure()) s.reframe(); };
    // Between two phases the page still shows the one before; it is measured when it has changed.
    s.measure = () => { if (last?.phase === s.phase.peek()) measure(true); };
    const hidden = effect(() => { void s.controlsHidden.value; untracked(() => { if (last?.phase === s.phase.peek() && !rig.touched && !s.showing.peek() && measure(true)) s.reframe(); }); });
    const sizes = new ResizeObserver(fit), kids = new MutationObserver(() => {
      for (const p of seen) if (!p.isConnected) { sizes.unobserve(p); seen.delete(p); fit(); }
      for (const p of el.querySelectorAll('[data-panel]')) if (!seen.has(p)) { seen.add(p); sizes.observe(p); }
    });
    kids.observe(el, { childList: true, subtree: true });
    for (const p of el.querySelectorAll('[data-panel]')) { seen.add(p); sizes.observe(p); }
    addEventListener('resize', fit);
    fit();
    return () => { sizes.disconnect(); kids.disconnect(); removeEventListener('resize', fit); hidden(); s.measure = () => {}; };
  }, []);
}

export function App() {
  const s = app(), root = useRef<HTMLDivElement>(null), idle = useIdle(), phase = s.phase.value, open = sheet.value, bare = s.controlsHidden.value;
  useInsets(root);
  useEffect(() => { const key = (e: KeyboardEvent) => { if (!e.defaultPrevented && press(e)) e.preventDefault(); }; addEventListener('keydown', key); return () => removeEventListener('keydown', key); }, []);
  useSignalEffect(() => { document.title = s.phase.value === 'play' && s.turn.value.player !== settings.value.computer ? `${t('Your turn')} · El Cabeza` : 'El Cabeza'; });
  const calm = idle && !open && phase !== 'setup' && phase !== 'over' && !s.held.value;
  if (plain.value) return <div ref={root} class={`ui plain at-${phase}`}><Plain /><HoldRing />{fps.value && <Stats />}<Failure /></div>;
  return (
    <div ref={root} class={`ui at-${phase} ${calm ? 'idle' : ''} ${bare ? 'bare' : ''} ${open ? 'open' : ''} ${s.loading.value ? 'loading' : ''}`}>
      <div class="chrome" inert={bare || !!open}>
        {phase === 'setup' ? <Setup /> : <><Head /><Corner /></>}
        {phase === 'setout' && <SetOutBar />}
        {phase === 'play' && <><Guide /><Lesson /><TurnBar /></>}
        {phase === 'over' && <Result />}
        {phase === 'replay' && <ReplayBar />}
      </div>
      <Notes /><HoldRing />
      {fps.value && <Stats />}
      {open === 'menu' && <Menu />}{open === 'game' && <ThisGame />}{open === 'custom' && <Custom />}{open === 'worlds' && <Worlds />}{open === 'woods' && <WoodsSheet />}{open === 'settings' && <SettingsSheet />}
      {open === 'moves' && <Moves />}{open === 'watch' && <Watch />}{open === 'rules' && <Rules />}{open === 'end' && <EndGame />}{open === 'spare' && <Spare />}
      <Failure />
    </div>
  );
}
