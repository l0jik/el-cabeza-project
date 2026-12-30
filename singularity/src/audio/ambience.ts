/**
 * Quiet backgrounds. Each is a few layers of noise and tone that wander at random, so there
 * is no cycle to notice, and now and then something far off. A recording can take its place.
 */
import type { Samples, Workshop } from './bench';
import type { Ask } from './scores';
import type { Colour } from './space';
import { clamp, mix, type Rand } from './synth';
import type { Voice } from './voice';

export type Kind = NonNullable<Voice['ambience']>;
/** `sway` is how far a layer wanders in loudness (0..1), `roam` in pitch (octaves either way). */
interface Air { noise: Colour; filter: 'lowpass' | 'bandpass' | 'highpass'; hz: number; q?: number; level: number; sway?: number; roam?: number }
interface Tone { hz: number; level: number; sway?: number }
/** Air that swells and is gone: a wave, a car, a gust. Times in seconds; `pan` from and to. */
interface Swell { noise: Colour; hz: readonly [number, number, number]; q: number; rise: number; fall: number; level: number; wide: number }
interface Event { every: readonly [number, number]; swell?: Swell; take?: Ask[0]; wide?: number }
interface Bed { air: readonly Air[]; tones?: readonly Tone[]; events?: readonly Event[]; level: number }

const BEDS: Record<Exclude<Kind, 'none'>, Bed> = {
  hum: {
    level: 0.9, tones: [{ hz: 55, level: 0.03, sway: 0.3 }, { hz: 55.6, level: 0.017, sway: 0.3 }, { hz: 110.3, level: 0.007, sway: 0.5 }, { hz: 165.2, level: 0.003, sway: 0.7 }],
    air: [{ noise: 'white', filter: 'bandpass', hz: 1400, q: 0.6, level: 0.0035, sway: 0.6, roam: 0.8 }, { noise: 'brown', filter: 'lowpass', hz: 230, level: 0.03, sway: 0.4, roam: 0.3 }],
    events: [{ every: [9, 30], take: 'misfire', wide: 0.8 }],
  },
  room: {
    level: 3.6, air: [{ noise: 'brown', filter: 'lowpass', hz: 240, level: 0.05, sway: 0.25, roam: 0.3 }, { noise: 'white', filter: 'bandpass', hz: 800, q: 0.5, level: 0.005, sway: 0.4, roam: 0.3 }],
    events: [{ every: [22, 70], take: 'settling', wide: 0.9 }],
  },
  rain: {
    level: 4, air: [{ noise: 'white', filter: 'bandpass', hz: 1050, q: 0.45, level: 0.022, sway: 0.3, roam: 0.25 }, { noise: 'white', filter: 'highpass', hz: 5200, level: 0.0035, sway: 0.5 }, { noise: 'brown', filter: 'lowpass', hz: 520, level: 0.05, sway: 0.4, roam: 0.3 }],
    events: [{ every: [0.25, 1.9], take: 'drip', wide: 0.9 }],
  },
  city: {
    level: 3, air: [{ noise: 'brown', filter: 'lowpass', hz: 380, level: 0.075, sway: 0.4, roam: 0.35 }, { noise: 'white', filter: 'bandpass', hz: 850, q: 0.5, level: 0.0085, sway: 0.5, roam: 0.3 }],
    events: [
      { every: [5, 15], swell: { noise: 'brown', hz: [320, 760, 260], q: 0.5, rise: 2.4, fall: 3, level: 0.12, wide: 0.9 } },
      { every: [18, 50], swell: { noise: 'brown', hz: [110, 190, 100], q: 0.9, rise: 3.5, fall: 4.5, level: 0.13, wide: 0.7 } },
    ],
  },
  wind: {
    level: 4, air: [{ noise: 'white', filter: 'bandpass', hz: 360, q: 0.9, level: 0.022, sway: 0.75, roam: 0.6 }, { noise: 'brown', filter: 'lowpass', hz: 260, level: 0.05, sway: 0.6, roam: 0.5 }],
    events: [{ every: [6, 17], swell: { noise: 'white', hz: [260, 620, 300], q: 1.1, rise: 2.6, fall: 3.6, level: 0.019, wide: 0.5 } }],
  },
  vacuum: {
    level: 1.8, tones: [{ hz: 58, level: 0.015, sway: 0.3 }, { hz: 116.2, level: 0.007, sway: 0.4 }, { hz: 174.4, level: 0.0035, sway: 0.5 }],
    air: [{ noise: 'brown', filter: 'lowpass', hz: 480, level: 0.05, sway: 0.2, roam: 0.2 }, { noise: 'white', filter: 'bandpass', hz: 1900, q: 0.7, level: 0.0035, sway: 0.3, roam: 0.2 }],
    events: [{ every: [14, 45], take: 'relay', wide: 0.8 }, { every: [24, 60], swell: { noise: 'white', hz: [420, 640, 380], q: 2.4, rise: 1.2, fall: 2.2, level: 0.007, wide: 0.6 } }],
  },
  sea: {
    level: 4, air: [{ noise: 'brown', filter: 'lowpass', hz: 420, level: 0.05, sway: 0.4, roam: 0.3 }, { noise: 'white', filter: 'bandpass', hz: 900, q: 0.4, level: 0.008, sway: 0.4, roam: 0.3 }],
    events: [{ every: [5.5, 10], swell: { noise: 'white', hz: [380, 1300, 700], q: 0.5, rise: 2.6, fall: 4.4, level: 0.024, wide: 0.5 } }],
  },
  store: {
    level: 2.4, tones: [{ hz: 120, level: 0.006, sway: 0.2 }, { hz: 240, level: 0.0032, sway: 0.2 }, { hz: 360, level: 0.0014, sway: 0.3 }, { hz: 480, level: 0.0007, sway: 0.3 }],
    air: [{ noise: 'brown', filter: 'lowpass', hz: 320, level: 0.055, sway: 0.2, roam: 0.2 }, { noise: 'white', filter: 'bandpass', hz: 1300, q: 0.5, level: 0.004, sway: 0.3, roam: 0.2 }],
    events: [{ every: [20, 60], take: 'steps', wide: 0.8 }, { every: [26, 70], swell: { noise: 'white', hz: [700, 1100, 650], q: 1, rise: 2.2, fall: 2.8, level: 0.006, wide: 0.9 } }],
  },
};

