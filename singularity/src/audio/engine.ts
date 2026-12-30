/**
 * The sound of the game, for whoever plays it live: opens the browser's audio on the first
 * touch, keeps quiet when asked to, and spaces out what the rules report all at once.
 */
import { Desk, type Channel } from './desk';
import type { Recorded } from './bench';
import { Jukebox } from './music';
import type { Cue, Weight } from './recorded';
import { heavier, LOUD, type Ask } from './scores';
import { DEFAULT_LEVELS, type Levels, type Sounds } from './sounds';
import type { Timbre, Voice } from './voice';

type Kind = 'glide' | 'roll' | null;
const now = (): number => performance.now();
/** Seconds the desk takes to fall silent and to come back. */
const HUSH = 0.07, WAKE = 0.25;
/** How loud each cue is when it is a recording: as loud as the made one. */
export const AS_LOUD: Record<Cue, number> = { ...LOUD, lose: LOUD.win - 4 };

export class Engine implements Sounds {
  #ctx: AudioContext | null = null;
  #desk: Desk | null = null;
  #voice: Voice = { substance: 'wood' };
  /** The part of it that a worker can be told. */
  #tone: Timbre = { substance: 'wood' };
  #options: Readonly<Record<string, string>> = {};
  #alive = true;
  #tension = 0;
  #levels: Levels = DEFAULT_LEVELS;
  #nearness = 0.5;
  #away = false;
  /** Running, as far as this engine is concerned; the browser follows in its own time. */
  #on = false;
  #sleep: ReturnType<typeof setTimeout> | undefined;
  #broken = false;
  #touched = -1e9;
  /** The move being heard, and when the last heavy thing happened. */
  #move: { kind: Kind; cut: (() => void) | null; until: number } = { kind: null, cut: null, until: 0 };
  #struck = -1e9;
  #landed = -1e9;
  readonly music = new Jukebox((sounding) => this.#desk?.under(sounding ? this.#voice.music?.under ?? 0.6 : 1));

  /** `open` makes the context; only tests need another. */
  constructor(readonly open: () => AudioContext = () => new AudioContext({ latencyHint: 'interactive' })) {}

  unlock(): void {
    this.#touched = now();
    if (!this.#wanted) return;
    this.#start();
    this.music.touch();
  }
  get #wanted(): boolean { return !this.#away && !this.#broken && this.#levels.all > 0; }

  #start(): void {
    if (!this.#ctx) {
      if (this.#touched < 0) return;
      try { this.#ctx = this.open(); } catch { this.#broken = true; return; }
      this.#desk = new Desk(this.#ctx);
      this.#desk.levels(this.#levels, true); this.#desk.nearness(this.#nearness, true);
      this.#desk.gate(true, 0.01);
      this.#on = true;
      const v = this.#voice, t = this.#tone;
      this.#desk.prepare(this.#alive, this.#options); this.#desk.tension(this.#tension);
      this.music.attach(this.#ctx, this.#desk.music);
      void this.#desk.voice(v, [['touching', t], ['moving', t, 2, 300, false], ['landing', t, 2, 1, true], ['crushing', t]]);
      // Some phones only open up once something has been played from within the touch.
      const s = this.#ctx.createBufferSource(); s.buffer = this.#ctx.createBuffer(1, 1, this.#ctx.sampleRate); s.connect(this.#ctx.destination); s.start();
    } else if (!this.#on) {
      clearTimeout(this.#sleep);
      this.#on = true;
      this.#desk!.gate(true, WAKE);
      this.#desk!.bed?.run(true);
      void this.#desk!.background(this.#voice);
    }
    if (this.#ctx.state !== 'running') this.#ctx.resume().catch(() => { /* not without a touch; the next one tries again */ });
  }
  #stop(): void {
    if (!this.#on) return;
    this.#on = false;
    this.#desk!.gate(false, HUSH);
    this.#desk!.bed?.run(false);
    clearTimeout(this.#sleep);
    this.#sleep = setTimeout(() => { if (!this.#on) void this.#ctx!.suspend().catch(() => { /* already closed */ }); }, HUSH * 1000 + 60);
  }

  setVoice(v: Voice): void {
    const { substance, pitch, roll, figure, manner, hushed } = v;
    this.#voice = v;
    this.#tone = { substance, ...(pitch === undefined ? {} : { pitch }), ...(roll === undefined ? {} : { roll }), ...(figure ? { figure } : {}), ...(manner ? { manner } : {}), ...(hushed ? { hushed } : {}) };
    this.music.set(v.music ?? null);
    void this.#desk?.voice(v);
  }
  setAlive(on: boolean, again = false): void {
    if (on === this.#alive) return;
    const seconds = again ? 0.7 : 3;
    this.#alive = on; this.#desk?.alive(on, this.#voice, seconds); this.music.alive(on, seconds);
  }
  setTension(n: number): void { this.#tension = n; this.#desk?.tension(n); }
  setOptions(o: Readonly<Record<string, string>>): void { this.#options = o; this.#desk?.options(o, this.#voice); }
  setLevels(l: Levels): void {
    this.#levels = { ...l };
    this.#desk?.levels(l);
    this.#silence();
    if (!this.#ctx) return;
    if (this.#wanted) this.#start(); else this.#stop();
    if (this.#on) { void this.#desk!.background(this.#voice, 1); void this.#desk!.equip(this.#voice); }
  }
  setNearness(n: number): void { this.#nearness = n; this.#desk?.nearness(n); }
  suspend(on: boolean): void {
    this.#away = on;
    this.#silence();
    if (!this.#ctx) return;
    if (this.#wanted) this.#start(); else this.#stop();
  }

  #silence(): void { this.music.audible(this.#wanted && this.#levels.music > 0); }

  /** Nothing is made that nobody would hear: not while muted, hidden, or before the browser lets sound out. */
  #play(channel: Channel, sound: Ask | Recorded, wait = 0): (() => void) | null {
    if (!this.#on || !this.#desk?.audible(channel)) return null;
    if (this.#ctx!.state !== 'running' && now() - this.#touched > 600) return null;
    return this.#desk.perform(sound, channel, wait);
  }

  /** The world's own recording of a cue, or else the made sound. */
  #cue(channel: Channel, cue: Cue, made: Ask, w: Partial<Weight> = {}, wait = 0, ease = 0): (() => void) | null {
    const { kit } = this.#voice, state = this.#desk?.cutting, weight = { cubes: 1, area: 1, ms: 300, ...w };
    if (!kit || state === 'lost' || state === 'none') return this.#play(channel, made, wait);
    const strikes = kit.cue(cue, { ...weight, cubes: Math.min(8, Math.max(1, Math.round(weight.cubes))) }, Math.random);
    if (!strikes || strikes.some((s) => this.#desk?.missing.has(s.clip))) return this.#play(channel, made, wait);
    // Still on its way, or silent on purpose.
    if (state !== 'ready' || !strikes.length) return null;
    return this.#play(channel, { strikes, loud: AS_LOUD[cue] + (w.cubes ? heavier(weight.cubes) : 0) - (kit.ease ?? 0) - ease }, wait);
  }

  lift(cubes: number, ms: number, slide: boolean): void {
    this.hush();
    this.#move.cut?.();
    this.#move = { kind: slide ? 'glide' : 'roll', cut: this.#cue('pieces', slide ? 'slide' : 'roll', ['moving', this.#tone, cubes, ms, slide], { cubes, ms }), until: now() + ms + 400 };
  }
  shove(cubes: number, ms: number): void { this.#cue('pieces', 'slide', ['moving', this.#tone, cubes, ms, true], { cubes, ms }); }
  land(cubes: number, area: number, drop: boolean): void {
    const { kind, cut, until } = this.#move, glided = kind === 'glide' && now() < until;
    cut?.();
    this.#move = { kind: null, cut: null, until: 0 };
    this.#landed = now();
    // What only slid has nothing to fall with: it comes to rest, and that is all.
    if (glided) return;
    // Just after a crush or a passage it lands in the thick of it.
    const after = now() - this.#struck < 60, ease = after ? 5 : 0;
    this.#cue('pieces', drop ? 'land' : 'seat', ['landing', this.#tone, cubes, area, drop, ease], { cubes, area }, after ? 0.05 : 0, ease);
  }
  crush(): void { this.#struck = now(); this.#cue('pieces', 'crush', ['crushing', this.#tone]); }
  through(): void { this.#struck = now(); this.#cue('pieces', 'through', ['passage', this.#tone]); }
  select(cubes = 1): void { this.#cue('pieces', 'select', ['touching', this.#tone], { area: cubes }); }
  drop(cubes = 1): void { this.#cue('pieces', 'drop', ['touching', this.#tone, true], { area: cubes }); }
  /** Where only the pieces are to be heard, the game itself says nothing. */
  get #mum(): boolean { return !!this.#voice.subdued; }
  refuse(): void { if (!this.#mum) this.#cue('pieces', 'refuse', ['refusal', this.#tone]); }
  turn(): void { if (!this.#mum) this.#cue('interface', 'turn', ['turnCue', this.#tone], {}, this.#room(0.24)); }
  danger(): void { if (!this.#mum) this.#play('interface', ['warning', this.#tone], this.#room(0.2)); }
  tick(on?: boolean): void { if (!this.#mum) this.#play('interface', ['ticking', this.#tone, on]); }
  /** The last game's music, for as long as it is played. */
  #ending: (() => void) | null = null;
  hush(): void { this.#ending?.(); this.#ending = null; }
  win(mine: boolean): void { this.hush(); if (!this.#mum) this.#ending = this.#cue('pieces', mine ? 'win' : 'lose', ['ending', this.#tone, mine], {}, Math.max(this.#room(0.3), now() - this.#struck < 700 ? 0.55 : 0)); }

  /** A cue that comes with a landing waits until the landing has been heard. */
  #room(seconds: number): number { return Math.max(0, seconds - (now() - this.#landed) / 1000); }
}

export const engine = (): Sounds => new Engine();
