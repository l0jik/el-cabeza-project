/**
 * What a world made of light and current says where others strike a note: contacts, static, mains
 * hum. No melody, nothing that rings on, and nothing that climbs.
 */
import { between, Tape, type Rand } from './synth';

type Make = (rate: number, rand: Rand) => Float32Array<ArrayBuffer>;
const away = (x: number): number => Math.min(1, x * 30) * (1 - x) ** 3;

/** Static: grains too short to have a pitch, thick at first. */
function crackle(t: Tape, at: number, seconds: number, count: number, lo: number, hi: number, gain: number): void {
  for (let i = 0; i < count; i++) {
    const u = t.rand() ** 1.7;
    t.hiss(at + u * seconds, 0.0015 + 0.004 * t.rand(), 'band', () => between(lo, hi, t.rand()), 0.9, gain * (1 - 0.7 * u) * (0.3 + 0.7 * t.rand()), away);
  }
}
/** Mains hum that comes up by itself and is gone; its overtones carry it on a phone. */
function hum(t: Tape, at: number, seconds: number, hz: number, gain: number, top: number): void {
  for (const [k, g] of [[1, 1], [2, 0.8], [3, 0.45], [4, 0.28], [6, 0.12]] as const) for (const off of [0.994, 1.007]) t.swell(at, seconds, hz * k * off, gain * g, top);
}

/** A contact closing: a finger on the piece, a switch. */
export const contact = (loud: number, dull = 1): Make => (rate, rand) => {
  const t = new Tape(rate, 0.05, rand);
  t.hiss(0, 0.007, 'band', () => 4200 * dull * (0.9 + 0.2 * rand()), 0.8, 0.5, away);
  t.hiss(0.004, 0.02, 'band', () => 900 * dull, 0.8, 0.22, away);
  return t.finish(loud, 0.35);
};
/** The line is yours: current comes through the floor, with a little static on it. */
export const live = (loud: number): Make => (rate, rand) => {
  const t = new Tape(rate, 0.5, rand);
  hum(t, 0, 0.46, 55, 0.3, 0.16);
  crackle(t, 0.01, 0.16, 11, 900, 3600, 0.3);
  return t.finish(loud, 0.5);
};
/** The same line under strain: two low throbs, rough, the second lower. */
export const strain = (loud: number): Make => (rate, rand) => {
  const t = new Tape(rate, 1, rand);
  hum(t, 0, 0.42, 58, 0.34, 0.3); hum(t, 0.4, 0.56, 52, 0.34, 0.25);
  crackle(t, 0.02, 0.8, 16, 500, 1800, 0.22);
  return t.finish(loud, 0.5);
};
/** No contact: two dead clicks. */
export const dead = (loud: number): Make => (rate, rand) => {
  const t = new Tape(rate, 0.24, rand);
  for (const [at, hz, g] of [[0, 520, 0.5], [0.1, 400, 0.4]] as const) { t.hiss(at, 0.045, 'band', () => hz, 0.7, g, away); t.thump(at, 118, 84, 0.3, 0.02); }
  return t.finish(loud, 0.4);
};
/** Everything powers down. For the winner it is the other side that goes dark: a discharge first, and longer. */
export const powerDown = (loud: number, mine: boolean): Make => (rate, rand) => {
  const long = mine ? 1.9 : 1.2, t = new Tape(rate, long + 0.1, rand);
  if (mine) crackle(t, 0, 0.55, 46, 700, 5200, 0.42);
  t.thump(0.02, mine ? 210 : 150, 34, 0.7, long / 5, long / 5, [1, 0.6, 0.38, 0.24, 0.12]);
  t.hiss(0, long * 0.7, 'band', (x) => between(mine ? 2400 : 1300, 120, x ** 0.6), 0.9, 0.16, (x) => Math.min(1, x * 12) * (1 - x) ** 2);
  return t.finish(loud, 0.8);
};
