/** Plays what a scene says will be heard, in time with it. The sounds are the game's own, made ahead in its worker. */
import { Workshop, type Samples } from '../src/audio/bench';
import { echo } from '../src/audio/space';
import type { Cue, Nova } from './arrival';
import holes from './music/holes.mp3';
import names from './music/names.mp3';
import pieces from './music/pieces.mp3';

const RATE = 48000, ROOM = { seconds: 0.6, level: 0.2, tone: 0.5 };
const MUSIC: Record<Nova, string> = { names, pieces, holes };
/** Quiet enough to sit behind the picture. */
const LEVEL = 0.75;
interface Part { at: number; data: Samples }

export class Clatter {
  readonly #shop = new Workshop();
  #ctx: AudioContext | null = null;
  #out: AudioNode | null = null;
  #made: { cue: Cue; parts: Part[] }[] = [];
  #playing: AudioBufferSourceNode[] = [];
  #take = 0;
  /** The swell under the scene, one for each length of it. */
  readonly #written = new Map<Nova, Promise<AudioBuffer>>();
  #music: AudioBuffer | null = null;
  #hush: GainNode | null = null;
  /** When the scene began, on the audio clock, while it plays. */
  #zero: number | null = null;

  /** Makes every sound of a scene. Resolves when they are there, or after `most` ms if that is sooner. */
  prepare(cues: readonly Cue[], scene: Nova, most = 1800): Promise<void> {
    const take = ++this.#take;
    this.stop();
    this.#made = cues.map((cue) => ({ cue, parts: [] }));
    const all = this.#made.map((m) => new Promise<void>((resolve) => {
      let quiet = 0;
      const settle = (): void => { clearTimeout(quiet); quiet = window.setTimeout(resolve, 60); };
      this.#shop.make({ sound: m.cue.ask, rate: RATE }, (r) => {
        if (!('note' in r)) return;
        const part = { at: r.at, data: r.note };
        m.parts.push(part);
        if (this.#zero !== null) this.#lay(m.cue, part);
        settle();
      }, () => take === this.#take);
    }));
    this.#music = null;
    const music = this.#written.get(scene) ?? fetch(MUSIC[scene]).then((r) => r.arrayBuffer()).then((a) => new OfflineAudioContext(2, 1, 44100).decodeAudioData(a));
    this.#written.set(scene, music);
    all.push(music.then((b) => { if (take === this.#take) { this.#music = b; if (this.#zero !== null) this.#under(); } }, () => { /* the wood does without */ }));
    return Promise.race([Promise.all(all).then(() => {}), new Promise<void>((r) => setTimeout(r, most))]);
  }

  get open(): boolean { return this.#ctx?.state === 'running'; }
  /** Browsers let sound out only from within a touch. */
  async unlock(): Promise<boolean> {
    if (!this.#ctx) {
      const c = (this.#ctx = new AudioContext({ latencyHint: 'interactive' })), g = c.createGain();
      g.gain.value = LEVEL; g.connect(c.destination);
      // One room for everything that is heard in it.
      const ears = c.createBuffer(2, Math.ceil(ROOM.seconds * c.sampleRate), c.sampleRate), room = c.createConvolver(), wet = c.createGain();
      for (const i of [0, 1]) { const ear = new Float32Array(ears.length); for (const _ of echo(ear, c.sampleRate, ROOM, Math.random)); ears.copyToChannel(ear, i); }
      room.normalize = false; room.buffer = ears; wet.gain.value = ROOM.level; g.connect(room).connect(wet).connect(c.destination);
      this.#out = g;
    }
    await Promise.race([this.#ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 250))]);
    return this.open;
  }

  /** From `t` seconds into the scene; what is past stays silent. */
  play(t: number): void {
    this.stop();
    if (!this.#ctx || !this.open) return;
    this.#zero = this.#ctx.currentTime - t;
    for (const { cue, parts } of this.#made) for (const p of parts) this.#lay(cue, p);
    this.#under();
  }
  /** The music, from wherever the scene is by now. */
  #under(): void {
    const ctx = this.#ctx!, t = ctx.currentTime - this.#zero!;
    if (!this.#music || t >= this.#music.duration) return;
    const s = ctx.createBufferSource(), g = (this.#hush = ctx.createGain());
    s.buffer = this.#music;
    s.connect(g).connect(ctx.destination);
    if (t > 0.05) { g.gain.setValueAtTime(0, ctx.currentTime); g.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.4); }
    s.start(ctx.currentTime, Math.max(0, t));
  }
  #lay(cue: Cue, part: Part): void {
    const ctx = this.#ctx!, when = this.#zero! + cue.at + part.at;
    if (when < ctx.currentTime) return;
    const b = ctx.createBuffer(1, part.data.length, RATE), s = ctx.createBufferSource(), g = ctx.createGain(), side = ctx.createStereoPanner();
    b.copyToChannel(part.data, 0);
    g.gain.value = 10 ** (-cue.ease / 20); side.pan.value = cue.pan;
    s.buffer = b;
    let end: AudioNode = s;
    if (cue.on === 'floor') { const dull = ctx.createBiquadFilter(); dull.type = 'lowpass'; dull.frequency.value = 700; dull.Q.value = -3; end = s.connect(dull); }
    end.connect(g).connect(side).connect(this.#out!);
    s.start(when);
    this.#playing.push(s);
  }
  stop(): void {
    this.#zero = null;
    if (this.#hush) { const { gain } = this.#hush, now = this.#ctx!.currentTime; gain.cancelScheduledValues(now); gain.setTargetAtTime(0, now, 0.08); const g = this.#hush; setTimeout(() => g.disconnect(), 500); this.#hush = null; }
    for (const s of this.#playing) { try { s.stop(); } catch { /* over already */ } s.disconnect(); } this.#playing = []; }
}
