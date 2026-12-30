/** Three worlds whose pieces are recordings. Each kit knows how its files are cut and how weight is heard in them. */
import type { Cue, Kit, Strike, Weight } from './recorded';
import { clamp, type Rand } from './synth';

const near = (r: Rand, by: number): number => 1 + by * (r() * 2 - 1);
const one = <T,>(of: readonly T[], r: Rand): T => of[Math.floor(r() * of.length)]!;
/** The face it lands on counts most, the whole piece a little: 1 for a cube, 8 for a cube of eight lying down. */
const sizeOf = ({ cubes, area }: Weight): number => area * Math.cbrt(cubes);

/** Real steel, damped as by a hand: it must never ring like a bell. `hits` has one a second, `slides` two loops; `ends` are played when a game is won, and lost. */
export function steel(hits: string, slides: string, ends?: readonly [string, string]): Kit {
  const hit = (from: number, rest: Omit<Strike, 'clip' | 'from' | 'long'>): Strike => ({ clip: hits, from, long: 1, ...rest });
  const clunk = [0, 1, 2, 3, 4], tick = [5, 6, 7, 8, 9], heavy = [10, 11, 12];
  return { files: [hits, slides], extras: ends, cue(c: Cue, w: Weight, r: Rand): readonly Strike[] | undefined {
    const size = sizeOf(w), rate = 1.08 / size ** 0.22, damp = 0.026 + 0.052 * Math.min(1, Math.log2(size) / 3);
    switch (c) {
      case 'select': return [hit(one(tick, r), { rate: 1.04 * near(r, 0.04), gain: 1 })];
      case 'drop': return [hit(one(tick, r), { rate: 0.84 * near(r, 0.04), gain: 1 })];
      case 'roll': return [];
      case 'land': case 'seat': {
        const under = clamp((w.cubes - 2) / 5, 0, 1);
        return [
          hit(one(clunk, r), { rate: rate * near(r, 0.03), gain: 0.54, damp }), hit(one(tick, r), { rate: 1.15 * rate, gain: 0.216, high: 900, damp }),
          ...(under ? [hit(one(heavy, r), { rate: 0.9 * rate, gain: 0.16 * under, low: 2800, damp })] : []),
        ];
      }
      case 'slide': {
        const seconds = Math.max(0.15, (w.ms / 1000) * 0.6), h = clamp((w.cubes - 1.5) / 4, 0, 1), slow = 1.1 / Math.cbrt(w.cubes);
        return [{ clip: slides, from: 0.35, long: 3.3, rate: slow, drag: seconds, gain: Math.cos((h * Math.PI) / 2) }, { clip: slides, from: 4.35, long: 2.9, rate: slow, drag: seconds, gain: 1.3 * Math.sin((h * Math.PI) / 2) }].filter((s) => s.gain > 0.01);
      }
      case 'crush': return [
        hit(13, { rate: 0.8, gain: 0.31, damp: 0.11 }), hit(one(clunk, r), { rate: 0.6, gain: 0.52, damp: 0.08 }),
        ...[0.06, 0.12, 0.19].map((at, i) => hit(one(tick, r), { at: at + 0.02 * r(), rate: (1.25 - 0.12 * i) * near(r, 0.05), gain: 0.13 / (1 + 0.7 * i) })),
        // Sparks, coming down on the stone.
        ...Array.from({ length: 9 }, (_, i) => hit(one(tick, r), { at: 0.26 + 0.09 * i + 0.07 * r(), rate: 1.9 + 0.9 * r(), high: 2600, damp: 0.02, gain: 0.07 * 0.8 ** i * (0.5 + r()) })),
      ];
      case 'win': case 'lose': return ends && [{ clip: ends[c === 'win' ? 0 : 1], from: 0, long: 6, gain: 1 }];
      default: return undefined;
    }
  } };
}

