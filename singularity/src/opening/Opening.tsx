/**
 * The first screen: the emblem and the name, until it is pressed. Then the wooden set comes in and takes its places, and the ways into the game appear.
 * It has a canvas of its own, so that whichever world comes next can be built behind it, and both go when it is left.
 */
import '@fontsource/cinzel/latin-600.css';
import '@fontsource/jost/latin-400.css';
import '@fontsource/jost/latin-500.css';
import '@fontsource/jost/latin-600.css';
import './opening.css';
import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { NoToneMapping, PCFShadowMap, WebGLRenderer } from 'three';
import { hushed, set, settings } from '../app/settings';
import { DEFAULT_LEVELS } from '../audio/sounds';
import { Icon } from '../ui/icons';
import { language, LANGUAGES, speak, t } from '../i18n';
import type { Tier } from '../scene/world';
import type { Mix } from './mix';
import emblem from './emblem.webp';
import { ARRIVED, opening, RESTS } from './scene';
import { OpeningSound } from './sound';

export type Game = 'classic' | 'nova';
export type Way = 'continue' | 'learn' | Game;
export interface Doors {
  tier: Tier; mix: Mix; still: boolean;
  /** Come back to from a game: the set stands there already, and nothing is played or waited for. */
  again: boolean;
  /** A game was left unfinished. */
  unfinished: boolean;
  /** Everything has stopped moving, or a game was picked: a good moment to get its place ready. */
  idle(picked: Game | null): void;
  /** Where the game will be played, as things are. */
  world: string;
  /** Makes the game ready behind this screen; `elsewhere` opens on the choice of worlds. */
  enter(way: Way, elsewhere: boolean): Promise<void>;
  /** This screen is gone. */
  left(): void;
}

/** Seconds until the name, and until the ways in; what a tap in between does to the clock; how long Nova is looked at before anything else is begun. */
const NAMED = 4.2, READY = ARRIVED + 0.15, HURRY = 8, LOOK = 0.4;
/** Lying down, a phone has no room for the board between the names and the buttons. */
const FLAT = '(max-height: 520px) and (min-width: 560px)';
const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

class Player {
  readonly named = signal(false);
  readonly ready = signal(false);
  readonly drawn = signal(false);
  /** The emblem is up, and everything waits to be pressed; a browser lets no sound out before that anyway. */
  readonly waiting = signal(true);
  /** Pressed, but not everything is ready yet. */
  readonly pressed = signal(false);
  /** The emblem has faded, and is taken away. */
  readonly bare = signal(false);
  /** The game picked, while there is still a world to choose. */
  readonly picked = signal<Game | null>(null);
  /** The way out of here. */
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
  #nova: number | null = null;
  #begin: (() => void) | null = null;
  readonly #pressing = new Promise<void>((next) => { this.#begin = next; });
  #resized = true;
  #asked = false;
  #idle = false;
  #away = 0;
  #over = false;
  readonly #off = new AbortController();

