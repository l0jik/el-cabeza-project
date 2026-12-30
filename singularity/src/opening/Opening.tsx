/**
 * The first screen: the wooden set comes in and takes its places, then the ways into the game appear.
 * It has a canvas of its own, so that whichever world comes next can be built behind it, and both go when it is left.
 */
import '@fontsource/jost/latin-400.css';
import '@fontsource/jost/latin-500.css';
import '@fontsource/jost/latin-600.css';
import './opening.css';
import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { NoToneMapping, PCFShadowMap, WebGLRenderer } from 'three';
import { set, settings } from '../app/settings';
import { language, LANGUAGES, speak, t } from '../i18n';
import type { Tier } from '../scene/world';
import type { Mix } from './mix';
import { ARRIVED, opening, RESTS } from './scene';
import { OpeningSound } from './sound';

export type Way = 'continue' | 'classic' | 'nova' | 'learn' | 'world';
export interface Doors {
  tier: Tier; mix: Mix; still: boolean;
  /** A game was left unfinished. */
  unfinished: boolean;
  /** Everything has stopped moving: a good moment to get the world ready. */
  idle(): void;
  /** Makes the game ready behind this screen. */
  enter(way: Way): Promise<void>;
  /** This screen is gone. */
  left(): void;
}

/** Seconds until the name, and until the ways in; what a tap in between does to the clock; how long Nova is looked at. */
const NAMED = 4.2, READY = ARRIVED + 0.15, HURRY = 8, LOOK = 0.4;
/** Lying down, a phone has no room for the board between the names and the buttons. */
const FLAT = '(max-height: 520px) and (min-width: 560px)';
const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

class Player {
  readonly named = signal(false);
  readonly ready = signal(false);
  readonly drawn = signal(false);
  readonly mute = signal(false);
  readonly chosen = signal<Way | null>(null);
  /** The picture has faded; then the whole screen does. */
  readonly dark = signal(false);
  readonly gone = signal(false);
  readonly sound = new OpeningSound(() => settings.value.levels);
  #scene: ReturnType<typeof opening> | null = null;
  #renderer: WebGLRenderer | null = null;
  #began = Infinity;
  #last = 0;
  #hurried = false;
  #nova: { began: number; done: () => void } | null = null;
  #resized = true;
  #asked = false;
  #idle = false;
  #away = 0;
  #over = false;
  readonly #off = new AbortController();

