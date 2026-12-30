/** Plays what the opening says will be heard, in time with it: the game's own wood, made ahead in its worker, and the swell under it all. */
import { Workshop, type Samples } from '../audio/bench';
import type { Levels } from '../audio/sounds';
import { DEFAULT_LEVELS } from '../audio/sounds';
import music from './crescendo.mp3';
import type { Cue } from './scene';

const RATE = 48000;
/** The wood is far off and dry: soft, without its brightness, and over as soon as it is struck. */
const WOOD = 0.2, DULL = { board: 1500, floor: 480 }, HOLD = 0.07, FADE = 0.045;
interface Part { at: number; data: Samples }
type When = 'arrival' | 'nova';
interface Made { cue: Cue; parts: Part[]; when: When }

export class OpeningSound {
  readonly #shop = new Workshop();
  #ctx: AudioContext | null = null;
  #wood: GainNode | null = null;
  #made: Made[] = [];
  #playing: AudioBufferSourceNode[] = [];
  #music: AudioBuffer | null = null;
  #under: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  /** When each part of the scene began, on the audio clock, while it plays. */
  readonly #zero: Record<When, number | null> = { arrival: null, nova: null };

  constructor(readonly levels: () => Levels) {}

  /** Makes every sound of a scene. Resolves when they are there, or after `most` ms if that is sooner; the rest join in as they come. */
  prepare(arrival: readonly Cue[], nova: readonly Cue[], most = 1200): Promise<void> {
    this.#made = [...arrival.map((cue) => ({ cue, parts: [], when: 'arrival' as const })), ...nova.map((cue) => ({ cue, parts: [], when: 'nova' as const }))];
    const all = this.#made.filter((m) => m.when === 'arrival').map((m) => new Promise<void>((resolve) => this.#make(m, resolve)));
    for (const m of this.#made) if (m.when === 'nova') this.#make(m);
    const swell = fetch(music).then((r) => r.arrayBuffer()).then((a) => new OfflineAudioContext(2, 1, 44100).decodeAudioData(a)).then((b) => { this.#music = b; this.#swell(); }).catch(() => { /* the wood does without */ });
    return Promise.race([Promise.all([...all, swell]).then(() => {}), new Promise<void>((r) => setTimeout(r, most))]);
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
    this.#wood!.gain.value = WOOD * (all / DEFAULT_LEVELS.all) * pieces;
    this.#zero[when] = this.#ctx!.currentTime - t;
    for (const m of this.#made) if (m.when === when) for (const p of m.parts) this.#lay(m, p);
    if (when === 'arrival') this.#swell();
  }
  /** The music, from wherever the scene is by now. */
  #swell(): void {
    const ctx = this.#ctx, zero = this.#zero.arrival, { all, music: loud } = this.levels();
    if (!ctx || zero === null || !this.#music || this.#under || !loud) return;
    const t = ctx.currentTime - zero, level = (all / DEFAULT_LEVELS.all) * Math.min(1.4, loud / DEFAULT_LEVELS.music);
    if (t >= this.#music.duration) return;
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = this.#music;
    source.connect(gain).connect(ctx.destination);
    gain.gain.setValueAtTime(t > 0.05 ? 0 : level, ctx.currentTime);
    if (t > 0.05) gain.gain.linearRampToValueAtTime(level, ctx.currentTime + 0.4);
    source.start(ctx.currentTime, Math.max(0, t));
    this.#under = { source, gain };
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

  /** Silence, within `fade` seconds. */
  stop(fade = 0.1): void {
    this.#zero.arrival = this.#zero.nova = null;
    for (const s of this.#playing) { try { s.stop(); } catch { /* over already */ } }
    this.#playing = [];
    if (!this.#under) return;
    const { source, gain } = this.#under, now = this.#ctx!.currentTime;
    gain.gain.cancelScheduledValues(now); gain.gain.setTargetAtTime(0, now, fade / 3);
    source.stop(now + fade * 2);
    this.#under = null;
  }
  close(): void { this.stop(); this.#shop.close(); void this.#ctx?.close().catch(() => {}); this.#ctx = null; }
}
