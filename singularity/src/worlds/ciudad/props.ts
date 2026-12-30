/** Small things a city is full of, laid by a Mason: trees, people, cars, lamps, cranes. */
import { Color, IcosahedronGeometry, Matrix4, type BufferGeometry } from 'three';
import { Mason } from './massing';

type Random = () => number;
export const pick = <T>(list: readonly T[], random: Random): T => list[Math.floor(random() * list.length)]!;
export const range = (random: Random, a: number, b: number): number => a + (b - a) * random();

export const LEAVES = ['#5f7e4a', '#6a8a52', '#567446', '#728e58', '#4e6a3e'];
const TURNED = ['#c98a3c', '#d6a24c', '#b9713a'], BLOSSOM = ['#e3b9bd', '#ecd0cf', '#d9a5ae'];
/** People span the human range of skin. */
export const SKIN = ['#f1d3bd', '#e3b596', '#c98f68', '#a56b45', '#7d4c30', '#5b3622', '#3f281a'];
export const CLOTHES = ['#2f3f55', '#8a3d34', '#d9d5ca', '#4c5a44', '#c39a4a', '#22262c', '#6d7f92', '#a86f5c'];
export const PAINTS = ['#a85a4a', '#d8d0c0', '#3a3a3e', '#5a6e84', '#c4a056', '#7a7e80', '#e8e2d4', '#6a8296', '#2c3a4a'];

const m4 = new Matrix4(), scale = new Matrix4(), balls = new Map<number, BufferGeometry>();
/** A lumpy ball with soft normals: one clump of leaves. */
function ball(detail: number): BufferGeometry {
  let g = balls.get(detail);
  if (!g) {
    g = new IcosahedronGeometry(1, detail);
    const p = g.getAttribute('position'), n = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.07 * Math.sin(x * 5 + y * 3) + 0.06 * Math.sin(z * 6 - y * 4 + 1);
      n.setXYZ(i, x, y, z);
      p.setXYZ(i, x * k, y * k, z * k);
    }
    balls.set(detail, g);
  }
  return g;
}

function leaves(b: Mason, x: number, y: number, z: number, rx: number, ry: number, color: string, detail: number): void {
  const c = b.paint(color), out = new Color();
  // Darker below and inside, a warm edge on top: what the light does in a real crown.
  b.solid(ball(detail), m4.makeTranslation(x, y, z).multiply(scale.makeScale(rx, ry, rx)), (_x, h) => out.copy(c).multiplyScalar(0.62 + 0.5 * (h * 0.5 + 0.5)));
}

export function tree(b: Mason, x: number, z: number, k: number, random: Random, o: { y?: number; plain?: boolean; detail?: number } = {}): void {
  const y = o.y ?? 0, r = random(), detail = o.detail ?? 1, color = o.plain ? '#ffffff' : r < 0.1 ? pick(TURNED, random) : r < 0.18 ? pick(BLOSSOM, random) : pick(LEAVES, random), trunk = 0.075 * k;
  b.drum(x, y, z, 0.011 * k, 0.008 * k, trunk + 0.03 * k, '#5d4a38', 5, null);
  const kind = random();
  if (kind < 0.25) leaves(b, x, y + trunk + 0.08 * k, z, 0.05 * k, 0.092 * k, color, detail);
  else if (kind < 0.55) leaves(b, x, y + trunk + 0.055 * k, z, 0.075 * k, 0.066 * k, color, detail);
  else for (let i = 0; i < 3; i++) { const a = i * 2.1 + random(), d = 0.036 * k; leaves(b, x + Math.sin(a) * d, y + trunk + (0.045 + 0.025 * i) * k, z + Math.cos(a) * d, (0.05 + 0.012 * random()) * k, 0.048 * k, color, detail); }
}

/** Somebody, about 1.75 m at the city's scale. `null` colours leave the clothes to the traffic's own tint. */
export function person(b: Mason, x: number, z: number, skin: string, clothes: string | null, y = 0): void {
  b.drum(x, y, z, 0.0055, 0.0078, 0.026, '#2b2d33', 4, null);
  b.drum(x, y + 0.024, z, 0.0082, 0.006, 0.022, clothes ?? '#ffffff', 5, null);
  b.drum(x, y + 0.047, z, 0.0055, 0.0045, 0.011, skin, 5);
}

/** A car pointing along +x, painted white where it takes its own colour. */
export function car(b: Mason, k = 1, long = false): void {
  const L = (long ? 0.1 : 0.062) * k, W = (long ? 0.024 : 0.0225) * k, h = (long ? 0.05 : 0.02) * k, glass = '#18222b';
  b.box(-L, 0.005, -W, L, 0.005 + h, W, '#ffffff', 'xXYzZ');
  if (long) {
    for (const s of [-1, 1]) b.box(-L * 0.94, 0.028 * k, s * (W + 0.0006) - 0.0004, L * 0.9, 0.044 * k, s * (W + 0.0006) + 0.0004, glass, s > 0 ? 'Z' : 'z');
    b.box(L, 0.024 * k, -W * 0.9, L + 0.0008, 0.046 * k, W * 0.9, glass, 'X');
  } else {
    const y0 = 0.005 + h, y1 = y0 + 0.0145 * k, a0 = -L * 0.72, a1 = L * 0.38, c0 = -L * 0.5, c1 = L * 0.1, w0 = W * 0.94, w1 = W * 0.8;
    b.quad([a0, y0, w0], [a1, y0, w0], [c1, y1, w1], [c0, y1, w1], glass);
    b.quad([a1, y0, -w0], [a0, y0, -w0], [c0, y1, -w1], [c1, y1, -w1], glass);
    b.quad([a1, y0, w0], [a1, y0, -w0], [c1, y1, -w1], [c1, y1, w1], glass);
    b.quad([a0, y0, -w0], [a0, y0, w0], [c0, y1, w1], [c0, y1, -w1], glass);
    b.quad([c0, y1, w1], [c1, y1, w1], [c1, y1, -w1], [c0, y1, -w1], '#ffffff');
  }
  // The shade it stands in.
  b.quad([-L * 1.06, 0.001, W * 1.25], [L * 1.06, 0.001, W * 1.25], [L * 1.06, 0.001, -W * 1.25], [-L * 1.06, 0.001, -W * 1.25], '#17181b');
  for (const s of [-1, 1]) {
    b.glow = 3;
    b.box(L, 0.013 * k, s * W * 0.7 - 0.004 * k, L + 0.001, 0.02 * k, s * W * 0.7 + 0.004 * k, '#f8e8c4', 'X');
    b.glow = 1.6;
    b.box(-L - 0.001, 0.014 * k, s * W * 0.72 - 0.004 * k, -L, 0.021 * k, s * W * 0.72 + 0.004 * k, '#c42a1c', 'x');
  }
  b.glow = 0;
}

