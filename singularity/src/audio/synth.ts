/**
 * The raw material of every sound: things that ring, things that rub. Pure functions that
 * add to a buffer of samples, so a sound is one buffer and one node by the time it plays.
 */
export type Rand = () => number;

export const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Between two frequencies as the ear measures it. */
export const between = (a: number, b: number, t: number): number => a * (b / a) ** t;
/** Repeatable randomness, for tests and measurements. */
export function seeded(seed: number): Rand {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Samples being filled. Everything is placed in seconds. */
export class Tape {
  readonly data: Float32Array<ArrayBuffer>;
  constructor(readonly rate: number, seconds: number, readonly rand: Rand) { this.data = new Float32Array(Math.ceil(seconds * rate)); }

  /** One struck mode: a sine dying away with time constant `tau`. `soft` seconds of onset take the knock off it. */
  ring(at: number, hz: number, gain: number, tau: number, soft = 0): void {
    if (hz > this.rate * 0.45 || gain === 0) return;
    if (soft > 0) this.ring(at, hz, -gain, 1 / (1 / tau + 1 / soft));
    const { data, rate } = this, start = Math.round(at * rate), w = (2 * Math.PI * hz) / rate, r = Math.exp(-1 / (tau * rate));
    // Past nine time constants it is 78 dB down.
    const end = Math.min(data.length, start + Math.ceil(tau * 9 * rate));
    const c = 2 * r * Math.cos(w), d = r * r;
    let a = 0, b = (-gain * Math.sin(w)) / r;
    for (let i = start; i < end; i++) { data[i]! += a; const n = c * a - d * b; b = a; a = n; }
  }

  /** A thump: a low tone that sinks from one pitch to another while it dies. `tones` are its harmonics' levels. */
  thump(at: number, from: number, to: number, gain: number, tau: number, sink = tau * 0.6, tones: readonly number[] = [1]): void {
    const { data, rate } = this, start = Math.round(at * rate), end = Math.min(data.length, start + Math.ceil(tau * 9 * rate)), BLOCK = 16;
    const fall = Math.exp(-1 / (tau * rate)), settle = Math.exp(-BLOCK / (sink * rate)), step = (2 * Math.PI) / rate;
    let amp = gain, over = from - to, s = 0, c = 1;
    for (let i = start; i < end;) {
      // Turned by a fixed angle a few samples at a time; the harmonics follow from the turn alone.
      const w = (to + over) * step, dc = Math.cos(w), ds = Math.sin(w);
      over *= settle;
      for (const stop = Math.min(end, i + BLOCK); i < stop; i++) {
        let sum = 0, one = s, before = 0;
        for (let k = 0; k < tones.length; k++) { sum += tones[k]! * one; const next = 2 * c * one - before; before = one; one = next; }
        data[i]! += amp * sum; amp *= fall;
        const n = s * dc + c * ds; c = c * dc - s * ds; s = n;
      }
    }
  }

  /** A tone that rises and falls again over its length, loudest at `top` (0..1). Nothing strikes it. */
  swell(at: number, seconds: number, hz: number, gain: number, top: number): void {
    const { data, rate } = this, start = Math.round(at * rate), n = Math.min(data.length - start, Math.round(seconds * rate)), w = (2 * Math.PI * hz) / rate, k = 2 * Math.cos(w);
    let a = 0, b = -Math.sin(w);
    for (let i = 0; i < n; i++) { const x = i / n, e = x < top ? x / top : (1 - x) / (1 - top); data[start + i]! += gain * e * e * (3 - 2 * e) * a; const c = k * a - b; b = a; a = c; }
  }

  /** A plucked tone whose pitch follows `hz` over 0..1 of its length. `tones` are its harmonics' levels. */
  sing(at: number, seconds: number, hz: (x: number) => number, gain: number, tones: readonly number[]): void {
    const { data, rate } = this, start = Math.round(at * rate), n = Math.min(data.length - start, Math.round(seconds * rate));
    let turn = 0, step = 0;
    for (let i = 0; i < n; i++) {
      const x = i / n;
      if (i % 32 === 0) step = (2 * Math.PI * hz(x)) / rate;
      turn += step;
      let sum = 0;
      for (let k = 0; k < tones.length; k++) sum += tones[k]! * Math.sin(turn * (k + 1));
      data[start + i]! += gain * sum * Math.min(1, i / (0.012 * rate)) * Math.exp(-3.2 * x) * Math.min(1, (1 - x) * 8);
    }
  }

  /**
   * Noise through a state-variable filter. `env` and `hz` run over 0..1 of its length.
   * The filter's own loss is made up, so `gain` is about the level whatever the band.
   */
  hiss(at: number, seconds: number, kind: 'band' | 'low' | 'high', hz: (x: number) => number, q: number, gain: number, env: (x: number) => number): void {
    const { data, rate, rand } = this, start = Math.round(at * rate), n = Math.min(data.length - start, Math.round(seconds * rate)), BLOCK = 24;
    const lo = kind === 'low', hi = kind === 'high', k = 1 / q;
    let z1 = 0, z2 = 0, level = env(0);
    for (let from = 0; from < n; from += BLOCK) {
      const to = Math.min(n, from + BLOCK), f = Math.min(hz(from / n), rate * 0.45), g = Math.tan((Math.PI * f) / rate);
      const width = lo ? f : hi ? rate / 2 - f : (f * Math.PI) / (2 * q);
      const a = 1 / (1 + g * (g + k)), scale = (gain * 1.73) / Math.sqrt(Math.min(1, (2 * width) / rate));
      const next = env(to / n), rise = (next - level) / BLOCK;
      for (let i = from; i < to; i++) {
        const v0 = rand() * 2 - 1, v3 = v0 - z2, v1 = a * (z1 + g * v3), v2 = z2 + g * v1;
        z1 = 2 * v1 - z1; z2 = 2 * v2 - z2; level += rise;
        data[start + i]! += level * scale * (lo ? v2 : hi ? v0 - k * v1 - v2 : k * v1);
      }
      level = next;
    }
  }

  /** Brings the whole to a loudness in dB, as the ear weighs it over about a third of a second, and never above `peak`. */
  finish(loudness: number, peak = 0.7): Float32Array<ArrayBuffer> {
    const { data, rate } = this;
    const { power, top } = weigh(data, rate);
    const g = Math.min(Math.sqrt(10 ** (loudness / 10) / (power || 1)), peak / (top || 1)), out = Math.min(data.length, Math.round(0.006 * rate));
    for (let i = 0; i < data.length; i++) data[i]! *= g;
    for (let i = 1; i <= out; i++) data[data.length - i]! *= (i - 1) / out;
    return data;
  }
}

/** Loudest moment (mean power over about 0.3 s, weighted as in ITU-R BS.1770) and highest sample. */
export function weigh(data: Float32Array, rate: number): { power: number; top: number } {
  // A shelf of +4 dB for the head, then a high-pass at 38 Hz for what is felt rather than heard.
  const A = 10 ** (4 / 40), w = (2 * Math.PI * 1682) / rate, al = (Math.sin(w) / 2) * Math.SQRT2, c = Math.cos(w), s = 2 * Math.sqrt(A) * al;
  const a0 = A + 1 - (A - 1) * c + s, b0 = (A * (A + 1 + (A - 1) * c + s)) / a0, b1 = (-2 * A * (A - 1 + (A + 1) * c)) / a0, b2 = (A * (A + 1 + (A - 1) * c - s)) / a0;
  const a1 = (2 * (A - 1 - (A + 1) * c)) / a0, a2 = (A + 1 - (A - 1) * c - s) / a0;
  const r = Math.exp((-2 * Math.PI * 38) / rate), follow = 1 - Math.exp(-1 / (0.3 * rate));
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, h1 = 0, h2 = 0, mean = 0, power = 0, top = 0;
  for (let i = 0; i < data.length; i++) {
    const x = data[i]!, y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x;
    const p = r * (h1 + y - y1), q = r * (h2 + p - h1);
    y2 = y1; y1 = y; h1 = p; h2 = q;
    mean += follow * (q * q - mean);
    if (mean > power) power = mean;
    if (x > top) top = x; else if (-x > top) top = -x;
  }
  return { power, top };
}
