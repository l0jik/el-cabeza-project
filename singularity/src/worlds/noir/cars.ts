/**
 * American cars of 1937 to 1949, some parked and one on the move: a sedan, a fastback, a low coupe, a slab-sided '49, an
 * Airflow, now and then a taxi. Each is a few hulls drawn over ribs, in metres, then brought to scale.
 */
import { Group, InstancedMesh, Matrix4, Mesh, type BufferGeometry, type Material } from 'three';
import type { Piece, Ruleset } from '../../core/types';
import type { Layout } from '../../scene/layout';
import { cubesOf, M, Mason, type V3 } from './mason';
import type { Shared } from './material';
import { PRINT } from './print';

type Rib = [x: number, half: number, low: number, high: number, bulge: number];
interface Model {
  body: Rib[]; cabin: Rib[];
  /** Fenders front and rear, half as wide as given, standing off the doors; none on a slab-sided car. */
  front?: Rib[]; rear?: Rib[]; off: number;
  axles: [front: number, rear: number]; pillar: number; wide: number;
  lamp: [number, number, number]; grille: 'bars' | 'crate' | 'mouth' | 'prow' | 'fall';
  chrome?: [from: number, to: number, y: number]; taxi?: boolean;
}

const fender = (a: number, b: number, h: number, k = 0.2): Rib[] => [[a, 0.04, 0.42, 0.62, 2.6], [a + (b - a) * 0.14, k * 0.8, 0.36, h * 0.9, 2.8], [a + (b - a) * 0.45, k, 0.4, h, 2.8], [a + (b - a) * 0.75, k, 0.4, h * 0.95, 2.8], [a + (b - a) * 0.94, k * 0.75, 0.42, h * 0.82, 2.6], [b, 0.04, 0.5, h * 0.66, 2.4]];
const SEDAN: Model = {
  body: [[-2.8, 0.42, 0.46, 0.74, 3], [-2.55, 0.68, 0.36, 0.98, 3.4], [-1.9, 0.8, 0.32, 1.12, 3.8], [0, 0.88, 0.32, 1.16, 4], [0.8, 0.84, 0.32, 1.15, 3.8], [1.7, 0.66, 0.34, 1.12, 3.2], [2.45, 0.5, 0.38, 1.05, 2.8], [2.78, 0.34, 0.46, 0.9, 2.6]],
  cabin: [[-2.15, 0.4, 0.98, 1.05, 2.6], [-1.75, 0.58, 0.98, 1.36, 3], [-1.25, 0.66, 0.98, 1.58, 3.2], [-0.4, 0.7, 0.98, 1.66, 3.4], [0.15, 0.67, 0.98, 1.6, 3.2], [0.48, 0.63, 0.98, 1.36, 3], [0.78, 0.55, 0.98, 1.1, 2.8]],
  front: fender(0.62, 2.78, 1.06), rear: fender(-0.95, -2.78, 1), off: 0.8, axles: [1.62, -1.68], pillar: -0.5, wide: 0.98, lamp: [2.72, 0.82, 0.8], grille: 'crate',
};
const MODELS: Record<string, Model> = {
  sedan: SEDAN,
  taxi: { ...SEDAN, taxi: true },
  fastback: {
    ...SEDAN, body: SEDAN.body.map(([x, ...r]): Rib => [x * 0.94, ...r]),
    cabin: [[-2.5, 0.34, 0.8, 0.88, 2.6], [-1.9, 0.52, 0.94, 1.18, 2.8], [-1.2, 0.63, 0.98, 1.44, 3], [-0.5, 0.68, 0.98, 1.6, 3.2], [0.05, 0.66, 0.98, 1.57, 3.2], [0.42, 0.62, 0.98, 1.34, 3], [0.72, 0.54, 0.98, 1.08, 2.8]],
    front: fender(0.58, 2.6, 1.02), rear: fender(-0.85, -2.6, 0.97), axles: [1.48, -1.55], pillar: -0.68, wide: 0.95, lamp: [2.54, 0.8, 0.79], grille: 'bars', chrome: [-2.2, -1.2, 0.62],
  },
  coupe: {
    body: [[-2.42, 0.4, 0.48, 0.68, 2.8], [-2.1, 0.64, 0.38, 0.95, 3], [-1.2, 0.76, 0.34, 1.08, 3.4], [0, 0.8, 0.34, 1.12, 3.6], [0.7, 0.74, 0.34, 1.12, 3.4], [1.6, 0.54, 0.36, 1.1, 2.6], [2.3, 0.3, 0.42, 1, 2.2], [2.56, 0.08, 0.5, 0.86, 2]],
    cabin: [[-1.5, 0.4, 0.96, 1.03, 2.6], [-1.05, 0.55, 0.96, 1.34, 2.8], [-0.55, 0.62, 0.96, 1.5, 3], [0, 0.62, 0.96, 1.5, 3], [0.32, 0.58, 0.96, 1.3, 3], [0.62, 0.5, 0.96, 1.06, 2.8]],
    front: fender(0.6, 2.46, 1.04, 0.18), rear: fender(-0.72, -2.44, 0.98, 0.18), off: 0.74, axles: [1.46, -1.44], pillar: -0.62, wide: 0.92, lamp: [2.4, 0.86, 0.74], grille: 'prow',
  },
  shoebox: {
    body: [[-2.55, 0.74, 0.42, 0.9, 5], [-2.4, 0.86, 0.36, 1.02, 6], [-1.2, 0.92, 0.34, 1.07, 7], [0.6, 0.92, 0.34, 1.07, 7], [2.1, 0.88, 0.36, 1.03, 6], [2.44, 0.84, 0.38, 0.98, 5], [2.55, 0.74, 0.46, 0.88, 4]],
    cabin: [[-1.95, 0.5, 0.94, 1.02, 3], [-1.55, 0.64, 0.94, 1.36, 3.4], [-1.1, 0.7, 0.94, 1.52, 3.6], [-0.2, 0.72, 0.94, 1.55, 3.8], [0.28, 0.7, 0.94, 1.48, 3.6], [0.62, 0.65, 0.94, 1.24, 3.2], [0.88, 0.58, 0.94, 1.02, 3]],
    off: 0, axles: [1.45, -1.5], pillar: -0.42, wide: 0.92, lamp: [2.54, 0.82, 0.68], grille: 'mouth', chrome: [-2.2, 2.2, 0.86],
  },
  airflow: {
    body: [[-2.62, 0.3, 0.44, 0.62, 2.6], [-2.3, 0.62, 0.36, 0.92, 2.8], [-1.5, 0.84, 0.32, 1.12, 3.2], [0, 0.92, 0.32, 1.16, 3.6], [1, 0.9, 0.32, 1.14, 3.4], [1.9, 0.82, 0.34, 1.06, 2.8], [2.4, 0.64, 0.38, 0.9, 2.4], [2.62, 0.36, 0.46, 0.7, 2.2]],
    cabin: [[-2.3, 0.3, 0.88, 0.95, 2.6], [-1.7, 0.52, 0.94, 1.28, 2.8], [-1.05, 0.64, 0.98, 1.52, 3], [-0.4, 0.68, 0.98, 1.63, 3.2], [0.1, 0.66, 0.98, 1.6, 3.2], [0.42, 0.62, 0.98, 1.38, 3], [0.7, 0.54, 0.98, 1.1, 2.8]],
    rear: fender(-0.9, -2.5, 0.98), off: 0.82, axles: [1.62, -1.5], pillar: -0.5, wide: 0.95, lamp: [2.42, 0.82, 0.56], grille: 'fall', chrome: [-0.5, 1.4, 0.9],
  },
};
const KINDS = Object.keys(MODELS).filter((k) => k !== 'taxi');
/** Black above all, as most were. */
const PAINTS = [0.006, 0.006, 0.006, 0.014, 0.03, 0.07, 0.16, 0.34];
const SCALE = 0.34 / 5.7, KERB = 1.8;