/** A street lamp; its arm reaches along +x. */
export function lamp(b: Mason, high: number): void {
  b.drum(0, 0, 0, 0.011, 0.006, high, '#3a3e44', 6, null);
  b.box(-0.006, high - 0.012, -0.005, 0.1, high, 0.005, '#3a3e44');
  b.box(0.055, high - 0.02, -0.011, 0.11, high - 0.012, 0.011, '#30343a', 'xXYzZ');
  b.glow = 3;
  b.box(0.058, high - 0.021, -0.009, 0.107, high - 0.02, 0.009, '#ffe2ae', 'y');
  b.glow = 0;
}

/** A square lattice between two points, along y (a mast) or along x (a jib). */
function lattice(b: Mason, along: 'x' | 'y', from: number, to: number, y: number, s: number, color: string, thick: number): void {
  const bar = (a0: number, a1: number, u0: number, u1: number, v: number, side: boolean) => {
    // A flat strip on one side of the lattice, from (a0, u0) to (a1, u1).
    const len = Math.hypot(a1 - a0, u1 - u0), ox = (-(u1 - u0) / len) * thick * 0.42, oy = ((a1 - a0) / len) * thick * 0.42;
    const p = (a: number, u: number): [number, number, number] => (along === 'y' ? (side ? [v, a, u] : [u, a, v]) : side ? [a, y + u, v] : [a, y + v, u]);
    const q = [p(a0 + ox, u0 + oy), p(a1 + ox, u1 + oy), p(a1 - ox, u1 - oy), p(a0 - ox, u0 - oy)] as const;
    b.quad(q[0], q[1], q[2], q[3], color); b.quad(q[3], q[2], q[1], q[0], color);
  };
  const h = s / 2, t = thick / 2, n = Math.max(1, Math.round((to - from) / s)), step = (to - from) / n;
  for (const u of [-h, h]) for (const v of [-h, h]) {
    if (along === 'y') b.box(u - t, from, v - t, u + t, to, v + t, color, 'xXzZ'); else b.box(from, y + u - t, v - t, to, y + u + t, v + t, color, 'YyzZ');
  }
  for (let i = 0; i < n; i++) for (const v of [-h, h]) for (const side of [true, false]) {
    const up = i % 2 ? 1 : -1;
    bar(from + i * step, from + (i + 1) * step, -h * up, h * up, v, side);
  }
}

export const CRANE = '#d9a92f';
export function craneMast(b: Mason, high: number): void {
  b.box(-0.17, 0, -0.17, 0.17, 0.05, 0.17, '#a9a79f');
  lattice(b, 'y', 0.05, high, 0, 0.15, CRANE, 0.016);
}
/** What turns: cab, jib, counterweight, hook. Its foot is at y = 0. */
export function craneTop(b: Mason, jib: number, drop: number): void {
  b.drum(0, -0.02, 0, 0.11, 0.11, 0.05, '#6f7276', 12);
  lattice(b, 'x', -1.05, jib, 0.16, 0.12, CRANE, 0.012);
  lattice(b, 'y', 0.03, 0.62, 0, 0.09, CRANE, 0.012);
  b.box(-1.08, -0.06, -0.09, -0.78, 0.13, 0.09, '#84868a');
  for (const [x, y] of [[-0.95, 0.22], [jib * 0.72, 0.22]] as const) {
    const n = 0.0035;
    b.quad([0, 0.62, n], [x, y, n], [x, y + 0.008, n], [0, 0.628, n], '#3c3f44'); b.quad([x, y, -n], [0, 0.62, -n], [0, 0.628, -n], [x, y + 0.008, -n], '#3c3f44');
  }
  b.glow = 0.7;
  b.box(0.06, -0.02, 0.05, 0.22, 0.15, 0.19, '#dfe3e4');
  b.glow = 0;
  const x = jib * 0.62;
  b.drum(x, 0.1 - drop, 0, 0.0035, 0.0035, drop, '#25272b', 4, null);
  b.box(x - 0.03, 0.05 - drop, -0.02, x + 0.03, 0.11 - drop, 0.02, '#d7a21e');
  b.glow = 3.4;
  for (const [a, y] of [[jib, 0.24], [-1.05, 0.24], [0, 0.63]] as const) b.drum(a, y, 0, 0.018, 0.018, 0.032, '#e32a1a', 8);
  b.glow = 0;
}
