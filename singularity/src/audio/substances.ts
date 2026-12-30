/** What each substance is made of, as far as the ear can tell. Pitches are for a single cube standing on one square. */
import type { Substance } from './voice';

export interface Matter {
  /** The piece itself: its lowest mode, the others as ratios, how loud each is, how long the lowest rings; `damp` is how much sooner high modes die. */
  body: { hz: number; ratios: readonly number[]; gains: readonly number[]; tau: number; damp: number };
  /** Milliseconds two surfaces stay pressed together: hard things click, soft things thud. */
  contact: number;
  /** The board under it. */
  thud: { from: number; to: number; tau: number; gain: number };
  /** The moment of touch. */
  touch: { hz: number; q: number; ms: number; gain: number };
  /** Crumbs that move on landing: how many, between which pitches, over how long (s). */
  grit?: { count: number; lo: number; hi: number; seconds: number; tau: number; gain: number };
  /** Something let out after landing: dust, steam. */
  sigh?: { from: number; to: number; seconds: number; gain: number };
  /** Rubbing on the board: the noise's pitch and width, how uneven it is (0..1), and creaks a second. */
  rub: { hz: number; q: number; rough: number; creaks: number; creak: number };
  /** How much of a roll is heard at all. */
  roll: number;
  /** Breaking: fragments, their pitches, how long each rings and all of them take, and the crunch beneath. */
  crack: { count: number; lo: number; hi: number; tau: number; seconds: number; crunch: number; from: number; to: number };
  /** Lumps that come to rest afterwards. */
  bounces: number;
  /** A tone made of the same stuff, for the turn and the win. */
  note: { ratios: readonly number[]; gains: readonly number[]; tau: number; soft: number };
  turn: readonly [number, number];
  figure: readonly number[];
  /** Seconds between the figure's notes. */
  pace: number;
}

