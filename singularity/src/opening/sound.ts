/** Plays what the opening says will be heard, in time with it: the game's own wood, made ahead in its worker, and the music under it all. */
import { effect } from '@preact/signals';
import { hushed } from '../app/settings';
import { Workshop, type Samples } from '../audio/bench';
import type { Levels } from '../audio/sounds';
import { DEFAULT_LEVELS } from '../audio/sounds';
import crescendo from './crescendo.mp3';
import nova from './nova.mp3';
import novaout from './novaout.mp3';
import novarest from './novarest.mp3';
import out from './out.mp3';
import rest from './rest.mp3';
import type { Cue } from './scene';

const RATE = 48000;
/** The wood is far off and dry: soft, without its brightness, and over as soon as it is struck. */
const WOOD = 0.2, DULL = { board: 1500, floor: 480 }, HOLD = 0.07, FADE = 0.045;
/** The wood is what there is to hear while it moves; the music comes in under it, and more so where Cabeza Nova shows what is new. */
const OVER = { arrival: 1.4, nova: 1.8 }, SWELL = { arrival: 0.5, nova: 0.22 };
interface Part { at: number; data: Samples }
type When = 'arrival' | 'nova';
/** Each game's music: how it comes in; what then goes round, quietly, for as long as the screen is up, so that it never falls silent; and how it closes when the game is entered. */
const SCORE = { arrival: { swell: crescendo, rest, out }, nova: { swell: nova, rest: novarest, out: novaout } } as const;
type Tune = 'swell' | 'rest' | 'out';
/** When the quiet part begins to come up under the swell, and how long it takes; on its own it is there sooner. What goes round is ROUND long, and its files hold EDGE more of the same on either side: some browsers put a moment of nothing before it. */
const UNDER = { arrival: 7.5, nova: 2.2 }, RISE = 5, SOON = 1.6, EDGE = 0.5, ROUND = 32;
interface Playing { of: string; source: AudioBufferSourceNode; gain: GainNode }
interface Made { cue: Cue; parts: Part[]; when: When }

export class OpeningSound {
  readonly #shop = new Workshop();
  #ctx: AudioContext | null = null;
  #wood: GainNode | null = null;
  #made: Made[] = [];
  #playing: AudioBufferSourceNode[] = [];
  readonly #tunes = new Map<string, AudioBuffer>();
  #music: Playing[] = [];
  /** The last phrase, which is still heard when this screen has gone. */
  #last: Playing | null = null;
  #closed = false;
  /** When each part of the scene began, on the audio clock, while it plays. */
  readonly #zero: Record<When, number | null> = { arrival: null, nova: null };

  constructor(readonly levels: () => Levels) {}

  /** Makes every sound of a scene. Resolves when they are there, or after `most` ms if that is sooner; the rest join in as they come. */
  prepare(arrival: readonly Cue[], nova: readonly Cue[], most = 1200): Promise<void> {
    this.#made = [...arrival.map((cue) => ({ cue, parts: [], when: 'arrival' as const })), ...nova.map((cue) => ({ cue, parts: [], when: 'nova' as const }))];
    const all = this.#made.filter((m) => m.when === 'arrival').map((m) => new Promise<void>((resolve) => this.#make(m, resolve)));
    for (const m of this.#made) if (m.when === 'nova') this.#make(m);
    // What is heard first is there first; the rest follows while it plays.
    const swell = this.#fetch('arrival', 'swell');
    void swell.then(() => this.#fetch('arrival', 'rest')).then(() => Promise.all([this.#fetch('nova', 'swell'), this.#fetch('nova', 'rest'), this.#fetch('arrival', 'out'), this.#fetch('nova', 'out')]));
    return Promise.race([Promise.all([...all, swell]).then(() => {}), new Promise<void>((r) => setTimeout(r, most))]);
  }
  #fetch(when: When, tune: Tune): Promise<void> {
    return fetch(SCORE[when][tune]).then((r) => r.arrayBuffer()).then((a) => new OfflineAudioContext(2, 1, 44100).decodeAudioData(a)).then((b) => { this.#tunes.set(`${when} ${tune}`, b); this.#score(when); }).catch(() => { /* the wood does without */ });
  }
  #make(m: Made, there = (): void => {}): void {
    this.#shop.make({ sound: m.cue.ask, rate: RATE }, (r) => {
      if (!('note' in r)) return;
      const part = { at: r.at, data: r.note };
      m.parts.push(part);
      this.#lay(m, part);
      there();
    });
  }

