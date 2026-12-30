import { describe, expect, it } from 'vitest';
import type { Piece, Player } from '../../core/types';
import { seeded } from '../../scene/kit';
import { route, WAYS } from './router';

const N = 10, rules = { rows: N, cols: N, missing: [{ row: 4, col: 4 }], blackHoles: [{ row: 6, col: 2 }] };
const piece = (owner: Player, i: number, row: number, col: number, w: number, h: number): Piece => ({ id: `${owner}-${i}`, type: i ? 'chato' : 'cabeza', owner, row, col, w, h, z: 1 }) as Piece;

/** Random pieces that do not overlap or stand on a special square. */
function scatter(seed: number): Piece[] {
  const random = seeded(seed), taken = new Set([44, 62]), out: Piece[] = [];
  for (const owner of ['light', 'dark'] as const) for (let i = 0; i < 5;) {
    const w = i ? 1 + Math.floor(random() * 2) : 1, h = i ? 1 + Math.floor(random() * 2) : 1, row = Math.floor(random() * (N + 1 - h)), col = Math.floor(random() * (N + 1 - w));
    const squares = Array.from({ length: w * h }, (_, k) => (row + Math.floor(k / w)) * N + col + (k % w));
    if (squares.some((s) => taken.has(s))) continue;
    squares.forEach((s) => taken.add(s));
    out.push(piece(owner, i++, row, col, w, h));
  }
  return out;
}

describe('corridors', () => {
  it('join every building of a side that can be reached, on free squares only', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const pieces = scatter(seed), plan = route(pieces, rules), at = new Map<number, Piece>();
      for (const p of pieces) for (let k = 0; k < p.w * p.h; k++) at.set((p.row + Math.floor(k / p.w)) * N + p.col + (k % p.w), p);
      for (const side of ['light', 'dark'] as const) {
        const net = plan.net[side], seen = new Set<string>(), queue: string[] = [`${side}-0`];
        const doors = new Map<string, Set<string>>(), link = (a: string, b: string) => { for (const [x, y] of [[a, b], [b, a]] as const) doors.set(x, (doors.get(x) ?? new Set()).add(y)); };
        for (const [k, mask] of net) {
          expect(at.has(k) || k === 44 || k === 62).toBe(false);
          WAYS.forEach(([dr, dc], d) => {
            if (!(mask & (1 << d))) return;
            const to = k + dr * N + dc, wall = at.get(to);
            if (wall) { expect(wall.owner).toBe(side); link(`#${k}`, wall.id); } else { expect((net.get(to) ?? 0) & (1 << (d ^ 1))).toBeTruthy(); link(`#${k}`, `#${to}`); }
          });
        }
        for (const n of plan.necks) if (n.side === side) link(at.get(n.from.row * N + n.from.col)!.id, at.get(n.to.row * N + n.to.col)!.id);
        for (let q = queue.pop(); q; q = queue.pop()) if (!seen.has(q)) { seen.add(q); queue.push(...(doors.get(q) ?? [])); }
        for (const p of pieces) if (p.owner === side) expect(seen.has(p.id) || plan.stranded.includes(p.id), `${p.id}, seed ${seed}`).toBe(true);
      }
    }
  });

  it('cross only straight over a straight run', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const plan = route(scatter(seed), rules), both = [...plan.net.light.keys()].filter((k) => plan.net.dark.has(k));
      expect(new Set(both)).toEqual(plan.crossings);
      for (const k of both) expect([3, 12]).toContain(plan.net.light.get(k)), expect(plan.net.light.get(k)! + plan.net.dark.get(k)!).toBe(15);
    }
  });
});