function car(kind: string, paint: number, roof: number, dark = false): BufferGeometry {
  const c = MODELS[kind]!, m = new Mason(), chrome = 0.62, nose = c.body.at(-1)![0], stern = c.body[0]![0];
  if (c.taxi) paint = roof = 0.42;
  m.hull(c.body, 0, paint, M.metal, 0, 18);
  m.hull(c.cabin, 0, roof, M.cabin, c.pillar, 18);
  for (const s of [1, -1]) {
    const backwards = (r: Rib[]) => (r[0]![0] > r.at(-1)![0] ? [...r].reverse() : r);
    if (c.front) m.hull(c.front, s * c.off, paint, M.metal, 0, 10);
    if (c.rear) m.hull(backwards(c.rear), s * c.off, paint, M.metal, 0, 10);
    for (const x of c.axles) wheel(m, x, 0.37, s * (c.wide - 0.12), 0.37, s);
    const [lx, ly, lz] = c.lamp;
    disc(m, lx + 0.05, ly, s * lz, 0.13, 1, chrome, M.metal); disc(m, lx + 0.05, ly, s * lz, 0.13, -1, paint, M.metal);
    disc(m, lx + 0.06, ly, s * lz, 0.105, 1, dark ? 0.3 : 1.6, dark ? M.metal : M.glow);
    disc(m, stern + 0.02, 0.68, s * (c.wide - 0.22), 0.07, -1, dark ? 0.1 : 1, dark ? M.metal : M.tail); disc(m, stern + 0.02, 0.68, s * (c.wide - 0.22), 0.07, 1, paint, M.metal);
    if (c.chrome) m.bar([c.chrome[0], c.chrome[2], s * (c.off ? c.off + 0.2 : 0.925)], [c.chrome[1], c.chrome[2], s * (c.off ? c.off + 0.2 : 0.925)], 0.035, chrome, M.metal);
    if (c.taxi) for (let i = 0; i < 14; i++) for (let j = 0; j < 2; j++) m.quad([s > 0 ? -1.5 + i * 0.16 : -1.34 + i * 0.16, 0.98 + j * 0.08, s * 0.9], [s * 0.16, 0, 0], [0, 0.08, 0], (i + j) % 2 ? 0.01 : 0.8);
  }
  for (const [x, w] of [[nose + 0.1, c.wide], [stern - 0.08, c.wide]] as const) {
    m.box(x, 0.38, 0, 0.08, 0.15, 2 * w - 0.1, chrome, M.metal, true);
    for (const s of [0.4, -0.4]) m.box(x + Math.sign(x) * 0.03, 0.34, s, 0.07, 0.28, 0.07, chrome, M.metal, true);
  }
  m.bar([0.8, 1.165, 0], [nose - 0.32, 1.09, 0], 0.035, chrome, M.metal);
  const slats = (n: number, w: number, y0: number, h: number, x: number, upright: boolean) => {
    for (let i = 0; i < n; i++) {
      const k = n > 1 ? i / (n - 1) - 0.5 : 0;
      if (upright) m.box(x - 0.18 * (2 * k) ** 2, y0, k * w, 0.04, h, 0.03, chrome, M.metal); else m.box(x, y0 + (k + 0.5) * h, 0, 0.05, 0.035, w, chrome, M.metal);
    }
  };
  if (c.grille === 'crate') { slats(4, 1.05, 0.54, 0.26, nose - 0.01, false); slats(9, 1.05, 0.54, 0.3, nose + 0.01, true); }
  if (c.grille === 'bars') slats(5, 1.1, 0.52, 0.32, nose, false);
  if (c.grille === 'fall') slats(9, 0.6, 0.5, 0.36, nose - 0.02, true);
  if (c.grille === 'prow') for (const s of [1, -1]) for (let i = 0; i < 6; i++) m.bar([nose + 0.01, 0.54 + i * 0.065, 0], [nose - 0.28, 0.54 + i * 0.065, s * 0.32], 0.028, chrome, M.metal);
  if (c.grille === 'mouth') { slats(1, 1.3, 0.66, 0, nose, false); m.hull([[nose - 0.05, 0.02, 0.6, 0.72, 2], [nose + 0.06, 0.11, 0.57, 0.77, 2], [nose + 0.14, 0.02, 0.64, 0.7, 2]], 0, chrome, M.metal, 0, 8); }
  if (c.taxi) { m.box(-0.4, 1.65, 0, 0.24, 0.2, 0.5, 0.1); for (const s of [1, -1]) m.quad([-0.4 + s * 0.125, 1.67, s * 0.24], [0, 0, -s * 0.48], [0, 0.16, 0], 3, M.print, PRINT.taxi); }
  return m.build(SCALE);
}

