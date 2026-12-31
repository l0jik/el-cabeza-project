/**
 * The game's sounds, written out: each is a few notes, and a note is a recipe that fills a
 * buffer when it is needed. Nothing here knows about Web Audio, so all of it can be tested.
 */
import { contact, dead, live, powerDown, strain } from './current';
import { MATTER, type Matter } from './substances';
import { between, clamp, mix, Tape, type Rand } from './synth';
import type { Timbre as Voice } from './voice';

export interface Note { at: number; make(rate: number, rand: Rand): Float32Array<ArrayBuffer> }
export type Score = readonly Note[];

/** Loudness aimed at, in dB (see Tape.finish), before levels and room. One place, so substances stay level with each other. */
export const LOUD = { land: -26, seat: -35, roll: -41.5, slide: -39, crush: -21.5, crack: -25, bounce: -33, through: -27.5, breath: -36.5, select: -32.5, drop: -37, refuse: -31.5, turn: -34, danger: -34.5, tick: -42.5, win: -27.5 } as const;
/** A heavier piece is louder too, but mostly it is lower and longer. */
export const heavier = (cubes: number): number => 1.7 * Math.log2(cubes);
const cubesOf = (n: number): number => clamp(Math.round(n), 1, 8);
const jitter = (rand: Rand, by: number): number => 1 + by * (rand() * 2 - 1);

/** How low and how long a piece of this size rings: mass and the face it lands on. */
export const pitchFor = (cubes: number, area: number): number => cubes ** -0.26 * area ** -0.2;
export const ringFor = (cubes: number): number => cubes ** 0.28;

/** One contact with the board. Never twice alike: where it is struck decides which modes speak. */
function strike(t: Tape, m: Matter, at: number, hz: number, stretch: number, contact: number, gain: number): void {
  const { ratios, gains, tau, damp } = m.body;
  for (let i = 0; i < ratios.length; i++) {
    const f = hz * ratios[i]! * jitter(t.rand, 0.006), soft = 1 / (1 + (2.2 * f * contact) ** 2);
    t.ring(at, f, gain * gains[i]! * soft * jitter(t.rand, 0.35), tau * stretch * ratios[i]! ** -damp);
  }
}

export function landing(v: Voice, cubes: number, area: number, drop: boolean, ease = 0): Score {
  const m = MATTER[v.substance], n = cubesOf(cubes), a = clamp(area, 1, n), pitch = (v.pitch ?? 1) * pitchFor(n, a), stretch = ringFor(n);
  return [{ at: 0, make(rate, rand) {
    const big = Math.log2(n) / 3, thud = m.thud.tau * stretch, tone = m.body.tau * stretch;
    const t = new Tape(rate, 0.03 + Math.max(tone * 9, thud * 7, m.sigh?.seconds ?? 0, 0.12), rand);
    const hz = m.body.hz * pitch * jitter(rand, 0.02), contact = (m.contact / 1000) * n ** 0.15 * (drop ? 1 : 3);
    strike(t, m, 0, hz, stretch, contact, 1);
    // A face never meets the board all at once: its other corners follow within a few hundredths of a second.
    if (drop) for (let i = 0, at = 0, g = 0.5, more = Math.round(rand() * 1.3 + a * 0.3); i < more; i++, g *= 0.55) {
      at += (0.005 + 0.011 * rand()) * n ** 0.25;
      strike(t, m, at, hz * jitter(rand, 0.05), stretch * 0.8, contact, g);
    }
    const low = v.pitch ?? 1;
    t.thump(0, m.thud.from * low * n ** -0.13, m.thud.to * low * n ** -0.17, m.thud.gain * mix(0.35, 1, big) * (drop ? 1 : 0.5), thud);
    const { touch, grit, sigh } = m;
    t.hiss(0, (touch.ms / 1000) * 3 * stretch, 'band', () => touch.hz * low * n ** -0.12, touch.q, touch.gain * (drop ? 1 : 0.6), (x) => Math.min(1, x * 30) * Math.exp(-4.5 * x) * (1 - x));
    // Air pressed out from under a wide face.
    if (a > 1 && drop) t.hiss(0, 0.09, 'low', () => 340, 0.6, 0.09 * Math.log2(a), (x) => Math.min(1, x * 8) * (1 - x) ** 2);
    if (grit && drop) for (let i = Math.round(grit.count * mix(0.7, 1.6, big)); i > 0; i--) t.ring(grit.seconds * rand() ** 1.6, between(grit.lo, grit.hi, rand()) * n ** -0.08, grit.gain * (0.3 + 0.7 * rand()), grit.tau * (0.6 + 0.8 * rand()));
    if (sigh && drop) t.hiss(0.01, sigh.seconds, 'band', (x) => mix(sigh.from, sigh.to, x), 0.9, sigh.gain * mix(0.7, 1.3, big), (x) => Math.min(1, x * 10) * (1 - x) ** 2);
    return t.finish((drop ? LOUD.land : LOUD.seat) + heavier(n) + (rand() - 0.5) - ease);
  } }];
}

