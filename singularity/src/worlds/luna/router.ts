/**
 * Where each side's corridors run: a pure function of where the pieces stand.
 *
 * A side's network grows out from its Cabeza, always taking the cheapest way from what is
 * already joined to the next building: few turns, sharing what is laid, keeping a square off
 * the other side's walls. It may cross the other side's corridor only straight over a straight run.
 */
import type { Piece, Player, Ruleset, Square } from '../../core/types';
import { parseVox } from '../../core/poses';

/** N, S, W, E as [row, column]; opposite = index ^ 1. */
export const WAYS = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;
const axisOf = (way: number): number => way >> 1;

export interface Neck { side: Player; from: Square; to: Square; way: number }
export interface Plan {
  /** Per side: square (row * cols + col) to the ways it is open, as a bitmask. */
  net: Record<Player, Map<number, number>>;
  /** Neighbours joined wall to wall, with no square between them. */
  necks: Neck[];
  /** Squares where both sides' corridors meet. */
  crossings: Set<number>;
  /** Pieces no corridor can reach. */
  stranded: string[];
}

const TURN = 0.7, NEAR = 0.35, SHARE = -0.7, CROSS = 2.5;

/** The squares a piece stands on; an overhang or an arch's opening is no door. */
export const footOf = (p: Piece): [row: number, col: number][] =>
  p.vox ? parseVox(p.vox).filter((c) => c[2] === 0).map(([x, y]) => [p.row + y, p.col + x])
    : Array.from({ length: p.w * p.h }, (_, i) => [p.row + Math.floor(i / p.w), p.col + (i % p.w)]);

const bits = (mask: number): number[] => [0, 1, 2, 3].filter((d) => mask & (1 << d));