function disc(m: Mason, x: number, y: number, z: number, r: number, way: number, tint: number, kind: number): void {
  for (let i = 0; i < 10; i++) {
    const p = (k: number): V3 => { const a = (k / 10) * 2 * Math.PI; return [x, y + Math.cos(a) * r, z + Math.sin(a) * r]; };
    const n: V3 = [way, 0, 0], [a, b] = way > 0 ? [p(i), p(i + 1)] : [p(i + 1), p(i)];
    for (const v of [[x, y, z] as V3, a, b]) m.vertex(v, n, tint, 0, 0, kind, 0);
  }
}

/** Tyre, whitewall and hubcap. */
function wheel(m: Mason, x: number, y: number, z: number, r: number, side: number): void {
  const n = 16, ring = (r0: number, r1: number, z0: number, z1: number, tint: number, kind: number) => {
    for (let i = 0; i < n; i++) {
      const p = (k: number, rr: number, zz: number): V3 => { const a = (k / n) * 2 * Math.PI; return [x + Math.cos(a) * rr, y + Math.sin(a) * rr, z + side * zz]; };
      // Wider outside than inside: a parallelogram would leave teeth, and of the hubcap nothing at all.
      const o = p(i, r0, z0), a = p(i + 1, r0, z0), b = p(i, r1, z1), c = p(i + 1, r1, z1), slope = Math.hypot(r1 - r0, z1 - z0), face = (z0 - z1) / slope, t = ((i + 0.5) / n) * 2 * Math.PI, out: V3 = [Math.cos(t) * face, Math.sin(t) * face, (side * (r1 - r0)) / slope];
      for (const q of side > 0 ? [o, b, c, o, c, a] : [o, c, b, o, a, c]) m.vertex(q, out, tint, 0, 0, kind, 0);
    }
  };
  ring(r, r, 0.12, -0.12, 0.012, M.plain);
  ring(r, 0.001, -0.12, -0.12, 0.012, M.plain);
  ring(r * 0.84, r, 0.13, 0.12, 0.012, M.plain);
  ring(r * 0.5, r * 0.84, 0.13, 0.13, 0.75, M.plain);
  ring(0.001, r * 0.5, 0.17, 0.13, 0.6, M.metal);
}