/** Seconds between looks at what should happen next. */
export const BEAT = 4;
/** Seconds one pass of a recording overlaps the next. */
const LAP = 1.6;

export class Ambience {
  readonly #out: GainNode;
  readonly #nodes = new Set<AudioScheduledSourceNode>();
  readonly #wander: ((t: number) => void)[] = [];
  readonly #next = new Map<Event, number>();
  #events: readonly Event[] = [];
  #noises: Record<Colour, AudioBuffer> | null = null;
  #timer: ReturnType<typeof setInterval> | undefined;
  #stream: { el: HTMLAudioElement; release: () => void } | null = null;
  #over = false;

  /** The shop makes its small sounds, at `rate`. */
  constructor(readonly ctx: BaseAudioContext, to: AudioNode, readonly shop: Workshop, readonly rate: number, readonly rand: Rand = Math.random) {
    this.#out = ctx.createGain(); this.#out.gain.value = 0; this.#out.connect(to);
  }

  /** The made background. `noises` are seamless. */
  make(kind: Exclude<Kind, 'none'>, noises: Record<Colour, AudioBuffer>): void {
    const bed = BEDS[kind], { ctx, rand } = this, t0 = ctx.currentTime;
    this.#noises = noises;
    for (const l of bed.air) {
      const f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = l.filter; f.Q.value = l.filter === 'bandpass' ? l.q ?? 0.7 : -3;
      // Moving a filter once per block is inaudible here and a good deal cheaper.
      try { f.frequency.automationRate = 'k-rate'; } catch { /* some browsers fix it */ }
      f.frequency.value = l.hz; g.gain.value = l.level;
      // The same noise from two places and at two speeds: wide, and it never lines up twice.
      for (const [side, speed] of [[-0.7, 1], [0.7, 0.917]] as const) this.#noise(noises[l.noise], speed * (0.97 + 0.06 * rand()), side, f);
      f.connect(g).connect(this.#out);
      this.#wander.push((t) => {
        g.gain.setTargetAtTime(l.level * (1 + (l.sway ?? 0) * (rand() * 2 - 1)), t + rand() * 2, 1.4 + 1.6 * rand());
        if (l.roam) f.frequency.setTargetAtTime(l.hz * 2 ** (l.roam * (rand() * 2 - 1)), t + rand() * 2, 1.4 + 1.6 * rand());
      });
    }
    for (const l of bed.tones ?? []) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = l.hz; g.gain.value = l.level;
      o.connect(g).connect(this.#out); o.start(); this.#keep(o, () => { o.disconnect(); g.disconnect(); });
      this.#wander.push((t) => g.gain.setTargetAtTime(l.level * (1 + (l.sway ?? 0) * (rand() * 2 - 1)), t + rand() * 2, 2.5));
    }
    this.#events = bed.events?.map((e) => ({ ...e })) ?? [];
    for (const e of this.#events) this.#next.set(e, t0 + 2 + e.every[0] * rand() + (e.every[1] - e.every[0]) * rand() * 0.6);
    this.fade(bed.level, 4);
    this.run(true);
  }

