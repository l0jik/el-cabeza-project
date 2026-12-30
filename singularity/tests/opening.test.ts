/** What Cabeza Nova brings along in the opening is a game that can be played. */
import { describe, expect, it } from 'vitest';
import type { Piece } from '../src/core/types';
import { isClassic, resolve, warnings } from '../src/game/options';
import { classicOpening, mirrorPiece, mirrorSquare } from '../src/game/setup';
import { hopAt, hops, HOP } from '../src/opening/hops';
import { novaMix } from '../src/opening/mix';
import { Layout } from '../src/scene/layout';
import { Quaternion, Vector3 } from 'three';

const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const under = (p: Piece): string[] => Array.from({ length: p.w * p.h }, (_, i) => `${p.row + Math.floor(i / p.w)},${p.col + (i % p.w)}`);
const mixes = Array.from({ length: 300 }, (_, i) => novaMix(seeded(i + 1)));

describe('the Nova mix', () => {
  it('is four other pieces a side and two pairs of holes', () => {
    for (const { guests, holes, options } of mixes) {
      expect(guests).toHaveLength(8);
      expect(new Set(guests.map((p) => p.type)).size).toBe(4);
      expect(holes).toHaveLength(4);
      expect(isClassic(options)).toBe(false);
    }
  });
  it('puts nobody on anybody, on a hole or off the board, and both sides alike', () => {
    for (const { guests, holes } of mixes) {
      const all = [...classicOpening(10, 10), ...guests].flatMap(under).concat(holes.map((h) => `${h.row},${h.col}`));
      expect(new Set(all).size).toBe(all.length);
      for (const s of all) for (const n of s.split(',').map(Number)) { expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThan(10); }
      for (let i = 0; i < 8; i += 2) expect(guests[i + 1]).toEqual(mirrorPiece(guests[i]!, 10, 10));
      expect(holes[1]).toEqual(mirrorSquare(holes[0]!, 10, 10));
    }
  });
  it('leads to a game with the same pieces and the same holes, and nothing in it to be warned of', () => {
    for (const [i, { guests, holes, options }] of mixes.slice(0, 60).entries()) {
      const { rules, pieces } = resolve(options, seeded(i + 1000)), types = (l: readonly Piece[]) => l.map((p) => `${p.owner} ${p.type}`).sort(), squares = (l: readonly { row: number; col: number }[]) => l.map((s) => `${s.row},${s.col}`).sort();
      expect(types(pieces)).toEqual(types([...classicOpening(10, 10), ...guests]));
      expect(squares(rules.blackHoles)).toEqual(squares(holes));
      expect(warnings(options)).toEqual([]);
    }
  });
  it('comes out of the holes without going through anybody, and ends where it belongs', () => {
    const layout = new Layout(10, 10), pose = () => ({ p: new Vector3(), q: new Quaternion(), size: 1 });
    // Every piece as little balls, one to a cube; two of them deep in one another is what the eye would catch.
    const balls = (p: Piece) => (p.vox ? p.vox.split(';').map((c) => c.split(',').map(Number)) : Array.from({ length: p.w * p.h * p.z }, (_, i) => [i % p.w, Math.floor(i / p.w) % p.h, Math.floor(i / (p.w * p.h))])).map(([x, y, z]) => new Vector3(x! + 0.5 - p.w / 2, z! + 0.5 - p.z / 2, y! + 0.5 - p.h / 2));
    let bad = 0;
    for (const { guests, holes } of mixes) {
      const all = hops(guests, holes, layout), own = guests.map(balls);
      let deep = 0;
      for (let t = 0.4; t < 2; t += 1 / 60) {
        const now = all.map((h, i) => { const at = pose(); return hopAt(h, t, at) ? { size: at.size, at: own[i]!.map((c) => c.clone().multiplyScalar(at.size).applyQuaternion(at.q).add(at.p)) } : null; });
        let most = 0;
        for (let a = 0; a < 8; a++) for (let b = 0; b < a; b++) { const m = now[a], n = now[b]; if (m && n) for (const x of m.at) for (const y of n.at) most = Math.max(most, 1 - x.distanceTo(y) / (0.5 * (m.size + n.size))); }
        if (most > 0.4) deep++;
      }
      if (deep > 2) bad++;
      for (const h of all) { const end = pose(); hopAt(h, h.from + HOP, end); expect(end.p.distanceTo(new Vector3(...layout.rest(h.piece)))).toBeLessThan(1e-6); expect(Math.abs(end.q.w)).toBeCloseTo(1); expect(end.size).toBe(1); }
    }
    expect(bad).toBeLessThanOrEqual(mixes.length * 0.02);
  });
  it('is not the same every time', () => { expect(new Set(mixes.map((m) => m.guests.map((p) => p.type).join())).size).toBeGreaterThan(200); });
});