/** Cars left for the night along the avenues, facing the way they came. */
export function parked(layout: Layout, material: Material, random: () => number, most: number): Group {
  const root = new Group(), kinds = ['sedan', 'coupe', 'airflow'], spots: Matrix4[][] = kinds.map(() => []), m4 = new Matrix4();
  for (let i = 0; i < most; i++) {
    const side = i % 4, upright = side < 2, s = side % 2 ? 1 : -1, long = (upright ? layout.slabZ : layout.slabX) / 2, across = s * ((upright ? layout.slabX : layout.slabZ) / 2 + KERB);
    // Spread evenly with some play, so that none stands in another.
    const row = Math.ceil(most / 4), u = ((Math.floor(i / 4) + 0.5 + (random() - 0.5) * 0.5) / row) * 2 * long - long, turn = upright ? (s * Math.PI) / 2 : s > 0 ? 0 : Math.PI;
    spots[Math.floor(random() * kinds.length)]!.push(m4.makeRotationY(turn).setPosition(upright ? across : u, 0, upright ? u : across).clone());
  }
  kinds.forEach((kind, k) => {
    if (!spots[k]!.length) return;
    const o = new InstancedMesh(car(kind, [0.05, 0.2, 0.1][k]!, [0.02, 0.2, 0.05][k]!, true), material, spots[k]!.length);
    spots[k]!.forEach((m, i) => o.setMatrixAt(i, m));
    o.frustumCulled = false;
    root.add(o);
  });
  return root;
}

