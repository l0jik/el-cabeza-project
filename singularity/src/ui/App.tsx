import { WoodsSheet } from './woods';
import { useSignalEffect } from '@preact/signals';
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

/** Tells the picture how much of the screen the panels cover, so the board is centred in the rest. */
function useInsets(ref: { current: HTMLElement | null }): void {
  useLayoutEffect(() => {
    const el = ref.current!, seen = new Set<Element>();
    let last: { w: number; h: number; phase: string; i: { top: number; right: number; bottom: number; left: number } } | null = null;
    const fit = () => {
      const w = innerWidth, h = innerHeight, i = { top: plain.peek() ? 0 : Math.min(64, h * 0.1), right: 0, bottom: 0, left: 0 };
      for (const p of el.querySelectorAll<HTMLElement>('[data-panel]')) {
        const r = resting(p);
        // A sheet arrives with a slide; measure where it will rest.
        if (!r.width) continue;
        if (r.width < w * 0.8 && (r.height > h * 0.6 || (h < 480 && r.width < w * 0.6))) { if (r.left + r.right < w) i.left = Math.max(i.left, r.right); else i.right = Math.max(i.right, w - r.left); } else i.bottom = Math.max(i.bottom, h - r.top);
      }
      i.bottom = Math.min(i.bottom, h * 0.68);
      // On a phone held upright the board leaves what height there is to the words above it, and sits by the thumb.
      if (w <= 640 && !plain.peek() && app().phase.peek() === 'play') i.top = Math.max(i.top, Math.min(150, h - i.bottom - w * 1.06));
      // The turn's panel is a line taller or shorter from step to step. The picture must not zoom with every one of them.
      const phase = app().phase.peek();
      if (last && phase === 'play' && last.phase === phase && last.w === w && last.h === h && last.i.left === i.left && last.i.right === i.right && Math.abs(last.i.bottom - i.bottom) <= STEADY) return;
      last = { w, h, phase, i };
      app().stage.resize(w, h, i);
      app().reframe();
    };
    const sizes = new ResizeObserver(fit), kids = new MutationObserver(() => {
      for (const p of seen) if (!p.isConnected) { sizes.unobserve(p); seen.delete(p); fit(); }
      for (const p of el.querySelectorAll('[data-panel]')) if (!seen.has(p)) { seen.add(p); sizes.observe(p); }
    });
    kids.observe(el, { childList: true, subtree: true });
    for (const p of el.querySelectorAll('[data-panel]')) { seen.add(p); sizes.observe(p); }
    addEventListener('resize', fit);
    fit();
    return () => { sizes.disconnect(); kids.disconnect(); removeEventListener('resize', fit); };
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
      {(settings.value.stats || fps.value) && <Stats />}
      {open === 'menu' && <Menu />}{open === 'game' && <ThisGame />}{open === 'custom' && <Custom />}{open === 'worlds' && <Worlds />}{open === 'woods' && <WoodsSheet />}{open === 'settings' && <SettingsSheet />}
      {open === 'moves' && <Moves />}{open === 'watch' && <Watch />}{open === 'rules' && <Rules />}{open === 'end' && <EndGame />}{open === 'spare' && <Spare />}
      <Failure />
    </div>
  );
}
