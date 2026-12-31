/** Futuris: its sounds strike no notes, what jumps out of a piece starts inside it, a line runs along each of its edges, and a piece is drawn after those it covers. */
import { Vector3, type Box3, type BufferAttribute } from 'three';
import { expect, it } from 'vitest';
import { ending, refusal, ticking, touching, turnCue, warning } from '../src/audio/scores';
import { seeded } from '../src/audio/synth';
import { ORIENTATIONS, PIECE_TYPES } from '../src/core/pieces';
import { parseVox } from '../src/core/poses';
import type { Piece } from '../src/core/types';
import { CUBE, DISC, Layout } from '../src/scene/layout';
import { solidEdges } from '../src/scene/solids';
import { BEAT, crawl, SPOTS } from '../src/worlds/futuris/crawl';
import { edgesOf } from '../src/worlds/futuris/edges';
import { TIMES } from '../src/worlds/futuris/faults';
import { FINE, grains } from '../src/worlds/futuris/crack';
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
    expect(list.length, type).toBe(FINE ** 3 * (cubes?.length ?? o.w * o.h * o.z));
    for (const [x, y, z] of list) {
      const c = [Math.floor(x / CUBE + o.w / 2), Math.floor(z / CUBE + o.h / 2), Math.floor(y / CUBE + o.z / 2)];
      expect(c.every((n, i) => n >= 0 && n < [o.w, o.h, o.z][i]!)).toBe(true);
      if (cubes) expect(cubes.some((q) => q.join() === c.join()), `${type} ${c}`).toBe(true);
    }
  }
});

it('a line runs along every edge of a piece, a hair inside it, and knows which way its faces look', () => {
  const make = (type: Piece['type'], o: object): Piece => ({ id: 'x', type, owner: 'dark', row: 0, col: 0, ...o }) as Piece;
  const lines = (p: Piece) => {
    const g = edgesOf(p), read = (name: string, i: number) => new Vector3().fromBufferAttribute(g.getAttribute(name) as BufferAttribute, i);
    return Array.from({ length: g.getAttribute('position').count / 2 }, (_, i) => ({ ends: [read('position', 2 * i), read('position', 2 * i + 1)] as const, one: read('one', 2 * i), two: read('two', 2 * i) }));
  };
  for (const type of PIECE_TYPES) for (const o of ORIENTATIONS[type]) {
    const p = make(type, o), all = lines(p), half = type === 'cabeza' ? new Vector3(DISC.radius, DISC.height / 2, DISC.radius) : new Vector3(o.w, o.z, o.h).multiplyScalar(CUBE / 2);
    // Inside it on every side, so none is lost in the board, whichever way it lies.
    for (const { ends } of all) for (const e of ends) for (const k of ['x', 'y', 'z'] as const) expect(half[k] - Math.abs(e[k]), `${type} ${k}`).toBeGreaterThan(0.0015);
    if (type === 'cabeza') continue;
    const own = solidEdges(p), left = [...all];
    expect(all).toHaveLength(own.length / 6);
    for (let i = 0; i < own.length; i += 6) {
      const a = new Vector3().fromArray(own, i), b = new Vector3().fromArray(own, i + 3), k = left.findIndex(({ ends: [c, d] }) => (a.distanceTo(c) < 0.0125 && b.distanceTo(d) < 0.0125) || (a.distanceTo(d) < 0.0125 && b.distanceTo(c) < 0.0125));
      expect(k, `${type} ${a.toArray()} to ${b.toArray()}`).toBeGreaterThanOrEqual(0);
      const [{ ends: [c, d], one, two }] = left.splice(k, 1) as [(typeof all)[0]], along = d.clone().sub(c).normalize();
      for (const f of [one, two]) { expect(f.length()).toBe(1); expect(Math.abs(f.dot(along))).toBeLessThan(1e-3); }
      expect(one.dot(two)).toBe(0);
    }
  }
  // From off one corner three of a block's twelve edges are behind it; from straight before it all but the four round its front.
  const behind = (eye: Vector3) => lines(make('opa', { w: 2, h: 2, z: 2 })).filter(({ ends: [c], one, two }) => { const way = c.clone().sub(eye); return one.dot(way) > 0 && two.dot(way) > 0; }).length;
  expect(behind(new Vector3(5, 6, 7))).toBe(3);
  expect(behind(new Vector3(0, 0, 9))).toBe(8);
});

it('every kind of glitch comes round within a game, the one over the whole floor seldom', () => {
  const { sweep, ...others } = TIMES;
  for (const [first, next] of Object.values(others)) { expect(first[1]).toBeLessThanOrEqual(90); expect(next[1]).toBeLessThanOrEqual(180); }
  expect(sweep[1][0]).toBeGreaterThanOrEqual(2 * others.crawl[1][0]); expect(sweep[1][1]).toBeLessThan(400);
});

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

it('a stray charge wanders any way it likes, over the board, now and then with arms behind it', () => {
  const random = seeded(5), ways: number[] = [], arms = [0, 0, 0, 0], colours = new Set<string>();
  let turned = 0;
  for (let k = 0; k < 400; k++) {
    const cols = 6 + Math.floor(random() * 14), rows = 6 + Math.floor(random() * 14), c = crawl(cols, rows, random), [ax, ay] = c.way(0), [bx, by] = c.way(c.seconds);
    expect(c.seconds).toBeGreaterThan(2.5); expect(c.seconds).toBeLessThan(8.1);
    arms[c.arms]!++; colours.add(c.hues.join());
    ways.push(Math.floor(((Math.atan2(by - ay, bx - ax) + Math.PI) / (2 * Math.PI)) * 8) % 8);
    let long = 0;
    for (let n = 0; n * BEAT <= c.seconds; n++) {
      const [x, y] = c.way(n * BEAT), [px, py] = c.way((n - 1) * BEAT), spots = c.shape(n);
      long += Math.hypot(x - px, y - py);
      expect(x).toBeGreaterThan(-0.6); expect(x).toBeLessThan(cols + 0.6); expect(y).toBeGreaterThan(-0.6); expect(y).toBeLessThan(rows + 0.6);
      expect(spots.length).toBeLessThanOrEqual(SPOTS); expect(spots.length).toBeGreaterThanOrEqual(3);
      // An arm reaches further from the middle than the clump ever does.
      if (c.arms && n > 2) expect(Math.max(...spots.map(([sx, sy]) => Math.hypot(sx - x, sy - y)))).toBeGreaterThan(0.5);
    }
    if (Math.hypot(bx - ax, by - ay) < 0.75 * long) turned++;
  }
  // Every way about as often, and most go anything but straight across.
  for (let w = 0; w < 8; w++) expect(ways.filter((v) => v === w).length).toBeGreaterThan(20);
  expect(turned).toBeGreaterThan(150);
  for (const n of arms) expect(n).toBeGreaterThan(40);
  expect(colours.size).toBeGreaterThan(12);
});
