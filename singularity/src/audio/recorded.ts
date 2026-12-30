/** Sounds cut from recordings: played slower for what is heavier, damped, layered. Pure, like the scores. */
import { clamp, Tape, type Rand } from './synth';

/** One stretch of a recording and what is done to it. */
export interface Strike {
  clip: string;
  /** Seconds into the file, and how much of it. The attack itself is looked for: decoders differ by some milliseconds. */
  from: number;
  long: number;
  gain: number;
  /** 1 as recorded; slower is lower and longer. */
  rate?: number;
  at?: number;
  /** Time constant (s) of a hand laid on it 30 ms after the strike. */
  damp?: number;
  low?: number;
  high?: number;
  /** Goes round for as many seconds, swelling up and away: something dragged. */
  drag?: number;
}
export type Cue = 'select' | 'drop' | 'refuse' | 'roll' | 'slide' | 'land' | 'seat' | 'crush' | 'through' | 'turn' | 'win' | 'lose';
export interface Weight { cubes: number; area: number; ms: number }
export interface Kit {
  files: readonly string[];
  /** Not needed for the rest: without them, their cues are the made ones. */
  extras?: readonly string[];
  /** dB below the other worlds' pieces, for what draws more notice at the same loudness. */
  ease?: number;
  /** Nothing means silence; undefined leaves the cue to the made sounds. */
  cue(c: Cue, w: Weight, rand: Rand): readonly Strike[] | undefined;
}
export interface Clip { data: Float32Array; rate: number }

const HOLD = 0.03;

/** Where in a stretch the sound begins and has ended: above 2% of its peak, less 2 ms, to its last half percent. */
export function bounds({ data, rate }: Clip, from: number, long: number): [number, number] {
  const a = Math.max(0, Math.round(from * rate)), b = Math.min(data.length, Math.round((from + long) * rate));
  let peak = 0, i = a, j = b - 1;
  for (let k = a; k < b; k++) { const x = Math.abs(data[k]!); if (x > peak) peak = x; }
  while (i < j && Math.abs(data[i]!) <= peak * 0.02) i++;
  while (j > i && Math.abs(data[j]!) <= peak * 0.005) j--;
  return [Math.max(a, i - Math.round(rate * 0.002)), Math.min(b, j + Math.round(rate * 0.02))];
}

/** All strikes on one tape, brought to `loud` dB like every other sound. */
export function cutTo(strikes: readonly Strike[], clips: ReadonlyMap<string, Clip>, loud: number, rate: number, rand: Rand): Float32Array<ArrayBuffer> {
  const laid = strikes.flatMap((s) => {
    const clip = clips.get(s.clip);
    if (!clip) return [];
    const step = ((s.rate ?? 1) * clip.rate) / rate, [a, b] = s.drag ? [Math.round(s.from * clip.rate), Math.round((s.from + s.long) * clip.rate)] : bounds(clip, s.from, s.long);
    const n = s.drag ? Math.round(s.drag * rate) : Math.min((b - a) / step, s.damp ? (HOLD + 5.8 * s.damp) * rate : Infinity);
    return [{ s, clip, step, a, b, n: Math.floor(n), at: Math.round((s.at ?? 0) * rate) }];
  });
  const t = new Tape(rate, (Math.max(1, ...laid.map((l) => l.at + l.n)) + 2) / rate, rand);
  for (const { s, clip: { data }, step, a, b, n, at } of laid) {
    const x = new Float32Array(n), span = b - a, start = s.drag ? rand() * span : 0, get = (i: number): number => data[s.drag ? a + (((i % span) + span) % span) : i] ?? 0;
    for (let i = 0; i < n; i++) {
      const p = start + i * step, k = Math.floor(p), f = p - k, base = s.drag ? k : a + k, y0 = get(base - 1), y1 = get(base), y2 = get(base + 1), y3 = get(base + 2);
      // A curve through four samples: a straight line between two would dull what is played slowly.
      x[i] = y1 + 0.5 * f * (y2 - y0 + f * (2 * y0 - 5 * y1 + 4 * y2 - y3 + f * (3 * (y1 - y2) + y3 - y0)));
    }
    if (s.low) pass(x, s.low, rate, false);
    if (s.high) pass(x, s.high, rate, true);
    const tail = Math.min(n, Math.round(0.006 * rate));
    for (let i = 0; i < n; i++) {
      const u = i / n, seconds = i / rate, env = s.drag ? Math.sin((Math.PI / 2) * clamp(Math.min(u / 0.25, (1 - u) / 0.3), 0, 1)) ** 2 : (s.damp && seconds > HOLD ? Math.exp((HOLD - seconds) / s.damp) : 1) * Math.min(1, (n - 1 - i) / tail);
      t.data[at + i]! += x[i]! * env * s.gain;
    }
  }
  return t.finish(loud, 0.9);
}

/** Second-order low- or high-pass, flat to its edge. */
function pass(x: Float32Array, hz: number, rate: number, high: boolean): void {
  const w = (2 * Math.PI * Math.min(hz, rate * 0.45)) / rate, c = Math.cos(w), al = Math.sin(w) / Math.SQRT2, a0 = 1 + al;
  const b1 = (high ? -(1 + c) : 1 - c) / a0, b0 = Math.abs(b1) / 2, a1 = (-2 * c) / a0, a2 = (1 - al) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = x[i]!, y = b0 * v + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; }
}