/** The rub of a piece on its way: it follows the move's own speed, which rises and falls evenly. */
export function moving(v: Voice, cubes: number, ms: number, slide: boolean): Score {
  const m = MATTER[v.substance], heard = slide ? 1 : m.roll * (v.roll ?? 1), n = cubesOf(cubes);
  if (heard <= 0) return [];
  if (v.manner === 'drawing') return [{ at: 0, make: pencil(clamp(ms / 1000, 0.08, 4), (slide ? LOUD.slide : LOUD.roll) + heavier(n)) }];
  return [{ at: 0, make(rate, rand) {
    const seconds = clamp(ms / 1000, 0.08, 4), { rub, body } = m, t = new Tape(rate, seconds + 0.03, rand);
    const speed = (x: number): number => 1 - Math.abs(2 * x - 1), low = (v.pitch ?? 1) * n ** -0.33;
    const bumps = Array.from({ length: Math.ceil(seconds * 26) + 2 }, () => 1 - rub.rough * rand());
    const uneven = (x: number): number => { const p = x * (bumps.length - 2), i = Math.floor(p), f = p - i; return mix(bumps[i]!, bumps[i + 1]!, f * f * (3 - 2 * f)); };
    const env = slide ? (x: number): number => Math.min(1, 2.6 * speed(x)) * uneven(x) : (x: number): number => Math.min(1, 9 * x, 9 * (1 - x)) * mix(0.45, 1, speed(x)) * uneven(x);
    t.hiss(0, seconds, 'band', (x) => rub.hz * low * mix(0.75, 1.2, speed(x)) * (slide ? 0.72 : 1), rub.q, 0.12, env);
    // Creaks: the edge it turns on holds, slips, and holds again.
    if (!slide && rub.creaks) for (let at = 0.02; at < seconds - 0.03; at += (0.5 + rand()) / (rub.creaks * mix(0.6, 1.3, speed(at / seconds)))) {
      const g = rub.creak * 0.35 * env(at / seconds) * (0.3 + 0.7 * rand());
      for (let i = 0; i < 2; i++) t.ring(at, body.hz * 0.72 * n ** -0.3 * (v.pitch ?? 1) * body.ratios[i]! * jitter(rand, 0.04), g * body.gains[i]!, body.tau * 0.35);
    }
    return t.finish((slide ? LOUD.slide : LOUD.roll) + heavier(n) + 20 * Math.log10(heard));
  } }];
}

