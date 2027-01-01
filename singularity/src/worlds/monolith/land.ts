/**
 * What stands on the plain: every piece in the game as weathered geology, basalt behind
 * Dark's end and sandstone behind Light's, among spires, fins, arches and ridges, with
 * mesas on the horizon. One fixed plan, kept clear of the camera's room and of the moon.
 */
import { box, blend, carve, clamp, column, cubes, ease, ellipsoid, mesh, noise, normals, packed, polytope, sharpen, stream, STONES, tint, weathered, type Field, type Joint, type Shape, type Stone, type V3 } from './rock';
import { groundAt, type Tris } from './ground';

const cells = (vox: string): V3[] => vox.split(';').map((t) => { const [x, row, up] = t.split(',').map(Number) as [number, number, number]; return [x, up, row]; });
const block = (w: number, up: number, d: number): V3[] => Array.from({ length: w * up * d }, (_, i) => [i % w, Math.floor(i / w) % up, Math.floor(i / (w * up))]);

interface Pose { cells?: V3[]; disc?: boolean; pedestal?: boolean; fallen?: boolean; /** Reads face on, so it is turned to the board. */ face?: boolean }
/** All eighteen, as rock would stand; the second pose is Dark's where there are two. */
const FORMS: readonly (readonly [Pose, Pose?])[] = [
  [{ disc: true }], [{ cells: block(1, 1, 1), pedestal: true }], [{ cells: block(2, 2, 2) }],
  [{ cells: block(1, 2, 1) }, { cells: block(2, 1, 1), fallen: true }], [{ cells: block(1, 2, 2) }],
  [{ cells: block(1, 3, 1) }, { cells: block(3, 1, 1), fallen: true }], [{ cells: block(3, 1, 2) }, { cells: block(3, 2, 1) }],
  [{ cells: cells('0,0,0;0,0,1;1,0,1'), face: true }],
  [{ cells: cells('0,0,0;0,0,1;1,0,1;2,0,0;2,0,1'), face: true }],
  [{ cells: cells('0,0,0;0,0,1;0,0,2;1,0,2;2,0,0;2,0,1;2,0,2'), face: true }],
  [{ cells: cells('0,0,0;0,0,1;1,0,1;2,0,1;3,0,0;3,0,1'), face: true }],
  [{ cells: cells('0,0,0;1,0,0;1,0,1;2,0,1'), face: true }],
  [{ cells: cells('0,0,0;0,0,1;1,0,1;2,0,1;2,0,2'), face: true }],
  [{ cells: cells('0,0,0;1,0,0;0,1,0;0,0,1') }],
  [{ cells: cells('1,0,0;0,0,1;1,0,1;2,0,1'), face: true }],
  [{ cells: cells('0,0,0;1,0,0;0,0,1;0,0,2'), face: true }],
  [{ cells: cells('0,0,0;1,0,0;0,0,1;0,1,1') }], [{ cells: cells('0,0,0;0,0,1;1,0,0;1,1,0') }],
];

function formOf(pose: Pose, C: number, R: () => number): Shape {
  if (pose.disc) {
    const r = C * 1.05, w = C * 0.32;
    return { size: [w * 2, r * 1.82, r * 2], field: (x, y, z) => column(y - r * 0.82, x, z, r, w, Math.min(0.9, w * 0.35)) };
  }
  const { field, size } = cubes(pose.cells!, C, C * (0.04 + R() * 0.04));
  if (!pose.pedestal) return { field, size };
  const ph = C * (0.75 + R() * 0.3);
  return {
    size: [size[0], size[1] + ph, size[2]],
    field: (x, y, z) => blend(field(x, y - ph, z), Math.max(Math.hypot(x, z) - C * (0.26 + 0.12 * Math.max(0, (ph - y) / ph)) * (1 + 0.15 * Math.sin(y * 1.7)), y - ph - C * 0.2, -y - 1), C * 0.25),
  };
}

interface Wild extends Shape { layer: number; strata: number; wear: number; tilt?: number; joints?: Joint[]; face?: boolean }
const table = (W: number, D: number, H: number, foot: number): Field => (x, y, z) =>
  blend(box(x, y - H / 2, z, W / 2, H / 2, D / 2, 1.5), ellipsoid(x, y + H * 0.05, z, W / 2 + H * 0.4, H * foot, D / 2 + H * 0.4), H * 0.2);