  /** A recording, each pass laid softly over the end of the last, so the seam of the file is never played. */
  record(buffer: AudioBuffer, level: number): void {
    const { ctx } = this, [from, to] = spoken(buffer), long = to - from, lap = Math.min(LAP, long / 4);
    const pass = (at: number, first: boolean): void => {
      if (this.#over) return;
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = buffer; s.connect(g).connect(this.#out);
      const up = Float32Array.from({ length: 33 }, (_, i) => level * Math.sin((i / 32) * (Math.PI / 2))), down = up.slice().reverse();
      if (first) g.gain.value = level; else { g.gain.value = 0; g.gain.setValueCurveAtTime(up, at, lap); }
      g.gain.setValueCurveAtTime(down, at + long - lap - 0.01, lap);
      s.start(at, from, long);
      this.#keep(s, () => { s.disconnect(); g.disconnect(); pass(at + 2 * (long - lap), false); });
    };
    const at = ctx.currentTime + 0.05;
    pass(at, true); pass(at + long - lap, false);
    this.fade(1, 4);
  }

  /** Music and other long things: played as they arrive, since a few minutes decoded would fill 80 MB. */
  stream(url: string, level: number): void {
    const el = new Audio(url), g = this.ctx.createGain(), s = (this.ctx as AudioContext).createMediaElementSource(el);
    el.loop = true; g.gain.value = level; s.connect(g).connect(this.#out);
    this.#stream = { el, release: () => { el.pause(); el.removeAttribute('src'); el.load(); s.disconnect(); g.disconnect(); } };
    this.run(true);
    this.fade(1, 4);
  }

  /** Looks ahead one beat. Called by its own clock; a measurement may call it instead. */
  beat(): void {
    const t = this.ctx.currentTime;
    for (const w of this.#wander) w(t);
    for (const e of this.#events) for (let at = this.#next.get(e)!; at < t + BEAT + 0.5;) {
      const when = Math.max(at, t + 0.02);
      if (e.swell) this.#swell(e.swell, this.#noises![e.swell.noise], when); else if (e.take) this.shop.make({ sound: [e.take] as Ask, rate: this.rate }, (r) => { if ('note' in r) this.#take(r.note, when, e.wide ?? 0); }, () => !this.#over);
      this.#next.set(e, (at = Math.max(at, t) + mix(e.every[0], e.every[1], this.rand())));
    }
  }
  /** The clock stops while nobody can hear it. */
  run(on: boolean): void {
    clearInterval(this.#timer);
    if (this.#stream && !this.#over) { if (on) this.#stream.el.play().catch(() => { /* not allowed, or gone: silence */ }); else this.#stream.el.pause(); }
    if (!on || this.#over || !this.#wander.length) return;
    this.beat();
    this.#timer = setInterval(() => this.beat(), BEAT * 1000);
  }

  fade(to: number, seconds: number): void {
    const g = this.#out.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    // Rising like a swell rather than a switch: hardly there, then there.
    if (to > 0) { g.setTargetAtTime(to * 0.2, t, seconds / 4); g.setTargetAtTime(to, t + seconds / 2.5, seconds / 4); } else g.setTargetAtTime(0, t, seconds / 5);
  }
  /** Fades out, then lets go of everything. */
  end(seconds = 1.6): void {
    if (this.#over) return;
    this.#over = true; this.run(false);
    this.fade(0, seconds);
    const stop = this.ctx.currentTime + seconds * 1.6;
    const { release } = this.#stream ?? {};
    if (release) setTimeout(() => { release(); this.#out.disconnect(); }, seconds * 1600);
    else if (!this.#nodes.size) { this.#out.disconnect(); return; }
    for (const n of this.#nodes) n.stop(stop);
  }
  get size(): number { return this.#nodes.size; }

  #keep(n: AudioScheduledSourceNode, release: () => void): void {
    this.#nodes.add(n);
    n.onended = () => { this.#nodes.delete(n); release(); if (this.#over && !this.#nodes.size) this.#out.disconnect(); };
  }
  #noise(buffer: AudioBuffer, speed: number, side: number, to: AudioNode): void {
    const s = this.ctx.createBufferSource(), p = this.ctx.createStereoPanner();
    s.buffer = buffer; s.loop = true; s.playbackRate.value = speed; p.pan.value = side;
    s.connect(p).connect(to); s.start(0, this.rand() * buffer.duration);
    this.#keep(s, () => { s.disconnect(); p.disconnect(); });
  }
  #swell(w: Swell, buffer: AudioBuffer, at: number): void {
    const { ctx, rand } = this, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner();
    const stretch = 0.8 + 0.5 * rand(), top = at + w.rise * stretch, end = top + w.fall * stretch, side = (rand() < 0.5 ? -1 : 1) * w.wide;
    s.buffer = buffer; s.loop = true; s.playbackRate.value = 0.94 + 0.12 * rand();
    f.type = 'bandpass'; f.Q.value = w.q; try { f.frequency.automationRate = 'k-rate'; } catch { /* as above */ }
    f.frequency.setValueAtTime(w.hz[0], at); f.frequency.exponentialRampToValueAtTime(w.hz[1], top); f.frequency.exponentialRampToValueAtTime(w.hz[2], end);
    const bell = (n: number, shape: (x: number) => number): Float32Array<ArrayBuffer> => Float32Array.from({ length: n }, (_, i) => w.level * (0.6 + 0.4 * stretch) * shape(i / (n - 1)));
    g.gain.value = 0;
    g.gain.setValueCurveAtTime(bell(48, (x) => (0.5 - 0.5 * Math.cos(x * Math.PI)) ** 1.6), at, top - at);
    g.gain.setValueCurveAtTime(bell(48, (x) => (0.5 + 0.5 * Math.cos(x * Math.PI)) ** 1.6), top + 0.001, end - top - 0.001);
    p.pan.setValueAtTime(side * (0.5 + 0.5 * rand()), at); p.pan.linearRampToValueAtTime(-side * rand(), end);
    s.connect(f).connect(g).connect(p).connect(this.#out);
    s.start(at, rand() * buffer.duration); s.stop(end + 0.02);
    this.#keep(s, () => { s.disconnect(); f.disconnect(); g.disconnect(); p.disconnect(); });
  }
  #take(data: Samples, at: number, wide: number): void {
    const { ctx } = this, b = ctx.createBuffer(1, data.length, this.rate), s = ctx.createBufferSource(), p = ctx.createStereoPanner();
    b.copyToChannel(data, 0); s.buffer = b; p.pan.value = wide * (this.rand() * 2 - 1);
    s.connect(p).connect(this.#out); s.start(Math.max(at, ctx.currentTime));
    this.#keep(s, () => { s.disconnect(); p.disconnect(); });
  }
}

/** Where a recording really begins and ends (s): encoders pad files with silence. */
export function spoken(b: { duration: number; sampleRate: number; length: number; getChannelData(c: number): Float32Array }): [number, number] {
  const d = b.getChannelData(0), most = Math.min(d.length >> 1, b.sampleRate >> 1);
  let i = 0, j = d.length - 1;
  while (i < most && Math.abs(d[i]!) < 1e-4) i++;
  while (d.length - j < most && Math.abs(d[j]!) < 1e-4) j--;
  return [i / b.sampleRate, clamp((j + 1) / b.sampleRate, 0, b.duration)];
}