  get wanted(): boolean { return this.levels().all > 0; }
  get open(): boolean { return this.#ctx?.state === 'running'; }
  /** Browsers let sound out only from within a touch; an app may from the start. */
  async unlock(most = 250): Promise<boolean> {
    if (!this.wanted) return false;
    try { this.#ctx ??= new AudioContext({ latencyHint: 'interactive' }); } catch { return false; }
    if (!this.#wood) { this.#wood = this.#ctx.createGain(); this.#wood.connect(this.#ctx.destination); }
    await Promise.race([this.#ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, most))]);
    return this.open;
  }

  /** From `t` seconds into a part of the scene; what is past stays silent. */
  play(when: When, t: number): void {
    if (!this.open || !Number.isFinite(t)) return;
    const { all, pieces } = this.levels();
    this.#wood!.gain.value = WOOD * OVER[when] * (all / DEFAULT_LEVELS.all) * pieces;
    this.#zero[when] = this.#ctx!.currentTime - t;
    for (const m of this.#made) if (m.when === when) for (const p of m.parts) this.#lay(m, p);
    // Joined at another place than it was at.
    this.#drop((m) => m.of.startsWith(when), 0.6);
    if (when === 'nova') this.#zero.arrival = null; else this.#zero.nova = null;
    this.#score(when);
  }
  /** What is playing, for whoever wants to know. */
  get heard(): string[] { return [...this.#music, ...(this.#last ? [this.#last] : [])].map((m) => m.of); }
  get #level(): number { const { all, music } = this.levels(); return (all / DEFAULT_LEVELS.all) * Math.min(1.4, music / DEFAULT_LEVELS.music); }
  /** The music of a part, from wherever the scene is by now, as far as it is there. */
  #score(when: When): void {
    const ctx = this.#ctx, zero = this.#zero[when];
    if (!ctx || zero === null || !this.#level) return;
    const t = ctx.currentTime - zero, swell = this.#tunes.get(`${when} swell`), rest = this.#tunes.get(`${when} rest`), has = (tune: Tune): boolean => this.#music.some((m) => m.of === `${when} ${tune}`);
    if (swell && t < swell.duration && !has('swell')) this.#music.push(this.#start(`${when} swell`, swell, ctx.currentTime, Math.max(0, t), t > 0.05 ? 0.4 : 0, SWELL[when]));
    if (rest && !has('rest')) {
      const from = Math.max(0, UNDER[when] - t), m = this.#start(`${when} rest`, rest, ctx.currentTime + from, EDGE, from || (swell && t < swell.duration) ? RISE : SOON);
      m.source.loop = true; m.source.loopStart = EDGE; m.source.loopEnd = EDGE + ROUND;
      this.#music.push(m);
    }
    // One game's music gives way to the other's, once there is something to give way to.
    if (this.#music.some((m) => m.of.startsWith(when))) this.#drop((m) => !m.of.startsWith(when), 1.2);
  }
  #drop(which: (m: Playing) => boolean, fade: number): void { this.#hush(this.#music.filter(which), fade); this.#music = this.#music.filter((m) => !which(m)); }
  #start(of: string, buffer: AudioBuffer, at: number, from: number, rise: number, share = 1): Playing {
    const ctx = this.#ctx!, level = this.#level * share, source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffer;
    source.connect(gain).connect(ctx.destination);
    // Also before it begins: it may be called off by then.
    gain.gain.value = rise ? 0 : level;
    gain.gain.setValueAtTime(rise ? 0 : level, at);
    if (rise) gain.gain.linearRampToValueAtTime(level, at + rise);
    source.start(at, from);
    return { of, source, gain };
  }
  #hush(which: readonly Playing[], fade: number): void {
    const now = this.#ctx?.currentTime ?? 0;
    for (const { source, gain } of which) {
      // From where it stands, also in the middle of coming in.
      gain.gain.cancelAndHoldAtTime?.(now); if (!gain.gain.cancelAndHoldAtTime) { const { value } = gain.gain; gain.gain.cancelScheduledValues(now); gain.gain.setValueAtTime(value, now); }
      gain.gain.setTargetAtTime(0, now, fade / 3);
      source.stop(now + fade * 2);
    }
  }
  #lay({ cue, when }: { cue: Cue; when: When }, part: Part): void {
    const ctx = this.#ctx, zero = this.#zero[when];
    if (!ctx || zero === null) return;
    const at = zero + cue.at + part.at;
    if (at < ctx.currentTime) return;
    const b = ctx.createBuffer(1, part.data.length, RATE), s = ctx.createBufferSource(), g = ctx.createGain(), side = ctx.createStereoPanner(), dull = ctx.createBiquadFilter(), loud = 10 ** (-cue.ease / 20);
    b.copyToChannel(part.data, 0);
    s.buffer = b; side.pan.value = cue.pan;
    dull.type = 'lowpass'; dull.frequency.value = DULL[cue.on]; dull.Q.value = -3;
    g.gain.setValueAtTime(loud, at);
    // A knock does not ring on. What moves is heard for as long as it moves.
    if (cue.ask[0] === 'landing') g.gain.setTargetAtTime(0, at + HOLD, FADE);
    s.connect(dull).connect(g).connect(side).connect(this.#wood!);
    s.start(at);
    this.#playing.push(s);
  }

  /** What was to come of the wood does not. */
  still(): void {
    this.#zero.arrival = this.#zero.nova = null;
    for (const s of this.#playing) { try { s.stop(); } catch { /* over already */ } }
    this.#playing = [];
  }
  /** Silence, within `fade` seconds; but for a last phrase. */
  stop(fade = 0.1): void { this.still(); this.#drop(() => true, fade); }
  /** The music of a game comes to its close, while its place appears. */
  end(when: When): void {
    const tune = this.#tunes.get(`${when} out`), was = this.#music.length > 0;
    this.stop(0.9);
    if (!was || !tune || !this.open || this.#last) return;
    const last = (this.#last = this.#start(`${when} out`, tune, this.#ctx!.currentTime, 0, 0));
    const cut = (): void => { if (document.hidden) this.#hush([last], 0.1); };
    document.addEventListener('visibilitychange', cut);
    // By now the volume is set in the game.
    const off = effect(() => { const level = hushed.value ? 0 : this.#level; if (level) last.gain.gain.setTargetAtTime(level, this.#ctx!.currentTime, 0.05); else this.#hush([last], 0.1); });
    last.source.onended = () => { off(); document.removeEventListener('visibilitychange', cut); this.#last = null; if (this.#closed) this.#shut(); };
  }
  close(): void { this.stop(); this.#shop.close(); this.#closed = true; if (!this.#last) this.#shut(); }
  #shut(): void { void this.#ctx?.close().catch(() => {}); this.#ctx = null; }
}