const WILD: Record<string, (R: () => number) => Wild> = {
  mesa(R) { const W = 16 + R() * 18, D = 12 + R() * 12, H = 10 + R() * 15; return { field: table(W, D, H, 0.32), size: [W + H * 0.8, H, D + H * 0.8], layer: 2.2 + R() * 1.4, strata: 0.8, wear: 0.7 }; },
  butte(R) { const W = 9 + R() * 8, D = 8 + R() * 7, H = 17 + R() * 16; return { field: table(W, D, H, 0.3), size: [W + H * 0.8, H, D + H * 0.8], layer: 2 + R() * 1.2, strata: 0.75, wear: 0.6 }; },
  spire(R) {
    const r = 1.3 + R() * 1.3, H = 10 + R() * 12, cap = r * (1.7 + R() * 0.5);
    return {
      size: [cap * 2, H + r * 0.75, cap * 1.8], layer: 0.9 + R() * 0.5, strata: 0.45, wear: 0.25,
      field: (x, y, z) => {
        const waist = r * (1 - 0.35 * Math.exp(-(((y - H * 0.78) / (H * 0.12)) ** 2)) + 0.25 * Math.max(0, (H * 0.3 - y) / H));
        return blend(Math.max(Math.hypot(x, z) - waist, y - H, -y - 1), ellipsoid(x, y - H, z, cap, r * 0.75, cap * 0.9), r * 0.4);
      },
    };
  },
  fins(R) {
    const n = 2 + Math.floor(R() * 3), t = 1.6 + R() * 1.4, L = 12 + R() * 12, H = 8 + R() * 8, gap = t * 2.4, W = (n - 1) * gap + t, hs = Array.from({ length: n }, () => H * (0.7 + R() * 0.3));
    return {
      size: [W + 2, H, L + 2], layer: 1.2 + R() * 0.6, strata: 0.35, wear: 0.35,
      field: (x, y, z) => blend(Math.min(...hs.map((h, i) => box(x - (i * gap - W / 2 + t / 2), y - h / 2, z, t / 2, h / 2, L / 2, t * 0.45))), box(x, y, z, W / 2 + 1, 1.2, L / 2 + 1, 1), 1.4),
    };
  },
  dome(R) {
    const rx = 9 + R() * 8, ry = 5 + R() * 4, rz = 8 + R() * 6, facets = polytope(R, 0, -ry * 0.25, 0, 1, rx, ry, rz, 16);
    return { size: [rx * 2, ry * 0.75, rz * 2], layer: 0.8 + R() * 0.5, strata: 0.25, tilt: 0.3 + R() * 0.4, wear: 0.3, field: (x, y, z) => carve(ellipsoid(x, y + ry * 0.25, z, rx, ry, rz), facets(x, y, z), 0.6) };
  },
  balanced(R) {
    const br = 2.6 + R() * 2, ph = 3 + R() * 3, pr = br * 0.42, cap = polytope(R, 0, ph + br * 0.75, 0, br, 1.2, 0.85, 1), foot = polytope(R, 0, ph * 0.5, 0, 1, pr * 1.3, ph * 0.55, pr * 1.3, 9);
    return { size: [br * 2.6, ph + br * 1.7, br * 2.2], layer: 0.9, strata: 0.2, wear: 0.25, field: (x, y, z) => Math.min(cap(x, y, z), Math.max(foot(x, y, z), Math.hypot(x, z) - pr * (1 + 0.5 * Math.max(0, (ph - y) / ph)), -y - 1)) };
  },
  boulders(R) {
    const parts = Array.from({ length: 3 + Math.floor(R() * 4) }, () => { const r = 1.4 + R() * 2.6, a = R() * Math.PI * 2, d = R() * 4.5; return polytope(R, Math.cos(a) * d, r * (0.45 + R() * 0.3), Math.sin(a) * d, r, 0.9 + R() * 0.5, 0.6 + R() * 0.4, 0.9 + R() * 0.5); });
    return { size: [18, 8, 18], layer: 1, strata: 0.1, wear: 0.2, field: (x, y, z) => Math.min(...parts.map((f) => f(x, y, z))) };
  },
  corridor(R) {
    const L = 16 + R() * 14, t = 2.4 + R() * 1.6, gap = 1.2 + R() * 1.4, H = 7 + R() * 7;
    const wall = (x: number, y: number, z: number, s: number) => Math.max(box(x, y - H / 2, z - s * (gap / 2 + t / 2), L / 2, H / 2, t / 2, 0.5), y - H * (0.78 + 0.22 * noise(x * 0.25, s, 0.5, 131)));
    return { size: [L + 1, H, gap + t * 2 + 1], layer: 1.1 + R() * 0.6, strata: 0.35, wear: 0.3, face: true, field: (x, y, z) => blend(Math.min(wall(x, y, z, -1), wall(x, y, z, 1)), box(x, y, z, L / 2 + 0.5, 0.8, gap / 2 + t + 0.5, 0.5), 0.8) };
  },
  ridge(R) {
    const L = 22 + R() * 16, w = 4 + R() * 3, H = 8 + R() * 8, crest = (x: number) => H * (0.55 + 0.3 * noise(x * 0.12, 3.3, 0.5, 141) + 0.18 * Math.abs(Math.sin(x * 0.9 + noise(x * 0.3, 1.1, 0, 143) * 4)));
    return { size: [L, H * 1.05, w + 1], layer: 1.4 + R() * 0.8, strata: 0.3, wear: 0.3, face: true, field: (x, y, z) => { const c = crest(x); return Math.max(Math.abs(z) - (w / 2) * Math.max(0.15, 1 - Math.max(0, y) / (c * 1.05)), y - c, Math.abs(x) - L / 2, -y - 1) * 0.8; } };
  },
  arch(R) {
    const L = 16 + R() * 8, t = 3 + R() * 2, H = 10 + R() * 5;
    return { size: [L, H, t], layer: 1.3 + R() * 0.6, strata: 0.4, wear: 0.4, face: true, field: (x, y, z) => carve(box(x, y - H / 2, z, L / 2, H / 2, t / 2, t * 0.4), -ellipsoid(x, y - H * 0.38, z, L * 0.3, H * 0.36, t * 3), 1) };
  },
  jointed(R) {
    const W = 14 + R() * 12, D = 10 + R() * 10, H = 3 + R() * 3.5, s = 3 + R() * 2, joints: Joint[] = [];
    for (let x = -W / 2 + s; x < W / 2; x += s * (0.8 + R() * 0.4)) joints.push({ x, z: 0, nx: 1, nz: 0.08 * (R() - 0.5), w: 0.18 });
    for (let z = -D / 2 + s; z < D / 2; z += s * (0.8 + R() * 0.4)) joints.push({ x: 0, z, nx: 0.08 * (R() - 0.5), nz: 1, w: 0.18 });
    return { size: [W, H, D], layer: 0.9, strata: 0.25, wear: 0.3, joints, field: (x, y, z) => box(x, y - H / 2, z, W / 2, H / 2, D / 2, 0.7) };
  },
};
const NEAR = 'spire spire spire spire fins fins dome balanced balanced boulders boulders boulders arch jointed jointed corridor corridor ridge'.split(' ');
const HORIZON = 'mesa mesa mesa mesa butte butte butte butte ridge ridge'.split(' ');