export function crushing(v: Voice): Score {
  if (v.manner === 'drawing') return [{ at: 0, make: stamp(LOUD.crush) }];
  const m = MATTER[v.substance], low = v.pitch ?? 1, { crack } = m;
  const out: Note[] = [{ at: 0, make(rate, rand) {
    const t = new Tape(rate, 0.05 + Math.max(m.thud.tau * 12, m.body.tau * 9), rand), hz = m.body.hz * low * 0.55;
    strike(t, m, 0, hz, 1.7, m.contact / 700, 1);
    strike(t, m, 0.014, hz * 0.84, 1.6, m.contact / 700, 0.7);
    // The board gives, and a phone that cannot play the thump still plays its octave.
    t.thump(0, m.thud.from * low * 0.95, m.thud.to * low * 0.72, 1.5 + m.thud.gain * 0.6, m.thud.tau * 1.7, undefined, [1, 0.35, 0.12]);
    // What is only light falls away instead of breaking.
    if (v.substance === 'digital') t.thump(0.01, 260 * low, 46 * low, 1.6, 0.16, 0.13, [1, 0.5, 0.33, 0.25]);
    return t.finish(LOUD.crush, 0.95);
  } }, { at: 0.024, make(rate, rand) {
    // Fragments: thick at first, then the last few.
    const t = new Tape(rate, crack.seconds + 0.1, rand);
    for (let i = 0; i < crack.count; i++) {
      const u = rand() ** 2.3, f = between(crack.lo, crack.hi, rand()) * low;
      t.ring(u * crack.seconds, f, 0.42 * (1 - u) ** 1.5 * (0.25 + 0.75 * rand()), crack.tau * (0.5 + rand()));
    }
    t.hiss(0, crack.seconds * 0.8, 'band', (x) => between(crack.from, crack.to, x) * low, 0.8, crack.crunch * 0.5, (x) => Math.min(1, x * 60) * (1 - x) ** 3);
    return t.finish(LOUD.crack, 0.4);
  } }];
  for (let i = 0; i < m.bounces; i++) {
    const [part] = landing(v, 3 - Math.min(2, i), 1, true, LOUD.land - LOUD.bounce + i * 3);
    out.push({ at: [0.1, 0.205, 0.285, 0.34][i]!, make: part!.make });
  }
  return out;
}

/** Into the black hole and out of its partner: everything sinks, then a breath. Nothing in it climbs. */
export function passage(v: Voice): Score {
  const low = v.pitch ?? 1;
  return [{ at: 0, make(rate, rand) {
    const t = new Tape(rate, 0.95, rand), swallow = (x: number): number => Math.min(1, x * 2.2) ** 2 * Math.min(1, (1 - x) * 7);
    t.hiss(0, 0.62, 'band', (x) => between(1500, 130, x ** 0.7) * low, 1.6, 0.34, swallow);
    for (const [from, to, g] of [[118, 41, 0.3], [177, 62, 0.16], [251, 88, 0.09]] as const) t.thump(0.05, from * low, to * low, g, 0.13, 0.24, [1, 0.4]);
    return t.finish(LOUD.through);
  } }, { at: 0.58, make(rate, rand) {
    const t = new Tape(rate, 0.64, rand);
    t.hiss(0, 0.62, 'band', (x) => between(760, 240, x) * low, 0.8, 0.1, (x) => Math.min(1, x * 6) * (1 - x) ** 2);
    return t.finish(LOUD.breath);
  } }];
}

const tone = (m: Matter, hz: number, loud: number, long = 1): Note['make'] => (rate, rand) => {
  const { ratios, gains, tau, soft } = m.note, t = new Tape(rate, tau * long * 6 + 0.05, rand);
  for (let i = 0; i < ratios.length; i++) t.ring(0, hz * ratios[i]! * jitter(rand, 0.0015), gains[i]! * jitter(rand, 0.2), tau * long * ratios[i]! ** -0.8, soft);
  // The mallet: a breath of the substance's own touch.
  t.hiss(0, 0.03, 'band', () => m.touch.hz, 0.8, 0.05, (x) => Math.min(1, x * 6) * (1 - x) ** 2);
  return t.finish(loud, 0.5);
};

export function turnCue(v: Voice): Score {
  if (v.substance === 'digital') return [{ at: 0, make: live(LOUD.turn) }];
  const own = MATTER[v.substance], p = v.pitch ?? 1;
  if (v.hushed) {
    const m = { ...own, note: { ...own.note, gains: own.note.gains.map((g, i) => (i ? g * 0.25 : g)), soft: 0.014 } }, loud = LOUD.turn - 8;
    return [{ at: 0, make: tone(m, own.turn[0] * p * 0.75, loud - 2, 0.55) }, { at: 0.16, make: tone(m, own.turn[1] * p * 0.75, loud, 0.75) }];
  }
  const m = own;
  return [{ at: 0, make: tone(m, m.turn[0] * p, LOUD.turn - 2, 0.7) }, { at: 0.13, make: tone(m, m.turn[1] * p, LOUD.turn) }];
}

