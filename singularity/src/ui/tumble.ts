/** How a piece gets from one square to the next in the flat drawings: over its edge if it rolls, along the ground if it slides. */
import { DCOL, DROW, PIVOT_CW, PIVOT_HALF, isPivot, isSlide, plainKey } from '../core/directions';
import { parseVox } from '../core/poses';
import type { Move } from '../game/match';

export type Point = [x: number, y: number, z: number];
/** Takes a point of the piece as it stood, in squares (x east, y south, z up), to where it is now. */
export type Place = (x: number, y: number, z: number) => Point;

const IN = 0.55;

/** Where every point of the mover is at `t`, 0 to 1. */
export function courseOf(move: Move, t: number): Place {
  if (!move.teleports) return stepOf(move, t);
  // Into the hole as it would move anywhere, shrinking away; then out of the other one, growing.
  const { to } = move, going = t < IN, size = going ? 1 - Math.max(0, t / IN - 0.5) * 2 : (t - IN) / (1 - IN);
  const mid: Point = going ? middle(stepOf(move, t / IN), move) : [to.col + to.w / 2, to.row + to.h / 2, 0], at = stepOf(move, going ? t / IN : 1);
  const landed = middle(stepOf(move, 1), move);
  return (x, y, z) => {
    const p = at(x, y, z), o = going ? mid : landed;
    return [mid[0] + (p[0] - o[0]) * size, mid[1] + (p[1] - o[1]) * size, p[2] * size];
  };
}

function middle(at: Place, { from: p }: Move): Point { const [x, y] = at(p.col + p.w / 2, p.row + p.h / 2, p.z / 2); return [x, y, 0]; }

function stepOf(move: Move, t: number): Place {
  const { from: p, to, key } = move, k = plainKey(key), dx = DCOL[k & 7]!, dy = DROW[k & 7]!;
  if (isPivot(key)) {
    const foot = parseVox(p.vox!).find((c) => c[2] === 0)!, cx = p.col + foot[0] + 0.5, cy = p.row + foot[1] + 0.5;
    const a = t * ((k & 1) === (PIVOT_CW & 1) ? 1 : -1) * (k >= PIVOT_CW + PIVOT_HALF ? Math.PI : Math.PI / 2), c = Math.cos(a), s = Math.sin(a);
    return (x, y, z) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c, z];
  }
  if (isSlide(key) || p.type === 'cabeza') {
    const [ax, ay] = move.teleports ? [dx, dy] : [to.col - p.col, to.row - p.row];
    return (x, y, z) => [x + ax * t, y + ay * t, z];
  }
  // Over the lower edge on the side it goes to.
  const hx = dx > 0 ? p.col + p.w : p.col, hy = dy > 0 ? p.row + p.h : p.row, a = (t * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
  return (x, y, z) => {
    const along = (x - hx) * dx + (y - hy) * dy, far = along * c + z * s;
    return [dx ? hx + far * dx : x, dy ? hy + far * dy : y, z * c - along * s];
  };
}