interface Job { shape: Shape; stone: Stone; seed: number; at: [number, number]; turn: number; lean: number; sink: number; cell: number; layer: number; strata: number; wear: number; freq: number; notch: number; tilt: number; joints: Joint[]; breaks: number }

export function plan(clear: number, moon: number, fine: number): Job[] {
  const R = stream(20261110), placed: [number, number, number][] = [], jobs: Job[] = [];
  const place = (rho: number, a0: number, a1: number, lo: number, hi: number, edge: number): { x: number; z: number; a: number } | null => {
    const from = Math.max(clear + rho + 2, lo);
    for (let t = 0; t < 220; t++) {
      const a = a0 + R() * (a1 - a0), r = from + R() * Math.max(0, hi - from) + Math.max(0, t - 150) * 1.5, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (r + rho > edge || Math.abs(Math.atan2(Math.sin(a - moon), Math.cos(a - moon))) < 0.17 + (rho + 3) / r) continue;
      if (placed.every((p) => Math.hypot(p[0] - x, p[1] - z) > p[2] + rho + 3)) { placed.push([x, z, rho]); return { x, z, a }; }
    }
    return null;
  };
  const turned = (a: number) => Math.atan2(-Math.cos(a), -Math.sin(a)) + (R() - 0.5) * 0.5;
  FORMS.forEach(([first, second], i) => {
    for (const side of fine < 1 ? [i % 2] : [0, 1]) {
      const pose = side && second ? second : first, C = 5 + R() * 2.4, shape = formOf(pose, C, R), rho = Math.hypot(shape.size[0], shape.size[2]) / 2 + (pose.fallen ? 2 : 0.8), mid = side ? -Math.PI / 2 : Math.PI / 2;
      const at = place(rho, mid - 1.25, mid + 1.25, 0, clear + rho + 34, FAR_EDGE);
      if (!at) continue;
      jobs.push({
        shape, stone: side ? STONES.basalt : STONES.sandstone, seed: 1000 + jobs.length * 37, at: [at.x, at.z],
        turn: pose.disc ? Math.PI - at.a + (R() - 0.5) * 0.5 : pose.face ? turned(at.a) : R() * Math.PI * 2, lean: pose.fallen ? 0.12 + R() * 0.12 : (R() - 0.5) * 0.06, sink: pose.fallen ? C * 0.25 : 0.4 + R() * 0.6,
        cell: C / (8.5 * fine), layer: 0.9 + R() * 0.8, strata: C * 0.04, wear: C * 0.03, freq: 1.5 / C, notch: pose.fallen || pose.disc ? 0 : 0.3 + R() * 0.25, tilt: 0,
        joints: Array.from({ length: 1 + Math.floor(R() * 3) }, () => { const a = R() * Math.PI; return { x: (R() - 0.5) * shape.size[0] * 0.7, z: (R() - 0.5) * shape.size[2] * 0.7, nx: Math.cos(a), nz: Math.sin(a), w: 0.1 + R() * 0.12 }; }), breaks: 4 + Math.floor(R() * 5),
      });
    }
  });
  const kinds = [STONES.redrock, STONES.cream, STONES.sandstone, STONES.grey, STONES.redrock, STONES.basalt];
  const wild = (names: string[], lo: number, hi: number, edge: number, size: number) => names.forEach((name, i) => {
    if (fine < 1 && i % 3 === 2) return;
    const w = WILD[name]!(R), rho = Math.hypot(w.size[0], w.size[2]) / 2, sector = ((i + R() * 0.8) / names.length) * Math.PI * 2, at = place(rho, sector - 0.6, sector + 0.6, lo, hi, edge);
    if (!at) return;
    // Dark country behind Dark, warm behind Light, with strangers among them.
    const stone = R() < 0.3 ? kinds[Math.floor(R() * kinds.length)]! : at.z < -20 ? (R() < 0.6 ? STONES.basalt : STONES.grey) : R() < 0.5 ? STONES.redrock : STONES.cream;
    jobs.push({ shape: w, stone, seed: 5000 + i * 53 + Math.round(lo), at: [at.x, at.z], turn: w.face ? turned(at.a) : R() * Math.PI * 2, lean: 0, sink: 0.8 + R(), cell: size, layer: w.layer, strata: w.strata, wear: w.wear, freq: 0.25, notch: 0.3, tilt: w.tilt ?? 0, joints: w.joints ?? [], breaks: 0 });
  });
  wild(NEAR, clear + 25, 112, 128, 0.85 / fine);
  wild(HORIZON, 112, 150, 172, 1.7 / fine);
  return jobs;
}
const FAR_EDGE = 128;

