/** Futuris: its sounds strike no notes, what jumps out of a piece starts inside it, and a piece is drawn after those it covers. */
import { Vector3, type Box3 } from 'three';
import { expect, it } from 'vitest';
import { ending, refusal, ticking, touching, turnCue, warning } from '../src/audio/scores';
import { seeded } from '../src/audio/synth';
import { ORIENTATIONS, PIECE_TYPES } from '../src/core/pieces';
import { parseVox } from '../src/core/poses';
import type { Piece } from '../src/core/types';
import { CUBE, Layout } from '../src/scene/layout';
import { TIMES } from '../src/worlds/futuris/faults';
import { grains } from '../src/worlds/futuris/inside';
import { boxesOf, farthestFirst, type Placed } from '../src/worlds/futuris/layers';

const RATE = 48000, v = { substance: 'digital' } as const;
/** Energy at a frequency. */
const at = (d: Float32Array, hz: number): number => { const k = 2 * Math.cos((2 * Math.PI * hz) / RATE); let a = 0, b = 0; for (const x of d) { const n = x + k * a - b; b = a; a = n; } return a * a + b * b - k * a * b; };

it('no cue is a run of notes, and none rings where a chime would', () => {
  for (const [name, score] of Object.entries({ turn: turnCue(v), danger: warning(v), refuse: refusal(v), select: touching(v), tick: ticking(v, true), win: ending(v, true), lose: ending(v, false) })) {
    expect(score, name).toHaveLength(1);
    const d = score[0]!.make(RATE, seeded(3)), all = d.reduce((s, x) => s + x * x, 0) * d.length / 2;
    // From 350 Hz up no single pitch stands out.
    for (let hz = 350; hz < 6000; hz *= 1.012) expect(at(d, hz) / all, `${name} at ${Math.round(hz)} Hz`).toBeLessThan(0.05);
  }
});

it('the small cubes fill the piece and nothing else', () => {
  for (const type of PIECE_TYPES) if (type !== 'cabeza') for (const o of ORIENTATIONS[type]) {
    const list = grains({ id: 'x', type, owner: 'dark', row: 0, col: 0, ...o } as Piece), cubes = o.vox ? parseVox(o.vox) : null;
    expect(list.length, type).toBe(27 * (cubes?.length ?? o.w * o.h * o.z));
    for (const [x, y, z] of list) {
      const c = [Math.floor(x / CUBE + o.w / 2), Math.floor(z / CUBE + o.h / 2), Math.floor(y / CUBE + o.z / 2)];
      expect(c.every((n, i) => n >= 0 && n < [o.w, o.h, o.z][i]!)).toBe(true);
      if (cubes) expect(cubes.some((q) => q.join() === c.join()), `${type} ${c}`).toBe(true);
    }
  }
});

it('every kind of glitch comes round within a game', () => { for (const [first, next] of Object.values(TIMES)) { expect(first[1]).toBeLessThanOrEqual(90); expect(next[1]).toBeLessThanOrEqual(180); } });

it('from wherever the board is seen, a piece is drawn after every one it covers', () => {
  const layout = new Layout(10, 10), random = seeded(11), some = <T>(l: readonly T[]): T => l[Math.floor(random() * l.length)]!;
  const all = PIECE_TYPES.flatMap((type) => ORIENTATIONS[type].map((o) => ({ type, ...o })));
  type Thing = Placed & { cells: string[] };
  /** Pieces where there happens to be room for them; an arm may reach over a low one. */
  const board = (kinds: typeof all): Thing[] => {
    const out: Thing[] = [];
    for (let k = 0; k < 24; k++) {
      const o = some(kinds), p = { id: `${k}`, owner: 'dark', row: Math.floor(random() * (11 - o.h)), col: Math.floor(random() * (11 - o.w)), ...o } as Piece;
      const cells = (o.vox ? parseVox(o.vox) : Array.from({ length: o.w * o.h * o.z }, (_, i) => [i % o.w, Math.floor(i / o.w) % o.h, Math.floor(i / (o.w * o.h))] as const)).map(([x, y, l]) => `${p.col + x},${p.row + y},${l}`);
      if (cells.some((c) => out.some((t) => t.cells.includes(c)))) continue;
      out.push({ cells, far: 0, boxes: boxesOf(p).map((b) => b.translate(new Vector3(...layout.rest(p)))) });
    }
    return out;
  };
  /** Does the way from the eye to a point lead through one of these boxes? */
  const through = (boxes: readonly Box3[], eye: Vector3, to: Vector3): boolean => boxes.some((b) => {
    let from = 0, till = 1;
    for (const k of ['x', 'y', 'z'] as const) { const d = to[k] - eye[k], p = (b.min[k] - eye[k]) / d, q = (b.max[k] - eye[k]) / d; from = Math.max(from, Math.min(p, q)); till = Math.min(till, Math.max(p, q)); }
    return from < till - 1e-6;
  });
  /** Of all the ways that lead through one piece to another, the share where the nearer was drawn first. */
  const wrong = (kinds: typeof all): number => {
    let ways = 0, bad = 0;
    for (let n = 0; n < 60; n++) {
      const things = board(kinds), theta = random() * 6.283, phi = 0.05 + 1.3 * random(), r = 9 + 14 * random(), eye = new Vector3(Math.sin(theta) * Math.sin(phi), Math.cos(phi), Math.cos(theta) * Math.sin(phi)).multiplyScalar(r);
      for (const t of things) t.far = t.boxes.reduce((s, b) => s.add(b.getCenter(new Vector3())), new Vector3()).divideScalar(t.boxes.length).distanceTo(eye);
      const order = farthestFirst([...things], eye);
      expect(new Set(order)).toEqual(new Set(things));
      order.forEach((b, j) => {
        for (let k = 0; k < 30; k++) {
          const { min, max } = some(b.boxes), to = new Vector3(min.x + (max.x - min.x) * random(), min.y + (max.y - min.y) * random(), min.z + (max.z - min.z) * random());
          order.forEach((a, i) => { if (a !== b && through(a.boxes, eye, to)) { ways++; if (i < j) bad++; } });
        }
      });
    }
    expect(ways).toBeGreaterThan(2000);
    return bad / ways;
  };
  expect(wrong(all.filter((o) => !o.vox))).toBe(0);
  // Two odd ones may reach round each other, and then no order is right for both; it stays rare.
  expect(wrong(all)).toBeLessThan(0.05);
});