export function route(pieces: readonly Piece[], rules: Pick<Ruleset, 'rows' | 'cols' | 'missing' | 'blackHoles'>): Plan {
  const { rows, cols } = rules, key = (r: number, c: number) => r * cols + c, inside = (r: number, c: number) => r >= 0 && r < rows && c >= 0 && c < cols;
  // Who covers a square, and who stands on it.
  const over = new Map<number, Piece>(), under = new Map<number, Piece>(), shut = new Set([...rules.missing, ...rules.blackHoles].map((s) => key(s.row, s.col)));
  for (const p of pieces) {
    for (let r = p.row; r < p.row + p.h; r++) for (let c = p.col; c < p.col + p.w; c++) if (inside(r, c)) over.set(key(r, c), p);
    for (const [r, c] of footOf(p)) if (inside(r, c)) under.set(key(r, c), p);
  }
  // Pieces may share a bounding box; whoever stands there decides.
  for (const [k, p] of under) over.set(k, p);
  const free = (r: number, c: number) => inside(r, c) && !over.has(key(r, c)) && !shut.has(key(r, c));
  const plan: Plan = { net: { light: new Map(), dark: new Map() }, necks: [], crossings: new Set(), stranded: [] };

  for (const side of ['light', 'dark'] as const) {
    const mine = pieces.filter((p) => p.owner === side), net = plan.net[side], other = plan.net[side === 'light' ? 'dark' : 'light'];
    const first = mine.find((p) => p.type === 'cabeza') ?? mine[0];
    if (!first) continue;
    const joined = new Set([first]);
    const near = (r: number, c: number) => (WAYS.some(([dr, dc]) => { const p = inside(r + dr, c + dc) && over.get(key(r + dr, c + dc)); return p && p.owner !== side; }) ? NEAR : 0);
    const open = (r: number, c: number, way: number) => { if (free(r, c)) net.set(key(r, c), (net.get(key(r, c)) ?? 0) | (1 << way)); };

    while (joined.size < mine.length) {
      const neck = touching(mine, joined, under, key, inside);
      if (neck) { joined.add(neck.piece); plan.necks.push({ side, ...neck.neck }); continue; }

      // States are square * 5 + the way of arrival (4 = none: starting on a corridor already laid).
      const cost = new Map<number, number>(), back = new Map<number, number>(), queue: [number, number][] = [];
      const push = (state: number, c: number, from: number) => { if (c < (cost.get(state) ?? Infinity)) { cost.set(state, c); back.set(state, from); queue.push([c, state]); } };
      for (const p of joined) for (const [r, c] of footOf(p)) WAYS.forEach(([dr, dc], d) => {
        if (free(r + dr, c + dc) && !other.has(key(r + dr, c + dc))) push(key(r + dr, c + dc) * 5 + d, 1 + near(r + dr, c + dc), -1);
      });
      for (const k of net.keys()) if (!other.has(k)) push(k * 5 + 4, 0, -2);
      const best = { cost: Infinity, end: -1, way: 0, piece: first };
      while (queue.length) {
        let at = 0;
        for (let i = 1; i < queue.length; i++) if (queue[i]![0] < queue[at]![0]) at = i;
        const [c0, state] = queue[at]!;
        queue[at] = queue[queue.length - 1]!; queue.pop();
        if (c0 > cost.get(state)!) continue;
        if (c0 >= best.cost) break;
        const k = Math.floor(state / 5), way = state % 5, r = Math.floor(k / cols), c = k % cols, crossing = other.has(k);
        WAYS.forEach(([dr, dc], d) => {
          if (crossing && d !== way) return;
          const nr = r + dr, nc = c + dc, turn = way < 4 && d !== way ? TURN : 0;
          if (!inside(nr, nc)) return;
          const nk = key(nr, nc), door = under.get(nk);
          if (door && door.owner === side && !joined.has(door) && !crossing) { if (c0 + 1 + turn < best.cost) Object.assign(best, { cost: c0 + 1 + turn, end: state, way: d, piece: door }); return; }
          if (!free(nr, nc)) return;
          let step = 1 + turn + near(nr, nc);
          const there = other.get(nk);
          if (there !== undefined) {
            const run = bits(there);
            if (net.has(nk) || run.length !== 2 || axisOf(run[0]!) !== axisOf(run[1]!) || axisOf(run[0]!) === axisOf(d)) return;
            step += CROSS;
          } else if (net.has(nk)) step += SHARE;
          push(nk * 5 + d, c0 + step, state);
        });
      }
      if (best.end < 0) { plan.stranded.push(...mine.filter((p) => !joined.has(p)).map((p) => p.id)); break; }
      for (let s = best.end, out = best.way; ;) {
        const k = Math.floor(s / 5), way = s % 5, from = back.get(s)!, r = Math.floor(k / cols), c = k % cols;
        open(r, c, out);
        if (way < 4) open(r, c, way ^ 1);
        if (other.has(k)) plan.crossings.add(k);
        if (from < 0) break;
        s = from; out = way;
      }
      joined.add(best.piece);
    }
  }
  return plan;
}

function touching(mine: readonly Piece[], joined: ReadonlySet<Piece>, under: ReadonlyMap<number, Piece>, key: (r: number, c: number) => number, inside: (r: number, c: number) => boolean) {
  for (const piece of mine) if (!joined.has(piece)) for (const [row, col] of footOf(piece)) for (let d = 0; d < 4; d++) {
    const r = row + WAYS[d]![0], c = col + WAYS[d]![1], by = inside(r, c) ? under.get(key(r, c)) : undefined;
    if (by && joined.has(by)) return { piece, neck: { from: { row: r, col: c }, to: { row, col }, way: d ^ 1 } };
  }
  return null;
}

/** Tells whether a move changed a side's network. */
export const signature = (plan: Plan, side: Player): string =>
  [...plan.net[side]].map(([k, m]) => `${k}:${m}${plan.crossings.has(k) ? 'x' : ''}`).sort().join() + '|'
  + plan.necks.filter((n) => n.side === side).map((n) => `${n.from.row},${n.from.col},${n.way}`).sort().join(';');