export function build(j: Job, floor: readonly [number, number]): { position: Float32Array; color: Uint8Array; index: Uint32Array } {
  const { shape, stone, seed, cell } = j, [W, H, D] = shape.size, R = stream(seed), cuts: [number, number, number, number][] = [];
  for (let c = 0; c < j.breaks; c++) {
    const a = R() * Math.PI * 2, up = R() * 1.1 - 0.15, l = Math.hypot(1, up), n = [Math.cos(a) / l, up / l, Math.sin(a) / l] as const;
    const reach = Math.abs(n[0]) * W / 2 + Math.max(0, n[1]) * H + Math.abs(n[2]) * D / 2;
    cuts.push([n[0], n[1], n[2], reach * (1 - 0.1 - R() * 0.16)]);
  }
  const f = weathered(shape.field, { seed, wear: j.wear, freq: j.freq, layer: j.layer, strata: j.strata, tilt: j.tilt, joints: j.joints, notch: j.notch, cuts, fresh: 0.4 });
  // A wide one goes deeper, for the ground falls away under it.
  const pad = cell * 1.6, { position, index } = mesh(f, [-W / 2 - pad, Math.max(W, D) > 30 ? -2.6 : -1.6, -D / 2 - pad], [W / 2 + pad, H + pad, D / 2 + pad], cell);
  if (cuts.length) sharpen(position, index, cuts, shape.field, cell, () => {});
  const nor = normals(position, index), color = new Uint8Array((position.length / 3) * 4), step = Math.max(cell * 2.5, 1.2);
  const c = Math.cos(j.turn), s = Math.sin(j.turn), cl = Math.cos(j.lean), sl = Math.sin(j.lean), base = groundAt(j.at[0], j.at[1], floor) - j.sink;
  for (let i = 0, k = 0; i < position.length; i += 3, k += 4) {
    const x = position[i]!, y = position[i + 1]!, z = position[i + 2]!, nx = nor[i]!, ny = nor[i + 1]!, nz = nor[i + 2]!;
    const open = clamp(f(x + nx * step, y + ny * step, z + nz * step) / step) * (0.6 + 0.4 * ease(y / 3)), rgb = tint(stone, x, y, z, ny, open, seed);
    for (let a = 0; a < 3; a++) color[k + a] = packed(rgb[a]!);
    color[k + 3] = Math.round(open * 255);
    const lx = x * cl - y * sl, ly = x * sl + y * cl;
    position[i] = lx * c + z * s + j.at[0]; position[i + 1] = ly + base; position[i + 2] = z * c - lx * s + j.at[1];
  }
  return { position, color, index };
}