  constructor(readonly root: HTMLElement, canvas: HTMLCanvasElement, readonly doors: Doors) {
    const { signal: until } = this.#off;
    if (doors.again) { this.waiting.value = false; this.bare.value = true; this.#begin!(); this.#begin = null; }
    try {
      this.#renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    } catch {
      // No picture here, but the names and the ways in are there all the same.
      void this.sound.prepare([], []);
      this.#listen(until);
      void this.#pressing.then(() => this.#bare());
      return;
    }
    this.#renderer.shadowMap.enabled = true; this.#renderer.shadowMap.type = PCFShadowMap; this.#renderer.toneMapping = NoToneMapping;
    this.#renderer.debug.checkShaderErrors = import.meta.env.DEV;
    // Lost for good, what was painted on the card itself goes with it: the screen does without a picture.
    canvas.addEventListener('webglcontextlost', () => { if (!this.#over) { this.drawn.value = false; this.#scene = null; if (!this.waiting.peek()) this.#rest(); } }, { signal: until });
    const sizes = new ResizeObserver(() => { this.#resized = true; this.#wake(); });
    for (const e of [root, ...root.querySelectorAll('h1, .ways')]) sizes.observe(e);
    until.addEventListener('abort', () => sizes.disconnect());
    this.#listen(until);
    void this.#start();
  }
  #listen(until: AbortSignal): void {
    document.addEventListener('visibilitychange', () => this.#look(!document.hidden), { signal: until });
    // Where the browser would not let sound out by itself, the next touch does; the loudspeaker answers for itself.
    for (const e of ['pointerup', 'keydown']) addEventListener(e, (x) => { if (this.#begun && this.sound.wanted && !this.sound.open && !(x.target as Element).closest?.('.speaker')) void this.#hear(); }, { signal: until, capture: true });
  }
  get #begun(): boolean { return this.#began !== Infinity; }
  /** Without a picture: everything is there at once, and the quiet music. */
  #bare(): void { if (this.#over) return; this.#lift(); this.#began = performance.now() - 60_000; this.#rest(); void this.#hear(); }

  async #start(): Promise<void> {
    const r = this.#renderer!, scene = (this.#scene = opening(r, this.doors.tier, this.doors.mix));
    this.#size();
    scene.at(0);
    // What Cabeza Nova will need is made ready with the rest: it must not stall when it is asked for.
    await Promise.all([this.sound.prepare(scene.cues, scene.later), this.sound.unlock(), r.compileAsync(scene.scene, scene.camera).catch(() => {}), Promise.race([document.fonts.ready, pause(800)])]);
    if (this.#over) return;
    if (!this.#scene) { await this.#pressing; this.#bare(); return; }
    // The first picture is slow to draw. The clock starts once it is really there, or the beginning would be missed.
    this.#size();
    r.render(scene.scene, scene.camera);
    { const gl = r.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); }
    await new Promise((next) => requestAnimationFrame(next));
    if (this.#over) return;
    // The picture is ready, under the emblem.
    this.drawn.value = true;
    await this.#pressing;
    if (this.#over) return;
    if (!this.#scene) { this.#bare(); return; }
    this.#lift();
    this.#began = this.#last = performance.now();
    if (this.doors.still || this.doors.again) { this.#began -= 60_000; this.#rest(); void this.#hear(); } else if (!hushed.peek()) this.sound.play('arrival', 0);
    if (document.hidden) this.#look(false);
    this.#wake();
  }

  /** The emblem goes. */
  #lift(): void { this.waiting.value = false; setTimeout(() => { this.bare.value = true; }, 1000); }

  /** All that comes with time is there. */
  #rest(): void { this.named.value = this.ready.value = true; if (!this.#idle) { this.#idle = true; setTimeout(() => { if (!this.chosen.peek()) this.doors.idle(this.picked.peek()); }, 900); } }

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
    const at = Math.max(0, now - this.#began) / 1000, nova = this.#nova === null ? null : Math.max(0, now - this.#nova) / 1000;
    if (this.#resized) this.#size();
    this.#scene.at(at, nova);
    this.#renderer!.render(this.#scene.scene, this.#scene.camera);
    this.drawn.value = true;
    if (at > NAMED) this.named.value = true;
    if (at > READY && !this.ready.peek()) { this.#rest(); if (this.#hurried && !hushed.peek()) this.sound.play('arrival', at); }
    // A good moment for the world, if it was not made while there was nothing to see here.
    if (nova !== null && nova > this.#scene.novaEnds + LOOK) this.doors.idle('nova');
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
    this.#began += gone; this.#last += gone; if (this.#nova !== null) this.#nova += gone;
    this.#wake();
    void this.#hear();
  }

  /** Sound from wherever everything is by now. */
  async #hear(): Promise<void> {
    if (!(await this.sound.unlock(2000)) || this.#over || this.#away || this.dark.peek() || this.chosen.peek() || hushed.peek() || this.#began === Infinity) return;
    this.sound.stop();
    const now = performance.now();
    // Where nothing moves, only the quiet part is played.
    if (this.picked.peek() === 'nova') this.sound.play('nova', this.#nova === null ? 60 : (now - this.#nova) / 1000);
    else this.sound.play('arrival', (now - this.#began) / 1000);
  }

  /** The loudspeaker in the corner. What it silences stays silent in the game, for this visit. */
  toggle(): void {
    if (!hushed.peek() && this.sound.wanted && (this.sound.open || !this.#begun)) { hushed.value = true; this.sound.stop(); } else {
      hushed.value = false;
      if (!this.sound.wanted) set({ levels: { ...settings.value.levels, all: DEFAULT_LEVELS.all } });
      void this.sound.unlock(); void this.#hear();
    }
  }

  /** A tap on nothing chooses nothing, but nobody has to wait. The very first one starts it all, and lets the sound in. */
  hurry(): void {
    if (this.#begin) { const go = this.#begin; this.#begin = null; this.pressed.value = true; void this.sound.unlock(1500).then(go, go); return; }
    if (this.#began === Infinity || this.ready.peek() || this.#hurried) return;
    this.#hurried = true;
    // The music plays on until it is joined further along.
    this.sound.still();
  }

  /** The game is picked; Cabeza Nova shows what is new in it. */
  pick(game: Game): void {
    if (this.chosen.peek() || this.picked.peek()) return;
    this.picked.value = game;
    if (game === 'classic') this.doors.idle(game);
    if (game === 'classic') return;
    if (!this.#scene || this.doors.still) { void this.#hear(); return; }
    this.#nova = performance.now();
    void this.sound.unlock(2000).then((open) => { if (open && this.#nova !== null && !this.dark.peek() && !hushed.peek()) this.sound.play('nova', (performance.now() - this.#nova) / 1000); });
    this.#wake();
  }
  /** Back to the choice of games, on the board they both begin with. */
  async back(): Promise<void> {
    if (this.chosen.peek() || !this.picked.peek() || this.dark.peek()) return;
    if (this.#nova !== null) {
      this.dark.value = true;
      this.sound.stop(0.3);
      await pause(360);
      this.#nova = null;
      if (this.#over) return;
      if (this.#scene) { this.#scene.at(RESTS); this.#renderer!.render(this.#scene.scene, this.#scene.camera); }
      this.#began = Math.min(this.#began, performance.now() - RESTS * 1000);
      this.dark.value = false;
    }
    const nova = this.picked.peek() === 'nova';
    this.picked.value = null;
    if (nova) void this.#hear();
  }

  async leave(way: Way, elsewhere = false): Promise<void> {
    if (this.chosen.peek()) return;
    this.chosen.value = way;
    this.dark.value = true;
    this.sound.end(this.picked.peek() === 'nova' ? 'nova' : 'arrival');
    await pause(360);
    await this.doors.enter(way, elsewhere);
    this.gone.value = true;
    await pause(560);
    this.dispose();
    this.doors.left();
  }

  dispose(): void {
    if (this.#over) return;
    this.#over = true;
    this.#begin?.();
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
  const root = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null), ways = useRef<HTMLDivElement>(null), first = useRef<HTMLButtonElement>(null);
  const p = player.value, chosen = p?.chosen.value ?? null, picked = p?.picked.value ?? null, ready = !!p?.ready.value && !chosen, nova = picked === 'nova', quiet = hushed.value || settings.value.levels.all === 0;
  useEffect(() => {
    const made = (player.value = new Player(root.current!, canvas.current!, doors));
    if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) Object.assign(window, { opening: made });
    const key = (e: KeyboardEvent) => { if (!['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key) && !(e.target as Element).closest?.('button')) made.hurry(); };
    addEventListener('keydown', key);
    return () => { removeEventListener('keydown', key); made.dispose(); player.value = null; };
  }, []);
  // The keyboard goes along to the next question.
  useEffect(() => { if (picked) first.current?.focus({ preventScroll: true }); }, [picked]);
  // There is less to choose from the second time. The board must not move for that.
  const hold = () => { ways.current!.style.minHeight = `${ways.current!.offsetHeight}px`; };
  const door = (id: string, name: string, text: string | null, go: () => void, ref?: typeof first) => <button key={id} ref={ref} type="button" class={text === null ? 'link' : 'game'} data-way={id} onClick={go}>{name}{text !== null && <small>{text}</small>}</button>;
  return (
    <main ref={root} class={`opening ${p?.drawn.value ? 'drawn' : ''} ${p?.named.value ? 'named' : ''} ${ready ? 'ready' : ''} ${nova ? 'nova' : ''} ${p?.dark.value ? 'dark' : ''} ${p?.gone.value ? 'gone' : ''}`} onClick={(e) => { if (!(e.target as Element).closest('button')) p?.hurry(); }}>
      <canvas ref={canvas} aria-hidden="true" />
      <h1 aria-label={nova ? 'Cabeza Nova' : 'El Cabeza'}><span aria-hidden="true">El Cabeza</span><span aria-hidden="true">Cabeza Nova</span></h1>
      <div class="ways" ref={ways} inert={!ready}>
        {picked ? <nav key="where" aria-label={t('World')}>
          {door('play', t('Play'), nova ? t('New pieces, new rules') : t('The classic game'), () => void p?.leave(picked), first)}
          {door('world', t('Choose a world'), t(doors.world), () => void p?.leave(picked, true))}
          {door('back', t('Back'), null, () => void p?.back())}
        </nav> : <nav key="what" aria-label={t('Start')}>
          {doors.unfinished && door('continue', t('Continue'), t('Your game is as you left it.'), () => void p?.leave('continue'))}
          {door('classic', 'El Cabeza', t('The classic game'), () => { hold(); p?.pick('classic'); })}
          {door('nova', 'Cabeza Nova', t('New pieces, new rules'), () => { hold(); p?.pick('nova'); })}
          {door('learn', t('How to play'), null, () => void p?.leave('learn'))}
        </nav>}
        <div class="tongues" role="group" aria-label={t('Language')}>
          {LANGUAGES.map((l) => <button type="button" key={l.id} lang={l.id} aria-label={l.name} aria-pressed={language.value === l.id} onClick={() => { set({ language: l.id }); void speak(l.id); }}>{SHORT[l.id]}</button>)}
        </div>
      </div>
      {!doors.again && !p?.bare.value && <button type="button" class={`begin ${p?.waiting.value === false ? 'gone' : p?.pressed.value ? 'pressed' : ''}`} aria-label={`El Cabeza. ${t('Press to start')}`} onClick={() => p?.hurry()}>
        <img src={emblem} width={1000} height={850} alt="" /><b>El Cabeza</b><span>{t('Press to start')}</span>
      </button>}
      {!chosen && <button type="button" class="speaker" aria-label={t('Sound')} aria-pressed={!quiet} onClick={() => p?.toggle()}><Icon name={quiet ? 'mute' : 'sound'} size={22} /></button>}
    </main>
  );
}