/** Real stone, struck, falling and dragged. `hits` has one a second; `falls` and `drags` hold longer things. */
export function stone(hits: string, falls: string, drags: string): Kit {
  const hit = (from: number, gain: number, rate: number, rest: Partial<Strike> = {}): Strike => ({ clip: hits, from, long: 1, gain, rate, ...rest });
  const thud = [0, 1, 2, 3, 4], knock = [5, 7, 8], rubble = [9, 10];
  const smash = { clip: falls, from: 0, long: 1.6 }, rockfall = { clip: falls, from: 1.6, long: 7.6 }, tumble = { clip: falls, from: 9.2, long: 2.6 };
  return { files: [hits, falls, drags], cue(c: Cue, w: Weight, r: Rand): readonly Strike[] | undefined {
    switch (c) {
      case 'select': return [hit(one(knock, r), 0.22, 1.1), hit(one(thud, r), 0.1, 1.45)];
      case 'drop': return [hit(one(knock, r), 0.16, 0.95)];
      case 'refuse': { const t = one(thud, r); return [hit(t, 0.2, 1.45), hit(t, 0.15, 1.32, { at: 0.11 })]; }
      case 'roll': return [];
      case 'land': case 'seat': {
        // How hard it comes down: its weight by how far its middle falls, going over from the height its face tells of.
        const size = sizeOf(w), high = w.cubes / w.area, was = high <= 1 && w.area <= 3 ? w.area : Math.sqrt(w.area), fall = c === 'seat' ? 0.2 : (Math.hypot(was, high) - high) / 2;
        const slam = clamp(Math.log2((w.cubes * Math.max(0.05, fall)) / 0.2) / 4.04, 0, 1), rate = (0.86 / size ** 0.25) * near(r, 0.03), t = one(thud, r);
        return [
          hit(t, 0.36, rate), hit(t, 0.18 + 0.34 * Math.max(Math.log2(size) / 3, slam), rate * 0.55, { low: 140 }), hit(one(knock, r), 0.25 + 0.05 * slam, rate * 0.95, { low: 3200 }),
          ...(slam > 0.3 ? [hit(one(rubble, r), (0.3 * (slam - 0.3)) / 0.7, rate * 0.85, { at: 0.045 + 0.035 * r() })] : []),
        ];
      }
      case 'slide': {
        const drag = Math.max(0.25, w.ms / 1000), h = clamp((w.cubes - 1.5) / 4, 0, 1), rate = 1.15 / Math.cbrt(w.cubes);
        return [{ clip: drags, from: 5.15, long: 3.3, rate: rate * 1.1, drag, gain: 1 - h }, { clip: drags, from: 0.35, long: 4, rate, drag, gain: 1.2 * h }].filter((s) => s.gain > 0.01);
      }
      case 'crush': { const t = one(thud, r); return [{ ...smash, rate: 0.88, gain: 0.24 }, hit(t, 0.3, 0.55), hit(t, 0.3, 0.3, { low: 140 }), { ...tumble, gain: 0.15, at: 0.16 }]; }
      case 'win': return [{ ...smash, rate: 0.5, gain: 0.3 }, hit(one(thud, r), 0.32, 0.45), { ...rockfall, rate: 0.82, gain: 0.24, at: 0.28, long: 3.6, damp: 0.7 }];
      case 'lose': return [hit(one(thud, r), 0.32, 0.45), hit(one(rubble, r), 0.12, 0.7, { at: 0.2 })];
      case 'turn': return [hit(one(thud, r), 0.09, 1.1, { low: 1400 })];
      default: return undefined;
    }
  } };
}

/** Sung notes, the deeper the bigger the piece, never one of the last four again. Offsets are those of the one file they share. */
export function stabs(url: string): Kit {
  const cut = (from: number, long: number) => ({ clip: url, from: Math.max(0, from - 0.02), long: long + 0.02 });
  /** Seventeen, high to low. */
  const NOTES = ([[7.41, 0.2], [1.2, 0.11], [4.55, 0.12], [0.1, 0.12], [0.84, 0.11], [3.06, 0.12], [6.96, 0.2], [2.69, 0.12], [1.95, 0.12], [4.92, 0.12], [5.29, 0.12], [4.18, 0.12], [0.47, 0.12], [3.43, 0.12], [2.32, 0.12], [1.56, 0.14], [3.8, 0.13]] as const).map(([a, b]) => cut(a, b));
  const BRIGHT = [...NOTES.slice(0, 4), ...Array.from({ length: 12 }, (_, i) => cut(14.63 + 0.37 * i, 0.12))];
  const PHRASES = ([[19.07, 0.48], [19.8, 0.32], [20.37, 0.3], [20.92, 0.29], [21.46, 0.31], [22.02, 0.45], [22.72, 0.31], [23.28, 0.33], [23.86, 0.33], [24.44, 0.3], [24.99, 0.3], [25.54, 0.31]] as const).map(([a, b]) => cut(a, b));
  const PAIRS = [cut(7.86, 0.44), cut(10.65, 0.72), cut(9.99, 0.41)], CRUSH = cut(13.75, 0.63), WIN = cut(5.66, 0.42), LOSE = cut(12.76, 0.74);
  let heard: unknown[] = [];
  const fresh = (of: readonly ReturnType<typeof cut>[], r: Rand): ReturnType<typeof cut> => { const left = of.filter((s) => !heard.includes(s)), s = one(left.length ? left : of, r); heard = [s, ...heard].slice(0, 4); return s; };
  const note = (w: Weight, r: Rand): ReturnType<typeof cut> => {
    const size = sizeOf(w), t = clamp(Math.log(size) / Math.log(12), 0, 1);
    if (size < 1.15) return fresh(BRIGHT, r);
    const from = clamp(Math.round(t * 16) - 2, 0, 12);
    return fresh(NOTES.slice(from, from + 5), r);
  };
  return { files: [url], ease: 3, cue(c: Cue, w: Weight, r: Rand): readonly Strike[] | undefined {
    switch (c) {
      case 'select': return [{ ...note(w, r), gain: 1 }];
      case 'drop': return [{ ...note(w, r), gain: 1, rate: 0.94, low: 2400 }];
      case 'refuse': return [{ ...NOTES[15]!, gain: 1, low: 1200 }, { ...NOTES[16]!, gain: 0.73, low: 1000, at: 0.11 }];
      // The run of notes stuttered on the way over: the landing is its sound.
      case 'roll': return [];
      case 'land': case 'seat': {
        const size = sizeOf(w), t = Math.log(size) / Math.log(12);
        if (size >= 6 && r() < 0.5) return [{ ...PAIRS[size >= 10 ? 2 : size >= 8 ? 1 : 0]!, gain: 1 }];
        return [{ ...(r() < 0.35 ? fresh(PHRASES.slice(...(t < 0.12 ? [0, 6] : t < 0.5 ? [4, 8] : [8, 12])), r) : note(w, r)), gain: 1 }];
      }
      case 'crush': return [{ ...CRUSH, gain: 1, at: 0.04 }];
      case 'win': return [{ ...WIN, gain: 1 }];
      case 'lose': return [{ ...LOSE, gain: 1 }];
      default: return undefined;
    }
  } };
}