/** Two slow low swells a semitone apart, with enough overtones to be heard on a phone. */
export function warning(v: Voice): Score {
  if (v.substance === 'digital') return [{ at: 0, make: strain(LOUD.danger) }];
  const p = clamp(v.pitch ?? 1, 0.8, 1.25), swell = (hz: number, loud: number): Note['make'] => (rate, rand) => {
    const t = new Tape(rate, 0.9, rand);
    for (const [ratio, g] of [[1, 1], [2, 0.62], [3, 0.3], [4.02, 0.12]] as const) t.ring(0, hz * ratio * jitter(rand, 0.0015), g * jitter(rand, 0.15), 0.17 / ratio ** 0.4, 0.05);
    return t.finish(loud, 0.5);
  };
  return [{ at: 0, make: swell(110 * p, LOUD.danger) }, { at: 0.24, make: swell(103.83 * p, LOUD.danger - 1) }];
}

/** A finger on the piece: the smallest contact it can make. */
export function touching(v: Voice, down = false): Score {
  const m = MATTER[v.substance], p = (v.pitch ?? 1) * (down ? 0.86 : 1), loud = down ? LOUD.drop : LOUD.select;
  if (v.substance === 'digital') return [{ at: 0, make: contact(loud, down ? 0.7 : 1) }];
  if (v.manner === 'typewriter') return [{ at: 0, make: key(loud) }];
  if (v.manner === 'drawing') return [{ at: 0, make: pencil(0.05, loud) }];
  return [{ at: 0, make(rate, rand) {
    const t = new Tape(rate, 0.02 + m.body.tau * 5, rand);
    strike(t, m, 0, m.body.hz * p * 1.12 * jitter(rand, 0.02), 0.6, m.contact / 1000, 1);
    t.thump(0, m.thud.from * p, m.thud.to * p, m.thud.gain * 0.1, m.thud.tau * 0.5);
    return t.finish(loud, 0.35);
  } }];
}

/** A typewriter's key: the type on the paper, the lever behind it, the platen under both. */
const key = (loud: number): Note['make'] => (rate, rand) => {
  const t = new Tape(rate, 0.12, rand), away = (x: number): number => Math.min(1, x * 40) * (1 - x) ** 3;
  t.hiss(0, 0.035, 'band', () => between(3200, 4100, rand()), 1.4, 0.4, away);
  t.hiss(0.012, 0.055, 'band', () => 900, 1.6, 0.26, away);
  t.thump(0, 175, 150, 0.4, 0.014);
  return t.finish(loud, 0.4);
};
/** Graphite over paper that has a grain. */
const pencil = (seconds: number, loud: number): Note['make'] => (rate, rand) => {
  const t = new Tape(rate, seconds + 0.03, rand), grain = Array.from({ length: Math.ceil(seconds * 90) + 2 }, () => 0.35 + 0.65 * rand());
  const f = between(2300, 3100, rand());
  t.hiss(0, seconds, 'band', (x) => f * mix(0.85, 1.15, x), 0.9, 0.2, (x) => Math.min(1, x * 14, (1 - x) * 8) * grain[Math.floor(x * (grain.length - 2))]!);
  t.thump(0, 260, 200, 0.05, 0.008);
  return t.finish(loud, 0.3);
};
/** A rubber stamp: the pad gives, the desk under it answers. */
const stamp = (loud: number): Note['make'] => (rate, rand) => {
  const t = new Tape(rate, 0.32, rand);
  t.thump(0, 128, 74, 1, 0.045, 0.02, [1, 0.4, 0.15]);
  t.hiss(0, 0.05, 'band', () => 620, 0.7, 0.4, (x) => Math.min(1, x * 14) * (1 - x) ** 2);
  t.hiss(0.085, 0.05, 'band', () => 1900, 0.8, 0.07, (x) => Math.min(1, x * 5) * (1 - x));
  return t.finish(loud, 0.9);
};