/** Broken stones: thick on the slope and the plain, a few small ones on the plates, none on the board's floor. */
function rubble(count: number, floor: readonly [number, number], heightAt: (x: number, z: number) => number | null, clear: number): ReturnType<typeof build>[] {
  const R = stream(77), kinds = [0, 1, 2, 3].map((i) => { const f = polytope(stream(900 + i), 0, 0, 0, 1, 1, 0.75, 0.85, 12); return mesh(f, [-1.6, -1.4, -1.6], [1.6, 1.4, 1.6], 0.5); }), out: ReturnType<typeof build>[] = [];
  for (let i = 0; i < count; i++) {
    const small = R() < 0.16, a = R() * Math.PI * 2, d = small ? 1 + R() * 9 : 15 + R() ** 1.6 * 55, r = Math.hypot(Math.cos(a) * floor[0], Math.sin(a) * floor[1]) + d, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const size = small ? 0.05 + R() * R() * 0.24 : Math.min(0.25 + R() * R() * 2.2, r < clear ? 1.1 : 9), y = small ? heightAt(x, z) : groundAt(x, z, floor);
    if (y === null) continue;
    const m = kinds[i % 4]!, t = R() * Math.PI * 2, c = Math.cos(t) * size, s = Math.sin(t) * size, position = new Float32Array(m.position.length), color = new Uint8Array((m.position.length / 3) * 4), st = z < 0 ? STONES.basalt : R() < 0.4 ? STONES.redrock : STONES.sandstone;
    for (let k = 0, q = 0; k < position.length; k += 3, q += 4) {
      const px = m.position[k]!, py = m.position[k + 1]!, pz = m.position[k + 2]!;
      position[k] = px * c + pz * s + x; position[k + 1] = (py + 0.45) * size + y; position[k + 2] = pz * c - px * s + z;
      const rgb = tint(st, px + i, py, pz, 0.3, 0.55 + 0.45 * clamp(py + 0.6), i);
      for (let b = 0; b < 3; b++) color[q + b] = packed(rgb[b]! * 0.95);
      color[q + 3] = Math.round(clamp(0.35 + 0.65 * (py + 0.7)) * 255);
    }
    out.push({ position, color, index: m.index });
  }
  return out;
}