  constructor(readonly root: HTMLElement, canvas: HTMLCanvasElement, readonly doors: Doors) {
    const { signal: until } = this.#off;
    try {
      this.#renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    } catch {
      // No picture here, but the names and the ways in are there all the same.
      this.#rest();
      return;
    }
    this.#renderer.shadowMap.enabled = true; this.#renderer.shadowMap.type = PCFShadowMap; this.#renderer.toneMapping = NoToneMapping;
    this.#renderer.debug.checkShaderErrors = import.meta.env.DEV;
    // Lost for good, what was painted on the card itself goes with it: the screen does without a picture.
    canvas.addEventListener('webglcontextlost', () => { if (!this.#over) { this.drawn.value = false; this.#scene = null; this.#rest(); this.#nova?.done(); } }, { signal: until });
    const sizes = new ResizeObserver(() => { this.#resized = true; this.#wake(); });
    for (const e of [root, ...root.querySelectorAll('h1, .ways')]) sizes.observe(e);
    until.addEventListener('abort', () => sizes.disconnect());
    document.addEventListener('visibilitychange', () => this.#look(!document.hidden), { signal: until });
    void this.#start();
  }

  async #start(): Promise<void> {
    const r = this.#renderer!, scene = (this.#scene = opening(r, this.doors.tier, this.doors.mix));
    this.#size();
    scene.at(0);
    // What Cabeza Nova will need is made ready with the rest: it must not stall when it is asked for.
    await Promise.all([this.sound.prepare(scene.cues, scene.later), this.sound.unlock(), r.compileAsync(scene.scene, scene.camera).catch(() => {}), Promise.race([document.fonts.ready, pause(800)])]);
    if (this.#over || !this.#scene) return;
    this.mute.value = !this.doors.still && this.sound.wanted && !this.sound.open;
    // The first picture is slow to draw. The clock starts once it is really there, or the beginning would be missed.
    this.#size();
    r.render(scene.scene, scene.camera);
    { const gl = r.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); }
    await new Promise((next) => requestAnimationFrame(next));
    if (this.#over || !this.#scene) return;
    this.#began = this.#last = performance.now();
    if (this.doors.still) { this.#began -= 60_000; this.#rest(); } else this.sound.play('arrival', 0);
    if (document.hidden) this.#look(false);
    this.#wake();
  }

  /** All that comes with time is there. */
  #rest(): void { this.named.value = this.ready.value = true; if (!this.#idle) { this.#idle = true; setTimeout(() => { if (!this.chosen.peek()) this.doors.idle(); }, 900); } }

  #size(): void {
    this.#resized = false;
    const { root } = this, w = root.clientWidth, h = root.clientHeight, camera = this.#scene!.camera, ways = root.querySelector<HTMLElement>('.ways')!, name = root.querySelector<HTMLElement>('h1')!;
    this.#renderer!.setPixelRatio(Math.min(devicePixelRatio || 1, { low: 1.25, mid: 1.75, high: 2 }[this.doors.tier]));
    this.#renderer!.setSize(w, h, false);
    // The board keeps clear of the name above it and the buttons below; its floor runs on behind them.
    const flat = matchMedia(FLAT).matches, left = flat ? ways.offsetWidth + 24 : 0, top = flat ? 0 : name.offsetTop + name.offsetHeight + 10, free = Math.max(120, flat ? h : ways.offsetTop - top);
    camera.aspect = (w - left) / free;
    camera.setViewOffset(w - left, free, -left, -top, w, h);
    this.#scene!.fit(camera.aspect);
  }

  #wake(): void { if (!this.#asked && !this.#over && this.#began !== Infinity) { this.#asked = true; requestAnimationFrame(this.#frame); } }
  #frame = (now: number): void => {
    this.#asked = false;
    if (this.#over || !this.#scene || this.#away) return;
    if (this.#hurried && !this.ready.peek()) this.#began -= Math.max(0, now - this.#last) * (HURRY - 1);
    this.#last = now;
    const at = Math.max(0, now - this.#began) / 1000, nova = this.#nova ? Math.max(0, now - this.#nova.began) / 1000 : null;
    if (this.#resized) this.#size();
    this.#scene.at(at, nova);
    this.#renderer!.render(this.#scene.scene, this.#scene.camera);
    this.drawn.value = true;
    if (at > NAMED) this.named.value = true;
    if (at > READY && !this.ready.peek()) { this.#rest(); if (this.#hurried) this.sound.play('arrival', at); }
    if (nova !== null && nova > this.#scene.novaEnds + LOOK) this.#nova!.done();
    // Once everything stands still there is nothing to draw.
    if (at < RESTS || (nova !== null && nova < this.#scene.novaEnds + LOOK)) this.#wake();
  };

  /** Out of sight the picture stands still, and so must the sound. */
  #look(on: boolean): void {
    const now = performance.now();
    if (!on) { if (!this.#away) { this.#away = now; this.sound.stop(); } return; }
    if (!this.#away) return;
    const gone = now - this.#away;
    this.#away = 0;
    this.#began += gone; this.#last += gone; if (this.#nova) this.#nova.began += gone;
    this.#wake();
    if (this.doors.still || this.chosen.peek() || this.#began === Infinity) return;
    // After a call, say, a phone may want to be asked again.
    void this.sound.unlock().then((open) => {
      if (this.#over || this.#away || this.chosen.peek()) return;
      if (open) this.sound.play('arrival', (performance.now() - this.#began) / 1000); else this.mute.value = this.sound.wanted;
    });
  }

  /** A tap on nothing chooses nothing, but nobody has to wait. */
  hurry(): void {
    if (this.#began === Infinity || this.ready.peek() || this.#hurried) return;
    this.#hurried = true;
    this.sound.stop();
  }

  /** From the beginning, now that there may be sound. */
  async again(): Promise<void> {
    if (!(await this.sound.unlock(2000)) || this.chosen.peek() || !this.#scene) return;
    this.mute.value = false;
    this.#hurried = false;
    this.sound.stop();
    this.named.value = this.ready.value = false;
    this.#began = this.#last = performance.now();
    this.sound.play('arrival', 0);
    this.#wake();
  }

  async choose(way: Way): Promise<void> {
    if (this.chosen.peek()) return;
    this.chosen.value = way;
    this.mute.value = false;
    if (way === 'nova' && this.#scene && !this.doors.still) {
      void this.sound.unlock(2000).then((open) => { if (open && this.#nova && !this.dark.peek()) this.sound.play('nova', (performance.now() - this.#nova.began) / 1000); });
      await new Promise<void>((done) => { this.#nova = { began: performance.now(), done }; this.#wake(); });
    }
    this.dark.value = true;
    this.sound.stop(0.9);
    await pause(360);
    await this.doors.enter(way);
    this.gone.value = true;
    await pause(560);
    this.dispose();
    this.doors.left();
  }

  dispose(): void {
    if (this.#over) return;
    this.#over = true;
    this.#off.abort();
    this.sound.close();
    this.#scene?.dispose(); this.#scene = null;
    // A page may have only so many pictures open, and a phone only so much memory.
    this.#renderer?.dispose(); this.#renderer?.forceContextLoss();
  }
}

/** Names of the languages, short. */
const SHORT = { en: 'EN', es: 'ES', vi: 'VI' } as const;
const player = signal<Player | null>(null);

export function Opening(doors: Doors) {
  const root = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null), p = player.value, chosen = p?.chosen.value ?? null, ready = !!p?.ready.value && !chosen;
  useEffect(() => {
    const made = (player.value = new Player(root.current!, canvas.current!, doors));
    if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) Object.assign(window, { opening: made });
    const key = (e: KeyboardEvent) => { if (!['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key) && !(e.target as Element).closest?.('button')) made.hurry(); };
    addEventListener('keydown', key);
    return () => { removeEventListener('keydown', key); made.dispose(); player.value = null; };
  }, []);
  const way = (id: Way, name: string, text?: string) => <button type="button" class={text ? 'game' : 'link'} data-way={id} onClick={() => void p?.choose(id)}>{name}{text && <small>{text}</small>}</button>;
  return (
    <main ref={root} class={`opening ${p?.drawn.value ? 'drawn' : ''} ${p?.named.value ? 'named' : ''} ${ready ? 'ready' : ''} ${chosen === 'nova' ? 'nova' : ''} ${p?.dark.value ? 'dark' : ''} ${p?.gone.value ? 'gone' : ''}`} onClick={(e) => { if (!(e.target as Element).closest('button')) p?.hurry(); }}>
      <canvas ref={canvas} aria-hidden="true" />
      <h1 aria-label={chosen === 'nova' ? 'Cabeza Nova' : 'El Cabeza'}><span aria-hidden="true">El Cabeza</span><span aria-hidden="true">Cabeza Nova</span></h1>
      <div class="ways" inert={!ready}>
        <nav aria-label={t('Start')}>
          {doors.unfinished && way('continue', t('Continue'), t('Your game is as you left it.'))}
          {way('classic', 'El Cabeza', t('The classic game'))}
          {way('nova', 'Cabeza Nova', t('New pieces, new rules'))}
          {way('learn', t('How to play'))}
          {way('world', t('Choose a world'))}
        </nav>
        <div class="tongues" role="group" aria-label={t('Language')}>
          {LANGUAGES.map((l) => <button type="button" key={l.id} lang={l.id} aria-label={l.name} aria-pressed={language.value === l.id} onClick={() => { set({ language: l.id }); void speak(l.id); }}>{SHORT[l.id]}</button>)}
        </div>
      </div>
      {p?.mute.value && !chosen && <button type="button" class="hear" onClick={() => void p.again()}>{t('Play with sound')}</button>}
    </main>
  );
}