/** A soft no: two dull knocks, the second a little lower. */
export function refusal(v: Voice): Score {
  if (v.substance === 'digital') return [{ at: 0, make: dead(LOUD.refuse) }];
  const m = MATTER[v.substance], p = v.pitch ?? 1, knock = (hz: number, loud: number): Note['make'] => (rate, rand) => {
    const t = new Tape(rate, 0.2, rand);
    t.thump(0, hz * 1.12, hz, 1, 0.026, 0.012, [1, 0.3, 0.1]);
    strike(t, m, 0, Math.min(m.body.hz * 0.5, 560) * p, 0.7, 0.0011, 0.5);
    return t.finish(loud, 0.4);
  };
  return [{ at: 0, make: knock(233 * p, LOUD.refuse) }, { at: 0.11, make: knock(208 * p, LOUD.refuse - 1.5) }];
}

/** A switch the size of a fingernail. On is a shade higher than off. */
export function ticking(v: Voice, on?: boolean): Score {
  if (v.substance === 'digital') return [{ at: 0, make: contact(LOUD.tick, on === false ? 0.6 : 0.8) }];
  const m = MATTER[v.substance], hz = clamp(m.body.hz * 1.9, 1300, 3600) * (on === undefined ? 1 : on ? 1.12 : 0.84);
  return [{ at: 0, make(rate, rand) {
    const t = new Tape(rate, 0.05, rand);
    for (const [at, g] of [[0, 0.5], [on === undefined ? 0 : 0.014, 1]] as const) for (let i = 0; i < 3; i++) t.ring(at, hz * m.body.ratios[i]! * jitter(rand, 0.012), g * m.body.gains[i]!, 0.0042 / (i + 1));
    return t.finish(LOUD.tick, 0.09);
  } }];
}

/** The win: the substance's own figure. For the one who lost, only its first two notes, backwards and lower. */
export function ending(v: Voice, mine: boolean): Score {
  if (v.substance === 'digital') return [{ at: 0, make: powerDown(LOUD.win - (mine ? 0 : 4), mine) }];
  const m = MATTER[v.substance], p = v.pitch ?? 1, own = (v.figure?.length ? v.figure.slice(0, 5) : m.figure).map((f) => f * (v.figure ? 1 : p));
  if (v.manner === 'drawing' && mine) return [{ at: 0, make: stamp(LOUD.win + 1) }, { at: 0.34, make: stamp(LOUD.win + 2) }, { at: 0.72, make: bell(1568, LOUD.win - 1) }];
  if (v.manner === 'typewriter' && mine) return [...[0, 0.11, 0.2, 0.33].map((at) => ({ at, make: key(LOUD.win - 3) })), { at: 0.62, make: bell(2093, LOUD.win - 1) }];
  const notes = mine ? own : own.slice(0, 2).reverse().map((f) => (f > 400 ? f / 2 : f)), pace = m.pace * (mine ? 1 : 1.7), last = notes.length - 1;
  const out: Note[] = notes.map((f, i) => ({ at: i * pace, make: tone(m, f, LOUD.win - (mine ? 0 : 4) - (i < last ? 2 : 0), i < last ? 1 : 1.6) }));
  // The last note settles on the one it came from.
  if (mine && notes.length > 1) out.push({ at: last * pace, make: tone(m, notes[0]!, LOUD.win - 7, 1.6) });
  return out;
}

/** The small bell on a desk or at the end of a line: struck once, and let ring. */
const bell = (hz: number, loud: number): Note['make'] => (rate, rand) => {
  const t = new Tape(rate, 1.6, rand);
  for (const [ratio, g, tau] of [[1, 1, 0.34], [1.004, 0.5, 0.3], [2.76, 0.28, 0.13], [5.4, 0.1, 0.05]] as const) t.ring(0, hz * ratio, g, tau, 0.0006);
  return t.finish(loud, 0.4);
};