export interface Land { sectors: Tris[]; shade: Uint8Array; shadeSize: number; shadeHalf: number }

/** Everything standing, merged by bearing so that what is behind the camera is never drawn. */
export function land(o: { floor: readonly [number, number]; clear: number; moon: number; sun: V3; fine: number; stones: number; heightAt(x: number, z: number): number | null }): Land {
  const jobs = plan(o.clear, o.moon, o.fine), sectors = 6, bins: ReturnType<typeof build>[][] = Array.from({ length: sectors }, () => []);
  const bin = (x: number, z: number) => bins[Math.floor(((Math.atan2(z, x) / (2 * Math.PI) + 1) % 1) * sectors)]!;
  const size = 1024, half = 118, shade = new Uint8Array(size * size).fill(255), k = size / (2 * half);
  for (const j of jobs) {
    const g = build(j, o.floor);
    bin(j.at[0], j.at[1]).push(g);
    // Its shadow, thrown flat on the plain.
    const y0 = groundAt(j.at[0], j.at[1], o.floor), px = new Float32Array(g.position.length / 3), pz = new Float32Array(g.position.length / 3);
    for (let i = 0; i < px.length; i++) { const h = Math.max(0, g.position[i * 3 + 1]! - y0) / o.sun[1]; px[i] = (g.position[i * 3]! - o.sun[0] * h + half) * k; pz[i] = (g.position[i * 3 + 2]! - o.sun[2] * h + half) * k; }
    for (let i = 0; i < g.index.length; i += 3) fill(shade, size, px, pz, g.index[i]!, g.index[i + 1]!, g.index[i + 2]!);
  }
  for (const g of rubble(o.stones, o.floor, o.heightAt, o.clear)) bin(g.position[0]!, g.position[2]!).push(g);
  return { sectors: bins.map(merge), shade: soften(soften(shade, size), size), shadeSize: size, shadeHalf: half };
}

function fill(out: Uint8Array, n: number, x: Float32Array, y: Float32Array, a: number, b: number, c: number): void {
  const ax = x[a]!, ay = y[a]!, bx = x[b]!, by = y[b]!, cx = x[c]!, cy = y[c]!, area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (Math.abs(area) < 1e-6) return;
  const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(n - 1, Math.ceil(Math.max(ax, bx, cx))), y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(n - 1, Math.ceil(Math.max(ay, by, cy)));
  for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
    const u = ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / area, v = ((cx - bx) * (py - by) - (cy - by) * (px - bx)) / area, w = 1 - u - v;
    if (u >= -0.01 && v >= -0.01 && w >= -0.01) out[py * n + px] = 0;
  }
}
function soften(a: Uint8Array, n: number): Uint8Array {
  const b = new Uint8Array(a.length);
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) { const i = y * n + x; b[i] = (a[i]! * 4 + (a[i - 1]! + a[i + 1]! + a[i - n]! + a[i + n]!) * 2 + a[i - n - 1]! + a[i - n + 1]! + a[i + n - 1]! + a[i + n + 1]!) >> 4; }
  for (let i = 0; i < n; i++) b[i] = b[(n - 1) * n + i] = b[i * n] = b[i * n + n - 1] = 255;
  return b;
}
function merge(parts: { position: Float32Array; color: Uint8Array; index: Uint32Array }[]): Tris {
  const v = parts.reduce((s, p) => s + p.position.length / 3, 0), t = parts.reduce((s, p) => s + p.index.length, 0), out = { position: new Float32Array(v * 3), color: new Uint8Array(v * 4), index: new Uint32Array(t) };
  let a = 0, b = 0;
  for (const p of parts) {
    out.position.set(p.position, a * 3); out.color.set(p.color, a * 4);
    for (let i = 0; i < p.index.length; i++) out.index[b + i] = p.index[i]! + a;
    a += p.position.length / 3; b += p.index.length;
  }
  return out;
}