// ---------------------------------------------------------------- driving

const LANE = 0.32, MID = 0.95, RUN = 4.2, FADE = 0.8;
interface Way { points: [x: number, z: number][]; at: number[]; length: number; crosses: boolean }

/** Corners rounded off, and the distance along it at every point. */
function wayOf(corners: [number, number][], crosses: boolean): Way {
  const points: [number, number][] = [corners[0]!];
  for (let i = 1; i + 1 < corners.length; i++) {
    const [p, a, b] = [corners[i]!, corners[i - 1]!, corners[i + 1]!], pull = (q: [number, number]): [number, number] => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), r = Math.min(0.42, l / 2) / l; return [p[0] + (q[0] - p[0]) * r, p[1] + (q[1] - p[1]) * r]; };
    const s = pull(a), e = pull(b);
    for (let k = 0; k <= 10; k++) { const t = k / 10, u = 1 - t; points.push([u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p[1] + t * t * e[1]]); }
  }
  points.push(corners.at(-1)!);
  const at = [0];
  for (let i = 1; i < points.length; i++) at.push(at[i - 1]! + Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]));
  return { points, at, length: at.at(-1)!, crosses };
}

export class Traffic {
  #mesh: Mesh;
  #way: Way | null = null;
  #s = 0;
  #speed = 0;
  #wait: number;
  #gone = 1;
  #leaving = false;
  #open: { upright: boolean; index: number }[] = [];
  #layout: Layout;
  /** A piece is on the move: no car sets out, and one on the board makes itself scarce. */
  busy = false;

  constructor(readonly material: Material, readonly shared: Shared, layout: Layout, readonly random: () => number) {
    this.#layout = layout;
    this.#mesh = new Mesh(undefined, material);
    this.#mesh.visible = false;
    this.#mesh.frustumCulled = false;
    this.#wait = 3 + random() * 5;
  }
  get object(): Mesh { return this.#mesh; }

  /** Streets that nothing stands across, nor beside a square that is not there. */
  survey(layout: Layout, rules: Ruleset, pieces: readonly Piece[]): void {
    this.#layout = layout;
    const shut = new Set<string>();
    for (const p of pieces) {
      const { list, has } = cubesOf(p);
      for (const [x, y, z] of list) if (!y) { if (has(x + 1, 0, z)) shut.add(`x${p.col + x + 1}`); if (has(x, 0, z + 1)) shut.add(`z${p.row + z + 1}`); }
    }
    for (const s of [...rules.missing, ...rules.blackHoles]) for (const d of [0, 1]) shut.add(`x${s.col + d}`).add(`z${s.row + d}`);
    const all = [...Array.from({ length: layout.cols + 1 }, (_, index) => ({ upright: true, index })), ...Array.from({ length: layout.rows + 1 }, (_, index) => ({ upright: false, index }))];
    this.#open = all.filter((s) => !shut.has(`${s.upright ? 'x' : 'z'}${s.index}`));
  }

  #route(): Way {
    const l = this.#layout, r = this.random, side = () => (r() < 0.5 ? -1 : 1);
    if (!this.#open.length || r() < 0.3) {
      const upright = r() < 0.5, s = side(), dir = side(), long = (upright ? l.slabZ : l.slabX) / 2 + 7, across = s * ((upright ? l.slabX : l.slabZ) / 2 + MID) + (upright ? -dir : dir) * LANE;
      return wayOf(upright ? [[across, -dir * long], [across, dir * long]] : [[-dir * long, across], [dir * long, across]], false);
    }
    const { upright, index } = this.#open[Math.floor(r() * this.#open.length)]!, dir = index % 2 ? -1 : 1, line = upright ? l.x(index) : l.z(index), E = (upright ? l.slabZ : l.slabX) / 2 + MID;
    // Along the street is u, across it w; keeping to the right on the avenue decides which lane it comes from.
    const from = side(), to = side(), hand = upright ? 1 : -1, u0 = -dir * E + hand * -from * LANE, u1 = dir * E + hand * to * LANE;
    const place = (u: number, w: number): [number, number] => (upright ? [w, u] : [u, w]);
    return wayOf([place(u0, line + from * RUN), place(u0, line), place(u1, line), place(u1, line + to * RUN)], true);
  }