// What is heard now and then in a background.
export const drip = (): Score => [{ at: 0, make(rate, rand) {
  const t = new Tape(rate, 0.12, rand), f = between(900, 2600, rand());
  t.ring(0, f, 0.6, 0.012); t.thump(0.012, f * 0.55, f * 0.8, 0.4, 0.013, 0.02);
  return t.finish(-49 + 7 * rand(), 0.06);
} }];
/** Electricity finding a short way: grains, muffled by distance. */
export const misfire = (): Score => [{ at: 0, make(rate, rand) {
  const t = new Tape(rate, 0.7, rand), n = 8 + Math.round(rand() * 14);
  for (let i = 0; i < n; i++) t.ring(0.02 + 0.5 * rand() ** 1.5, between(240, 1050, rand()), 0.2 + 0.8 * rand(), 0.0035);
  t.thump(0, 52, 38, 0.35, 0.08);
  return t.finish(-41 + 5 * rand(), 0.08);
} }];
/** Wood or plaster easing by a hair. */
export const settling = (): Score => [{ at: 0, make(rate, rand) {
  const t = new Tape(rate, 0.4, rand);
  for (let i = 0; i < 3; i++) t.ring(0.09 * i * rand(), between(260, 620, rand()), 1 / (i + 1), 0.012);
  return t.finish(-50 + 4 * rand(), 0.06);
} }];
export const relay = (): Score => [{ at: 0, make(rate, rand) {
  const t = new Tape(rate, 0.2, rand);
  for (const at of [0, 0.055 + 0.02 * rand()]) { t.ring(at, 1250 * (0.95 + 0.1 * rand()), 0.7, 0.004); t.ring(at, 310, 0.8, 0.012); }
  return t.finish(-49 + 3 * rand(), 0.05);
} }];
export const steps = (): Score => [{ at: 0, make(rate, rand) {
  const n = 5 + Math.round(rand() * 4), pace = 0.52 + 0.1 * rand(), t = new Tape(rate, n * pace + 0.2, rand);
  for (let i = 0; i < n; i++) t.hiss(i * pace + 0.02 * rand(), 0.06, 'band', () => 900, 1.2, 0.3 * Math.sin((Math.PI * (i + 0.5)) / n), (x) => Math.min(1, x * 12) * (1 - x) ** 3);
  return t.finish(-47, 0.05);
} }];

