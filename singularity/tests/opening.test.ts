/** What Cabeza Nova brings along in the opening is a game that can be played. */
import { describe, expect, it } from 'vitest';
import type { Piece } from '../src/core/types';
import { isClassic, resolve, warnings } from '../src/game/options';
import { classicOpening, mirrorPiece, mirrorSquare } from '../src/game/setup';
import { hopAt, hops, HOP } from '../src/opening/hops';
import { BIG, POP, settle, slid, SLIDE, SLIDDEN, strain, STRETCH } from '../src/opening/growth';
import { novaMix } from '../src/opening/mix';
import { Layout } from '../src/scene/layout';
import { Quaternion, Vector3 } from 'three';

const { rows, cols } = BIG;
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
      const all = [...classicOpening(rows, cols), ...guests].flatMap(under).concat(holes.map((h) => `${h.row},${h.col}`));
      expect(new Set(all).size).toBe(all.length);
      for (const s of all) { const [r, c] = s.split(',').map(Number) as [number, number]; expect(Math.min(r, c)).toBeGreaterThanOrEqual(0); expect(r).toBeLessThan(rows); expect(c).toBeLessThan(cols); }
      for (let i = 0; i < 8; i += 2) expect(guests[i + 1]).toEqual(mirrorPiece(guests[i]!, rows, cols));
      expect(holes[1]).toEqual(mirrorSquare(holes[0]!, rows, cols));
    }
  });
  it('leads to a game with the same pieces and the same holes, and nothing in it to be warned of', () => {
    for (const [i, { guests, holes, options }] of mixes.slice(0, 60).entries()) {
      const { rules, pieces } = resolve(options, seeded(i + 1000)), types = (l: readonly Piece[]) => l.map((p) => `${p.owner} ${p.type}`).sort(), squares = (l: readonly { row: number; col: number }[]) => l.map((s) => `${s.row},${s.col}`).sort();
      expect(types(pieces)).toEqual(types([...classicOpening(rows, cols), ...guests]));
      expect(squares(rules.blackHoles)).toEqual(squares(holes));
      expect(warnings(options)).toEqual([]);
    }
  });
  it('comes out of the holes without going through anybody, and ends where it belongs', () => {
    const layout = new Layout(rows, cols), pose = () => ({ p: new Vector3(), q: new Quaternion(), size: 1 });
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
  it('is on the bigger board, where pieces slide', () => { for (const { options } of mixes) expect(options).toMatchObject({ rows: 14, cols: 13, slide: true }); });
  it('leaves the Opa room to slide out, and brings it home', () => {
    const opa = classicOpening(rows, cols).find((p) => p.type === 'opa' && p.owner === 'dark')!, path = under({ ...opa, h: opa.h + SLIDE.squares });
    for (const { guests, holes } of mixes) for (const s of [...guests.flatMap(under), ...holes.map((h) => `${h.row},${h.col}`)]) expect(path).not.toContain(s);
    expect(slid(opa, SLIDE.out + SLIDE.later + SLIDE.takes)).toBeCloseTo(SLIDE.squares); expect(slid(opa, 0)).toBe(0); expect(slid(opa, SLIDDEN)).toBeCloseTo(0);
  });
  it('stretches without a jump, and comes to rest', () => {
    for (let t = 0; t < POP; t += 0.01) expect(Math.abs(strain(t + 0.01) - strain(t))).toBeLessThan(0.03);
    expect(strain(0)).toBe(1); expect(strain(POP)).toBeCloseTo(STRETCH, 1); expect(settle(0, 0.9)).toBeCloseTo(0.9); expect(settle(2, 0.9)).toBe(1);
  });
  it('is not the same every time', () => { expect(new Set(mixes.map((m) => m.guests.map((p) => p.type).join())).size).toBeGreaterThan(200); });
});