  /** The next car, ready at the kerb. */
  #start(): void {
    const r = this.random, paint = PAINTS[Math.floor(r() * PAINTS.length)]!, kind = r() < 0.12 ? 'taxi' : KINDS[Math.floor(r() * KINDS.length)]!;
    this.#mesh.geometry.dispose();
    this.#mesh.geometry = car(kind, paint, r() < 0.18 ? PAINTS[Math.floor(r() * PAINTS.length)]! : paint);
    this.#way = this.#route();
    this.#s = 0;
    this.#speed = 0.7;
    this.#gone = 1; this.#leaving = false;
    this.#place();
  }

  #place(): void {
    const w = this.#way!, { points, at } = w;
    let i = 1;
    while (i < at.length - 1 && at[i]! < this.#s) i++;
    const a = points[i - 1]!, b = points[i]!, t = (this.#s - at[i - 1]!) / (at[i]! - at[i - 1]! || 1), x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, on = Math.max(0, Math.min(1, this.#s / FADE, (w.length - this.#s) / FADE) * this.#gone), m = this.#mesh;
    m.visible = on > 0;
    m.position.set(x, 0, z);
    // It draws up out of the dark small and low, too far off to be seen doing it.
    m.scale.setScalar(Math.max(0.001, on ** 0.5));
    m.rotation.y = Math.atan2(-dz, dx);
    this.shared.car.value.set(x, z, dx / l, dz / l);
    this.shared.carOn.value = on;
  }

  update(dt: number): void {
    const w = this.#way;
    if (!w) { this.#wait -= dt; if (this.#wait < 0 && !this.busy) this.#start(); return; }
    if (this.busy && w.crosses) this.#leaving = true;
    if (this.#leaving) this.#gone = Math.max(0, this.#gone - dt * 2.2);
    // Slower round the corners, and never abruptly.
    let turn = Infinity;
    for (let i = 5; i < w.points.length - 1; i += 11) turn = Math.min(turn, Math.abs(w.at[i]! - this.#s));
    const want = turn < 0.7 ? 0.42 : w.crosses && this.#s > w.at[6]! && this.#s < w.at[Math.max(0, w.at.length - 7)]! ? 0.66 : 0.85;
    this.#speed += (want - this.#speed) * Math.min(1, dt * 2.5);
    this.#s += this.#speed * dt;
    if (this.#s >= w.length || this.#gone === 0) { this.#way = null; this.#mesh.visible = false; this.shared.carOn.value = 0; this.#wait = 10 + this.random() * 25; return; }
    this.#place();
  }

  dispose(): void { this.#mesh.geometry.dispose(); }
}
