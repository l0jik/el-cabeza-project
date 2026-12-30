/**
 * The sound of the game, for whoever plays it live: opens the browser's audio on the first
 * touch, keeps quiet when asked to, and spaces out what the rules report all at once.
 */
import { Desk, type Channel } from './desk';
import type { Ask } from './scores';
import { DEFAULT_LEVELS, type Levels, type Sounds } from './sounds';
import type { Voice } from './voice';

type Kind = 'glide' | 'roll' | null;
const now = (): number => performance.now();
/** Seconds the desk takes to fall silent and to come back. */
const HUSH = 0.07, WAKE = 0.25;

export class Engine implements Sounds {
  #ctx: AudioContext | null = null;
  #desk: Desk | null = null;
  #voice: Voice = { substance: 'wood' };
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

  /** `open` makes the context; only tests need another. */
  constructor(readonly open: () => AudioContext = () => new AudioContext({ latencyHint: 'interactive' })) {}

  unlock(): void {
    this.#touched = now();
    if (!this.#wanted) return;
    this.#start();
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
      const v = this.#voice;
      void this.#desk.voice(v, [['touching', v], ['moving', v, 2, 300, false], ['landing', v, 2, 1, true], ['crushing', v]]);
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

  setVoice(v: Voice): void { this.#voice = v; void this.#desk?.voice(v); }
  setLevels(l: Levels): void {
    this.#levels = { ...l };
    this.#desk?.levels(l);
    if (!this.#ctx) return;
    if (this.#wanted) this.#start(); else this.#stop();
    if (this.#on) void this.#desk!.background(this.#voice);
  }
  setNearness(n: number): void { this.#nearness = n; this.#desk?.nearness(n); }
  suspend(on: boolean): void {
    this.#away = on;
    if (!this.#ctx) return;
    if (this.#wanted) this.#start(); else this.#stop();
  }

  /** Nothing is made that nobody would hear: not while muted, hidden, or before the browser lets sound out. */
  #play(channel: Channel, sound: Ask, wait = 0): (() => void) | null {
    if (!this.#on || !this.#desk?.audible(channel)) return null;
    if (this.#ctx!.state !== 'running' && now() - this.#touched > 600) return null;
    return this.#desk.perform(sound, channel, wait);
  }

  lift(cubes: number, ms: number, slide: boolean): void {
    this.#move.cut?.();
    this.#move = { kind: slide ? 'glide' : 'roll', cut: this.#play('pieces', ['moving', this.#voice, cubes, ms, slide]), until: now() + ms + 400 };
  }
  land(cubes: number, area: number, drop: boolean): void {
    const { kind, cut, until } = this.#move, glided = kind === 'glide' && now() < until;
    cut?.();
    this.#move = { kind: null, cut: null, until: 0 };
    this.#landed = now();
    // What only slid has nothing to fall with: it comes to rest, and that is all.
    if (glided) return;
    // Just after a crush or a passage it lands in the thick of it.
    const after = now() - this.#struck < 60;
    this.#play('pieces', ['landing', this.#voice, cubes, area, drop, after ? 5 : 0], after ? 0.05 : 0);
  }
  crush(): void { this.#struck = now(); this.#play('pieces', ['crushing', this.#voice]); }
  through(): void { this.#struck = now(); this.#play('pieces', ['passage', this.#voice]); }
  select(): void { this.#play('pieces', ['touching', this.#voice]); }
  refuse(): void { this.#play('pieces', ['refusal', this.#voice]); }
  turn(): void { this.#play('interface', ['turnCue', this.#voice], this.#room(0.24)); }
  danger(): void { this.#play('interface', ['warning', this.#voice], this.#room(0.2)); }
  tick(on?: boolean): void { this.#play('interface', ['ticking', this.#voice, on]); }
  win(mine: boolean): void { this.#play('pieces', ['ending', this.#voice, mine], Math.max(this.#room(0.3), now() - this.#struck < 700 ? 0.55 : 0)); }

  /** A cue that comes with a landing waits until the landing has been heard. */
  #room(seconds: number): number { return Math.max(0, seconds - (now() - this.#landed) / 1000); }
}

export const engine = (): Sounds => new Engine();
