/** How the board becomes a bigger one: it strains three times, further each time, bursts, and shakes itself still. */
import type { Piece } from '../core/types';
import { clamp, lerp, smooth } from '../scene/ease';

/** The board Cabeza Nova is shown on, and played on. */
export const BIG = { rows: 14, cols: 13 } as const;
/** Seconds from choosing Cabeza Nova until the board gives way. */
export const POP = 1.35;
/** How far it is stretched by then. */
export const STRETCH = 1.3;

const PULLS: readonly (readonly [number, number])[] = [[0, 1], [0.1, 0.985], [0.32, 1.06], [0.46, 1.022], [0.72, 1.145], [0.88, 1.085], [POP, STRETCH]];
/** The old board, `late` for the direction that follows the other. */
export function strain(t: number, late = 0): number {
  const s = clamp(t - late * (1 - t / POP), 0, POP), i = Math.max(1, PULLS.findIndex(([at]) => s <= at)), [a, from] = PULLS[i - 1]!, [b, to] = PULLS[i]!;
  return lerp(from, to, smooth((s - a) / (b - a))) + 0.004 * smooth(s / POP) * Math.sin(s * 78);
}
/** The new one, `t` seconds after it burst out, from `from` of its own size. */
export const settle = (t: number, from: number): number => (t > 1.6 ? 1 : 1 + (from - 1) * Math.exp(-9 * t) + 0.075 * Math.exp(-4 * t) * Math.sin(15 * t) * (1 - t / 1.6));

/** Seconds a piece takes to come down on its new square. */
export const TOSS = 0.42;

/** The Opa shows that pieces may slide now: out towards the middle, and home again. In seconds after the board burst; the far one follows the near one. */
export const SLIDE = { out: 0.8, home: 2, takes: 0.62, squares: 2, later: 0.3 } as const;
export const SLIDDEN = SLIDE.home + SLIDE.later + SLIDE.takes;
/** How many squares it is from home. */
export function slid(p: Piece, t: number): number {
  if (p.type !== 'opa') return 0;
  const s = t - (p.owner === 'dark' ? SLIDE.later : 0), go = (from: number) => smooth(clamp((s - from) / SLIDE.takes));
  return SLIDE.squares * (go(SLIDE.out) - go(SLIDE.home));
}
/** Towards the middle of the board. */
export const inward = (p: Piece): 1 | -1 => (p.owner === 'dark' ? 1 : -1);