/** A till three aisles away: keys, a bell, the drawer. */
export const till = (): Score => [{ at: 0, make(rate, rand) {
  const n = 4 + Math.round(rand() * 3), t = new Tape(rate, n * 0.3 + 1.6, rand), away = (x: number): number => Math.min(1, x * 20) * (1 - x) ** 3;
  let at = 0;
  for (let i = 0; i < n; i++) { t.hiss(at, 0.03, 'band', () => 1450, 2.5, 0.35, away); t.thump(at, 210, 170, 0.12, 0.012); at += mix(0.16, 0.32, rand()); }
  for (const [ratio, g, tau] of [[1, 0.3, 0.3], [2.76, 0.1, 0.12], [5.4, 0.03, 0.05]] as const) t.ring(at + 0.05, 2630 * ratio * 0.72, g, tau, 0.001);
  t.hiss(at + 0.12, 0.24, 'low', () => 800, 0.7, 0.3, (x) => Math.min(1, x * 3) * (1 - x));
  t.thump(at + 0.34, 130, 90, 0.35, 0.03);
  return t.finish(-48, 0.05);
} }];
/** Someone on the radio two rooms off: the tone that opens the line, a voice past understanding, the tone that shuts it. */
export const radio = (): Score => [{ at: 0, make(rate, rand) {
  const talk = mix(1.4, 3, rand()), t = new Tape(rate, talk + 1, rand), tone = (at: number, hz: number): void => t.hiss(at, 0.24, 'band', () => hz, 90, 0.16, (x) => Math.min(1, x * 12, (1 - x) * 12));
  tone(0, 2525);
  for (let at = 0.34; at < 0.3 + talk; at += mix(0.09, 0.2, rand())) t.hiss(at, mix(0.08, 0.2, rand()), 'band', () => between(520, 1500, rand()), 3.5, 0.25 + 0.4 * rand(), (x) => Math.sin(Math.PI * x) ** 0.7);
  tone(talk + 0.5, 2475);
  return t.finish(-49, 0.05);
} }];
/** Slow chords, one after another, that come up and go again like light behind a blind. */
const CHORDS = [[50, 57, 62, 65, 69], [46, 53, 58, 62, 69], [43, 50, 55, 58, 65], [45, 52, 57, 61, 64]] as const;
const midi = (n: number): number => 440 * 2 ** ((n - 69) / 12);
export const pad = (n = 0): Score => CHORDS[n % CHORDS.length]!.map((m, i) => ({ at: i * 0.02, make(rate, rand) {
  const t = new Tape(rate, 9.5, rand), f = midi(m);
  for (const [ratio, g] of [[1, 1], [2, 0.34], [3, 0.12], [4, 0.04]] as const) for (const cents of [-6, 5]) t.swell(0, 9.4, f * ratio * 2 ** ((cents + rand()) / 1200), g, 0.42);
  return t.finish(-45 - i * 0.5, 0.06);
} }));
/** One string, bent with the left hand, from a window across the street. */
const TUNES = [[62, 65, 67, 65], [69, 67, 65, 62], [57, 62, 60], [65, 67, 69, 74, 72]] as const;
export const strings = (n = 0): Score => [{ at: 0, make(rate, rand) {
  const tune = TUNES[(n * 3 + Math.floor(rand() * 2)) % TUNES.length]!, t = new Tape(rate, tune.length * 0.95 + 2.6, rand);
  let at = 0;
  for (const m of tune) {
    const f = midi(m), up = rand() < 0.5 ? 1.0595 : 1.122, long = mix(1.3, 2.1, rand()), bend = (x: number): number => f * mix(1, up, clamp((x - 0.18) * 6, 0, 1) * clamp((0.62 - x) * 6, 0, 1)) * (1 + 0.006 * Math.sin(x * long * 2 * Math.PI * 5.4) * clamp(x * 3 - 0.6, 0, 1));
    t.sing(at, long, bend, 0.5, [1, 0.26, 0.09]);
    t.hiss(at, 0.03, 'band', () => 2100, 1, 0.08, (x) => (1 - x) ** 2);
    at += mix(0.55, 1.15, rand());
  }
  return t.finish(-44, 0.08);
} }];
/** Two seconds of a wall clock, to go round. */
export const ticktock = (): Score => [{ at: 0, make(rate, rand) {
  const t = new Tape(rate, 2, rand), away = (x: number): number => Math.min(1, x * 30) * (1 - x) ** 3;
  t.hiss(0, 0.022, 'band', () => 1900, 5, 0.5, away); t.hiss(0, 0.03, 'band', () => 690, 2, 0.32, away);
  t.hiss(1, 0.03, 'band', () => 1350, 4, 0.52, away); t.hiss(1, 0.045, 'band', () => 520, 2, 0.4, away);
  return t.finish(-51, 0.0394);
} }];
/** On the hour: the four phrases of the melody, without the strokes. */
export const chimes = (): Score => [[4, 2, 0, -5], [0, 2, 4, 0], [4, 0, 2, -5], [-5, 2, 4, 0]].map((phrase, k) => ({ at: k * 3.43, make(rate, rand) {
  const t = new Tape(rate, 5.2, rand);
  phrase.forEach((step, i) => { const f = 659.26 * 2 ** (step / 12); for (const [ratio, g, tau] of [[1, 1, 0.5], [2, 0.42, 0.3], [2.98, 0.16, 0.16], [5.1, 0.05, 0.06]] as const) t.ring(i * 0.62, f * ratio, g, tau * (i === 3 ? 1.5 : 1), 0.002); });
  return t.finish(-43, 0.08);
} }));

/** By name, so that a worker can be asked for them. */
export const SCORES = { landing, moving, crushing, passage, touching, refusal, turnCue, warning, ticking, ending, drip, misfire, settling, relay, steps, till, radio, pad, strings, ticktock, chimes };
type Scores = typeof SCORES;
/** A score's name and what it needs to know. */
export type Ask = { [K in keyof Scores]: [K, ...Parameters<Scores[K]>] }[keyof Scores];