export const MATTER: Record<Substance, Matter> = {
  wood: {
    body: { hz: 1500, ratios: [1, 1.58, 2.43, 3.6, 5.1], gains: [1, 0.55, 0.3, 0.15, 0.08], tau: 0.017, damp: 0.75 },
    contact: 0.22, thud: { from: 150, to: 88, tau: 0.036, gain: 1 }, touch: { hz: 520, q: 1.2, ms: 22, gain: 0.32 },
    rub: { hz: 820, q: 1, rough: 0.55, creaks: 34, creak: 0.5 }, roll: 1,
    crack: { count: 22, lo: 500, hi: 3200, tau: 0.008, seconds: 0.22, crunch: 0.3, from: 1500, to: 380 }, bounces: 4,
    note: { ratios: [1, 3.93, 9.2], gains: [1, 0.2, 0.05], tau: 0.26, soft: 0.002 }, turn: [392, 523.25], figure: [523.25, 783.99, 1046.5], pace: 0.18,
  },
  stone: {
    body: { hz: 640, ratios: [1, 1.71, 2.62, 3.7, 5.2, 6.9], gains: [1, 0.8, 0.6, 0.45, 0.3, 0.2], tau: 0.021, damp: 0.6 },
    contact: 0.18, thud: { from: 108, to: 62, tau: 0.075, gain: 2.2 }, touch: { hz: 900, q: 0.8, ms: 20, gain: 0.4 },
    grit: { count: 6, lo: 1200, hi: 5200, seconds: 0.07, tau: 0.0016, gain: 0.14 },
    rub: { hz: 420, q: 0.7, rough: 0.9, creaks: 60, creak: 0.35 }, roll: 0.45,
    crack: { count: 52, lo: 420, hi: 4200, tau: 0.005, seconds: 0.75, crunch: 0.55, from: 1300, to: 220 }, bounces: 3,
    note: { ratios: [1, 2.76, 5.4], gains: [1, 0.3, 0.1], tau: 0.32, soft: 0.003 }, turn: [220, 293.66], figure: [220, 293.66, 440], pace: 0.24,
  },
  glass: {
    body: { hz: 1900, ratios: [1, 1.53, 2.32, 3.4, 4.9], gains: [1, 0.5, 0.45, 0.25, 0.12], tau: 0.06, damp: 0.9 },
    contact: 0.07, thud: { from: 175, to: 112, tau: 0.032, gain: 0.8 }, touch: { hz: 3400, q: 0.8, ms: 6, gain: 0.12 },
    rub: { hz: 2300, q: 2.4, rough: 0.25, creaks: 5, creak: 0.3 }, roll: 0.5,
    crack: { count: 46, lo: 1800, hi: 8200, tau: 0.026, seconds: 0.6, crunch: 0.3, from: 5200, to: 1500 }, bounces: 2,
    note: { ratios: [1, 2.32, 4.25], gains: [1, 0.2, 0.06], tau: 0.42, soft: 0.004 }, turn: [659.26, 880], figure: [659.26, 880, 987.77, 1318.5], pace: 0.15,
  },
  metal: {
    body: { hz: 620, ratios: [1, 1.47, 2.09, 2.56, 3.39, 4.18, 5.43], gains: [1, 0.75, 0.62, 0.48, 0.36, 0.26, 0.18], tau: 0.036, damp: 0.7 },
    contact: 0.1, thud: { from: 132, to: 78, tau: 0.045, gain: 1.5 }, touch: { hz: 2700, q: 0.9, ms: 7, gain: 0.16 },
    rub: { hz: 1150, q: 1.6, rough: 0.35, creaks: 9, creak: 0.2 }, roll: 0.3,
    crack: { count: 14, lo: 620, hi: 4200, tau: 0.022, seconds: 0.3, crunch: 0.25, from: 2400, to: 500 }, bounces: 3,
    note: { ratios: [1, 2.09, 3.39, 5.43], gains: [1, 0.28, 0.14, 0.05], tau: 0.24, soft: 0.002 }, turn: [329.63, 440], figure: [220, 329.63, 440, 659.26], pace: 0.19,
  },
  concrete: {
    body: { hz: 330, ratios: [1, 1.9, 2.83, 4.3, 6.1], gains: [1, 0.7, 0.5, 0.35, 0.2], tau: 0.013, damp: 0.4 },
    contact: 0.4, thud: { from: 86, to: 50, tau: 0.085, gain: 2.6 }, touch: { hz: 700, q: 0.7, ms: 32, gain: 0.6 },
    grit: { count: 9, lo: 800, hi: 3600, seconds: 0.09, tau: 0.0018, gain: 0.2 },
    rub: { hz: 300, q: 0.6, rough: 1, creaks: 75, creak: 0.3 }, roll: 0.45,
    crack: { count: 60, lo: 300, hi: 3000, tau: 0.0045, seconds: 0.85, crunch: 0.8, from: 1100, to: 180 }, bounces: 3,
    note: { ratios: [1, 2, 3.01], gains: [1, 0.42, 0.16], tau: 0.2, soft: 0.006 }, turn: [146.83, 220], figure: [110, 164.81, 220], pace: 0.24,
  },
  plastic: {
    body: { hz: 980, ratios: [1, 1.49, 2.31, 3.2, 4.4], gains: [1, 0.8, 0.45, 0.3, 0.15], tau: 0.011, damp: 0.6 },
    contact: 0.15, thud: { from: 215, to: 160, tau: 0.018, gain: 0.5 }, touch: { hz: 2400, q: 0.8, ms: 6, gain: 0.25 },
    rub: { hz: 1300, q: 1.2, rough: 0.3, creaks: 16, creak: 0.25 }, roll: 0.6,
    crack: { count: 16, lo: 700, hi: 4600, tau: 0.007, seconds: 0.2, crunch: 0.2, from: 3000, to: 700 }, bounces: 4,
    note: { ratios: [1, 2.9, 5.2], gains: [1, 0.16, 0.05], tau: 0.15, soft: 0.002 }, turn: [523.25, 698.46], figure: [523.25, 659.26, 783.99, 1046.5], pace: 0.11,
  },
  paper: {
    body: { hz: 340, ratios: [1, 1.62, 2.7, 4.4], gains: [1, 0.5, 0.3, 0.12], tau: 0.013, damp: 0.5 },
    contact: 0.6, thud: { from: 152, to: 96, tau: 0.028, gain: 0.9 }, touch: { hz: 1700, q: 0.6, ms: 26, gain: 0.45 },
    grit: { count: 4, lo: 1800, hi: 6000, seconds: 0.05, tau: 0.0012, gain: 0.1 },
    rub: { hz: 2600, q: 0.7, rough: 0.8, creaks: 22, creak: 0.1 }, roll: 0.8,
    crack: { count: 70, lo: 1200, hi: 6500, tau: 0.0012, seconds: 0.45, crunch: 0.7, from: 3400, to: 900 }, bounces: 0,
    note: { ratios: [1, 2.7, 5.1], gains: [1, 0.25, 0.08], tau: 0.13, soft: 0.003 }, turn: [293.66, 392], figure: [392, 587.33, 783.99], pace: 0.17,
  },
  dust: {
    body: { hz: 175, ratios: [1, 1.6, 2.4], gains: [1, 0.4, 0.15], tau: 0.022, damp: 0.3 },
    contact: 1.4, thud: { from: 122, to: 68, tau: 0.08, gain: 1.6 }, touch: { hz: 420, q: 0.6, ms: 70, gain: 0.8 },
    sigh: { from: 4200, to: 2200, seconds: 0.35, gain: 0.05 },
    rub: { hz: 950, q: 0.5, rough: 0.5, creaks: 0, creak: 0 }, roll: 0.7,
    crack: { count: 40, lo: 900, hi: 4200, tau: 0.0014, seconds: 0.9, crunch: 0.8, from: 2600, to: 300 }, bounces: 2,
    note: { ratios: [1, 2, 3], gains: [1, 0.14, 0.05], tau: 0.36, soft: 0.02 }, turn: [246.94, 329.63], figure: [261.63, 329.63, 392, 523.25], pace: 0.17,
  },
  digital: {
    body: { hz: 6800, ratios: [1, 1.83, 2.76, 0.5], gains: [0.6, 0.4, 0.25, 0.3], tau: 0.0085, damp: 0.5 },
    contact: 0.02, thud: { from: 190, to: 122, tau: 0.03, gain: 0.75 }, touch: { hz: 5600, q: 0.6, ms: 9, gain: 0.55 },
    grit: { count: 7, lo: 3000, hi: 7600, seconds: 0.034, tau: 0.0006, gain: 0.55 },
    rub: { hz: 3200, q: 3, rough: 0.2, creaks: 14, creak: 0.12 }, roll: 0.35,
    crack: { count: 34, lo: 2400, hi: 8200, tau: 0.003, seconds: 0.4, crunch: 0.16, from: 2600, to: 220 }, bounces: 0,
    note: { ratios: [1, 2], gains: [1, 0.12], tau: 0.3, soft: 0.004 }, turn: [440, 587.33], figure: [440, 587.33, 659.26], pace: 0.17,
  },
};
