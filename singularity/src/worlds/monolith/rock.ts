/**
 * Rock, as distance functions. A stone is its cubes broken along planes, worn, bedded
 * and pitted; the surface is found on a grid and its arrises are then drawn back to where
 * the planes really meet. Pure numbers, so it runs in a worker as well as on the page.
 */
export type V3 = readonly [number, number, number];
export type Field = (x: number, y: number, z: number) => number;
export interface Shape { field: Field; size: V3 }
export interface Surface { position: Float32Array; color: Uint8Array; index: Uint32Array }
type Plane = readonly [nx: number, ny: number, nz: number, offset: number];

export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
export const ease = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export function stream(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------- noise

const PERM = new Uint8Array(512), VALUE = new Float32Array(256);
{
  const r = stream(20261110), p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j]!, p[i]!]; }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255]!;
  for (let i = 0; i < 256; i++) VALUE[i] = r();
}

/** Smooth value noise, 0..1. */
export function noise(x: number, y: number, z: number, seed = 0): number {
  x += (seed % 997) * 7.31; y += (seed % 991) * 3.17; z += (seed % 983) * 5.13;
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = x - xi, fy = y - yi, fz = z - zi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz), X = xi & 255, Y = yi & 255, Z = zi & 255;
  const A = PERM[X]! + Y, B = PERM[X + 1]! + Y, aa = PERM[A]! + Z, ab = PERM[A + 1]! + Z, ba = PERM[B]! + Z, bb = PERM[B + 1]! + Z;
  const at = (i: number) => VALUE[PERM[i]!]!;
  const a0 = at(aa), c0 = at(ab), a1 = at(aa + 1), c1 = at(ab + 1);
  const p = a0 + (at(ba) - a0) * u, q = c0 + (at(bb) - c0) * u, r = a1 + (at(ba + 1) - a1) * u, s = c1 + (at(bb + 1) - c1) * u;
  const m = p + (q - p) * v;
  return m + (r + (s - r) * v - m) * w;
}
const fbm = (x: number, y: number, z: number, seed: number): number =>
  noise(x, y, z, seed) * 0.55 + noise(x * 2.07, y * 2.07, z * 2.07, seed + 101) * 0.3 + noise(x * 4.3, y * 4.3, z * 4.3, seed + 211) * 0.15;

// --------------------------------------------------------------- distances

export function box(x: number, y: number, z: number, hx: number, hy: number, hz: number, round = 0): number {
  const qx = Math.abs(x) - hx + round, qy = Math.abs(y) - hy + round, qz = Math.abs(z) - hz + round;
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0);
  return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0) - round;
}
/** A bound, good near the surface. */
export function ellipsoid(x: number, y: number, z: number, rx: number, ry: number, rz: number): number {
  const a = Math.hypot(x / rx, y / ry, z / rz), b = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return b > 1e-9 ? (a * (a - 1)) / b : -Math.min(rx, ry, rz);
}
export function column(x: number, y: number, z: number, r: number, hy: number, round = 0): number {
  const dx = Math.hypot(x, z) - r + round, dy = Math.abs(y) - hy + round;
  return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) - round;
}
export const blend = (a: number, b: number, k: number): number => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const carve = (a: number, b: number, k: number): number => -blend(-a, -b, k);

export interface Joint { x: number; z: number; nx: number; nz: number; w: number }
export interface Weather {
  seed: number;
  wear: number;
  freq: number;
  /** Bedding: thickness of a layer, how far the soft ones are eaten back, its slant. */
  layer: number;
  strata: number;
  tilt?: number;
  joints?: readonly Joint[];
  /** Undercut near the foot. */
  notch?: number;
  cuts?: readonly Plane[];
  /** How worn a fresh break is beside old skin. */
  fresh?: number;
}

export function weathered(base: Field, w: Weather): Field {
  const { seed, wear, freq, layer, strata, tilt = 0, joints = [], notch = 0, cuts = [], fresh = 1 } = w, reach = wear + strata + notch + 0.6;
  return (x, y, z) => {
    const old = base(x, y, z);
    let d = old;
    for (const c of cuts) { const k = c[0] * x + c[1] * y + c[2] * z - c[3]; if (k > d) d = k; }
    if (d > reach || d < -reach) return d;
    const much = wear * (1 - (1 - fresh) * clamp((d - old) / wear));
    d += much * ((fbm(x * freq, y * freq, z * freq, seed) - 0.5) * 2 + (noise(x * freq * 5.3, y * freq * 5.3, z * freq * 5.3, seed + 17) - 0.5) * 0.8);
    if (strata) {
      const yy = y + tilt * x + 0.8 * (noise(x * 0.04, 0, z * 0.04, seed + 7) - 0.5) * layer;
      d += strata * (0.5 + 0.5 * Math.sin((yy / layer) * Math.PI * 2)) ** 8 * (0.5 + 0.9 * noise(x * 0.1, yy * 0.3, z * 0.1, seed + 9));
    }
    for (const j of joints) d = carve(d, j.w - Math.abs((x - j.x) * j.nx + (z - j.z) * j.nz), j.w * 1.2);
    if (notch) d += notch * Math.exp(-(((y - 0.7) / 0.9) ** 2)) * (0.7 + 0.6 * noise(x * 0.15, 0, z * 0.15, seed + 3));
    return d;
  };
}

/** Cubes ([x, up, depth]) as one block standing on y = 0: their box with the empty cells worn out of it. */
export function cubes(cells: readonly V3[], C: number, round: number): Shape {
  const n = [0, 1, 2].map((a) => 1 + Math.max(...cells.map((c) => c[a]!))), [W, H, D] = n.map((k) => k * C) as [number, number, number];
  const solid = new Set(cells.map((c) => c.join())), empty: number[][] = [];
  for (let i = 0; i < n[0]!; i++) for (let j = 0; j < n[1]!; j++) for (let k = 0; k < n[2]!; k++) {
    if (solid.has(`${i},${j},${k}`)) continue;
    // Pushed out through the shape's own side where it lies on it, so nothing is left standing there.
    const lo = [i, j, k].map((v) => (v - (v === 0 ? 1 : 0)) * C), hi = [i, j, k].map((v, a) => (v + (v === n[a]! - 1 ? 2 : 1)) * C);
    empty.push([(lo[0]! + hi[0]!) / 2 - W / 2, (lo[1]! + hi[1]!) / 2, (lo[2]! + hi[2]!) / 2 - D / 2, (hi[0]! - lo[0]!) / 2, (hi[1]! - lo[1]!) / 2, (hi[2]! - lo[2]!) / 2]);
  }
  return {
    size: [W, H, D],
    field: (x, y, z) => {
      let d = box(x, y - H / 2, z, W / 2, H / 2, D / 2, round);
      for (const e of empty) d = carve(d, -box(x - e[0]!, y - e[1]!, z - e[2]!, e[3]!, e[4]!, e[5]!), round * 1.3);
      return d;
    },
  };
}

/** A block broken on every side: a random convex body, about r in size. */
export function polytope(R: () => number, cx: number, cy: number, cz: number, r: number, sx = 1, sy = 1, sz = 1, n = 11): Field {
  const sides: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], planes: Plane[] = [];
  for (let i = 0; i < n; i++) {
    const s = sides[i], v = s ? s.map((c) => c + (R() - 0.5) * 0.5) : [R() - 0.5, R() - 0.5, R() - 0.5], l = Math.hypot(...v), [a, b, c] = v.map((q) => q / l) as [number, number, number];
    planes.push([a, b, c, r * Math.hypot(a * sx, b * sy, c * sz) * (0.82 + R() * 0.3)]);
  }
  return (x, y, z) => {
    let d = -Infinity;
    for (const [a, b, c, o] of planes) { const k = a * (x - cx) + b * (y - cy) + c * (z - cz) - o; if (k > d) d = k; }
    return d;
  };
}

// ----------------------------------------------------------------- surface

const CORNER = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, (c >> 1) & 1, c >> 2] as const);
const EDGE = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const;

/** Surface nets: a point in each cell the surface passes through, joined into faces. What reaches over a side of the box, or its top, is cut off flat there, never left open; the underside may be. */
export function mesh(f: Field, lo: V3, hi: V3, cell: number): { position: Float32Array; index: Uint32Array } {
  const n = [0, 1, 2].map((a) => Math.max(3, Math.ceil((hi[a]! - lo[a]!) / cell) + 1)), [nx, ny, nz] = n as [number, number, number];
  const [sx, sy, sz] = n.map((k, a) => (hi[a]! - lo[a]!) / (k - 1)) as [number, number, number], strideY = nx, strideZ = nx * ny;
  const field = new Float32Array(nx * ny * nz), point = new Int32Array(nx * ny * nz).fill(-1), pos: number[] = [], index: number[] = [];
  for (let k = 0, q = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const d = f(lo[0] + i * sx, lo[1] + j * sy, lo[2] + k * sz);
    field[q++] = d < 0 && (!i || !k || i === nx - 1 || k === nz - 1 || j === ny - 1) ? 1e-3 : d;
  }
  const v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const at = i + j * strideY + k * strideZ;
    let mask = 0;
    for (let c = 0; c < 8; c++) { const o = CORNER[c]!; v[c] = field[at + o[0] + o[1] * strideY + o[2] * strideZ]!; if (v[c]! < 0) mask |= 1 << c; }
    if (!mask || mask === 255) continue;
    let x = 0, y = 0, z = 0, m = 0;
    for (const [a, b] of EDGE) {
      const va = v[a]!, vb = v[b]!;
      if (va < 0 === vb < 0) continue;
      const t = va / (va - vb), p = CORNER[a]!, q = CORNER[b]!;
      x += p[0] + (q[0] - p[0]) * t; y += p[1] + (q[1] - p[1]) * t; z += p[2] + (q[2] - p[2]) * t; m++;
    }
    point[at] = pos.length / 3;
    pos.push(lo[0] + (i + x / m) * sx, lo[1] + (j + y / m) * sy, lo[2] + (k + z / m) * sz);
  }
  // Each grid line the surface crosses gives a face between the four cells round it.
  for (const [along, u, w, ku, kw] of [[1, strideY, strideZ, 1, 2], [strideY, strideZ, 1, 2, 0], [strideZ, 1, strideY, 0, 1]] as const) {
    const end = along === 1 ? 0 : along === strideY ? 1 : 2;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const c = [i, j, k];
      if (c[end]! >= n[end]! - 1 || c[ku]! < 1 || c[kw]! < 1 || c[ku]! >= n[ku]! - 1 || c[kw]! >= n[kw]! - 1) continue;
      const at = i + j * strideY + k * strideZ, a = field[at]! < 0;
      if (a === field[at + along]! < 0) continue;
      const p = point[at - u - w]!, q = point[at - w]!, r = point[at]!, s = point[at - u]!;
      if (a) index.push(p, q, r, p, r, s); else index.push(p, r, q, p, s, r);
    }
  }
  return { position: new Float32Array(pos), index: new Uint32Array(index) };
}

/** Rock breaks to an edge, but meshing rounds it off: points near two or three planes go onto all of them. */
export function sharpen(pos: Float32Array, index: Uint32Array, cuts: readonly Plane[], block: Field, cell: number, inside: (p: [number, number, number]) => void): void {
  const tol = cell * 0.6, e = cell * 0.2, ks = new Float64Array(cuts.length), was = pos.slice(), moved = new Uint8Array(pos.length / 3);
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i]!, y = pos[i + 1]!, z = pos[i + 2]!, b = block(x, y, z);
    let top = b;
    cuts.forEach((q, c) => { const k = (ks[c] = q[0] * x + q[1] * y + q[2] * z - q[3]); if (k > top) top = k; });
    const near = [...cuts.keys()].filter((c) => ks[c]! > top - tol).sort((p, q) => ks[q]! - ks[p]!).slice(0, 3);
    if (!near.length) continue;
    const N: V3[] = near.map((c) => cuts[c]! as unknown as V3), K = near.map((c) => ks[c]!);
    if (N.length < 3 && b > top - tol) {
      const g = [block(x + e, y, z) - block(x - e, y, z), block(x, y + e, z) - block(x, y - e, z), block(x, y, z + e) - block(x, y, z - e)], l = Math.hypot(...g);
      if (l > 1e-9) { N.push(g.map((v) => v / l) as unknown as V3); K.push(b); }
    }
    let d: number[] | null = null;
    for (let m = N.length; m >= 2 && !d; m--) d = onto(N.slice(0, m), K.slice(0, m));
    if (!d || Math.hypot(...d) > tol * 1.6) continue;
    const p: [number, number, number] = [x - d[0]!, y - d[1]!, z - d[2]!];
    inside(p);
    pos.set(p, i);
    moved[i / 3] = 1;
  }
  // Drawn past one another, points turn the face between them over, and the rock lies in folds. Those go back to where they were.
  const across = (at: Float32Array, a: number, b: number, c: number): V3 => {
    const ux = at[b]! - at[a]!, uy = at[b + 1]! - at[a + 1]!, uz = at[b + 2]! - at[a + 2]!, vx = at[c]! - at[a]!, vy = at[c + 1]! - at[a + 1]!, vz = at[c + 2]! - at[a + 2]!;
    return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  };
  for (let again = true; again;) {
    again = false;
    for (let t = 0; t < index.length; t += 3) {
      const face = [index[t]!, index[t + 1]!, index[t + 2]!] as const;
      if (!moved[face[0]] && !moved[face[1]] && !moved[face[2]]) continue;
      const [a, b, c] = face, m = across(was, a * 3, b * 3, c * 3), n = across(pos, a * 3, b * 3, c * 3);
      if (m[0] * n[0] + m[1] * n[1] + m[2] * n[2] > 0) continue;
      for (const p of face) if (moved[p]) { moved[p] = 0; for (let k = 0; k < 3; k++) pos[p * 3 + k] = was[p * 3 + k]!; again = true; }
    }
  }
}

/** The least step that meets every plane; null where they are nearly parallel. */
function onto(N: readonly V3[], K: readonly number[]): number[] | null {
  const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], G = N.map((a) => N.map((b) => dot(a, b)));
  const det3 = (a: readonly (readonly number[])[]) => a[0]![0]! * (a[1]![1]! * a[2]![2]! - a[1]![2]! * a[2]![1]!) - a[0]![1]! * (a[1]![0]! * a[2]![2]! - a[1]![2]! * a[2]![0]!) + a[0]![2]! * (a[1]![0]! * a[2]![1]! - a[1]![1]! * a[2]![0]!);
  // Two planes are three with a harmless one between them.
  const M = N.length === 3 ? G : [[G[0]![0]!, G[0]![1]!, 0], [G[1]![0]!, G[1]![1]!, 0], [0, 0, 1]], k = N.length === 3 ? K : [...K, 0], det = det3(M);
  if (Math.abs(det) < 0.04) return null;
  const lam = [0, 1, 2].map((j) => det3(M.map((row, r) => row.map((v, c) => (c === j ? k[r]! : v)))) / det);
  return [0, 1, 2].map((a) => N.reduce((s, n, j) => s + lam[j]! * n[a]!, 0));
}

// ------------------------------------------------------------------ colour

export interface Stone { dark: V3; light: V3; band: number; varnish: V3; lichen: number }
export const STONES = {
  basalt: { dark: [0.2, 0.205, 0.225], light: [0.31, 0.32, 0.345], band: 0.55, varnish: [0.09, 0.09, 0.1], lichen: 0.22 },
  sandstone: { dark: [0.68, 0.54, 0.4], light: [0.82, 0.7, 0.53], band: 0.7, varnish: [0.32, 0.21, 0.14], lichen: 0.12 },
  redrock: { dark: [0.44, 0.29, 0.21], light: [0.62, 0.43, 0.3], band: 0.6, varnish: [0.22, 0.14, 0.11], lichen: 0.1 },
  cream: { dark: [0.58, 0.51, 0.42], light: [0.76, 0.69, 0.57], band: 0.5, varnish: [0.32, 0.26, 0.21], lichen: 0.2 },
  grey: { dark: [0.36, 0.35, 0.35], light: [0.5, 0.49, 0.48], band: 0.45, varnish: [0.16, 0.15, 0.15], lichen: 0.3 },
} as const satisfies Record<string, Stone>;
export type StoneName = keyof typeof STONES;
const LICHEN: V3 = [0.5, 0.54, 0.42];

/** Bands of uneven thickness, varnish run down what stands upright, lichen on what faces up, hollows darker. */
export function tint(st: Stone, x: number, y: number, z: number, ny: number, open: number, seed: number): [number, number, number] {
  const pos = y * st.band + 1.6 * (noise(x * 0.05, y * 0.02, z * 0.05, seed) - 0.5);
  const b = clamp(0.5 + 0.16 * Math.sin(pos * Math.PI * 2) + 0.1 * Math.sin(pos * 5.1 + 1.3) + 0.35 * (noise(x * 0.08, y * 0.9, z * 0.08, seed + 3) - 0.5));
  const mottle = 0.85 + 0.3 * noise(x * 0.3, y * 0.3, z * 0.3, seed + 5);
  const streak = ease((noise(x * 0.45, y * 0.035, z * 0.45, seed + 11) - 0.45) * 3.5) * (1 - Math.abs(ny)) * 0.45;
  const moss = ny > 0.45 ? ease((noise(x * 0.6, y * 0.6, z * 0.6, seed + 13) - 0.62) * 6) * st.lichen * ease((ny - 0.45) * 4) : 0;
  return [0, 1, 2].map((i) => {
    let c = (st.dark[i]! + (st.light[i]! - st.dark[i]!) * b) * mottle;
    c += (st.varnish[i]! - c) * streak;
    c += (LICHEN[i]! - c) * moss;
    return c * (0.42 + 0.58 * open);
  }) as [number, number, number];
}

/** Area-weighted vertex normals. */
export function normals(pos: Float32Array, index: Uint32Array): Float32Array {
  const out = new Float32Array(pos.length);
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i]! * 3, b = index[i + 1]! * 3, c = index[i + 2]! * 3;
    const ux = pos[b]! - pos[a]!, uy = pos[b + 1]! - pos[a + 1]!, uz = pos[b + 2]! - pos[a + 2]!, vx = pos[c]! - pos[a]!, vy = pos[c + 1]! - pos[a + 1]!, vz = pos[c + 2]! - pos[a + 2]!;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const k of [a, b, c]) { out[k]! += x; out[k + 1]! += y; out[k + 2]! += z; }
  }
  for (let i = 0; i < out.length; i += 3) { const l = Math.hypot(out[i]!, out[i + 1]!, out[i + 2]!) || 1; out[i]! /= l; out[i + 1]! /= l; out[i + 2]! /= l; }
  return out;
}

const linear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/** Colours travel as linear light in bytes, square-rooted so that the darks keep their steps. */
export const packed = (c: number): number => Math.round(clamp(Math.sqrt(linear(clamp(c)))) * 255);

// -------------------------------------------------------- the pieces' stones

export interface Cut { cells: readonly V3[] | null; disc: { r: number; h: number } | null; cube: number; stone: StoneName; seed: number; fine: number }

/** One rough-cut stone, centred on its box and never past it. */
export function cutStone({ cells, disc, cube: S, stone, seed, fine }: Cut): Surface {
  const R = stream(seed ^ 0x51ed270b), st = STONES[stone], cuts: Plane[] = [], corners: V3[] = [];
  let W: number, H: number, D: number, base: Field;
  if (disc) {
    W = D = disc.r * 2; H = disc.h;
    base = (x, y, z) => column(x, y, z, disc.r, H / 2, H * 0.08);
    for (let i = 0; i < 32; i++) { const a = (i / 16) * Math.PI * 2; corners.push([Math.cos(a) * disc.r, i < 16 ? H / 2 : -H / 2, Math.sin(a) * disc.r]); }
  } else {
    const b = cubes(cells!, S, S * 0.025);
    [W, H, D] = b.size;
    base = (x, y, z) => b.field(x, y + H / 2, z);
    for (const [i, j, k] of cells!) for (const o of CORNER) corners.push([(i + o[0]) * S - W / 2, (j + o[1]) * S - H / 2, (k + o[2]) * S - D / 2]);
  }
  const unit = disc ? disc.h * 1.6 : S, big = disc ? 1 : Math.sqrt(Math.min(W, H, D) / S);
  const cut = (v: number[], depth: number) => {
    const l = Math.hypot(...v), [a, b, c] = v.map((q) => q / l) as [number, number, number];
    cuts.push([a, b, c, Math.max(...corners.map((p) => p[0] * a + p[1] * b + p[2] * c)) - depth]);
  };
  const off = (k: number) => (R() - 0.5) * k, sign = () => (R() < 0.5 ? -1 : 1);
  if (disc) {
    for (let c = 0; c < 16; c++) { const a = R() * Math.PI * 2; cut([Math.cos(a), off(1.8), Math.sin(a)], unit * (0.08 + R() * 0.2)); }
    for (let c = 0; c < 10; c++) { const a = R() * Math.PI * 2, t = 0.1 + R() * 0.3; cut([Math.cos(a) * t, c & 1 ? 1 : -1, Math.sin(a) * t], unit * (0.02 + R() * 0.07)); }
  } else {
    // Corners broken off, long facets down the arrises, and each face pitched a little off true.
    for (const o of CORNER) cut(o.map((v) => v * 2 - 1 + off(0.9)), unit * big * (0.1 + R() * 0.17));
    for (let c = 0; c < 12; c++) { const v = [sign(), sign(), sign()]; v[c % 3] = off(0.5); cut(v, unit * big * (0.045 + R() * 0.12)); }
    const dims = [W / S, H / S, D / S];
    for (let f = 0; f < 6; f++) {
      const axis = f >> 1, area = dims[(axis + 1) % 3]! * dims[(axis + 2) % 3]!;
      for (let k = 0, n = 2 + Math.floor(R() * 2) + Math.round(area * 0.6); k < n; k++) { const v = [off(0.7), off(0.7), off(0.7)]; v[axis] = f & 1 ? 1 : -1; cut(v, unit * (0.02 + R() * 0.07)); }
    }
  }
  // Shells of stone knocked out of the edges, hollow as a break in hard rock is.
  const half = [W / 2, H / 2, D / 2], rim = corners.filter((p) => disc || p.filter((v, a) => Math.abs(v) > half[a]! - 1e-6).length > 1);
  const scoops = Array.from({ length: disc ? 5 : 3 + Math.round(rim.length / 5) }, () => {
    const p = rim[Math.floor(R() * rim.length)]!, r = unit * (0.22 + R() * 0.34), out1 = p.map((v, a) => (disc || Math.abs(v) > half[a]! - 1e-6 ? Math.sign(v) : 0)), l = Math.hypot(...out1), run = disc ? -1 : Math.floor(R() * 3);
    // Somewhere along an outer edge, its middle outside the stone, so that it only bites the arris.
    return [...p.map((v, a) => v * (a === run ? 0.4 + R() * 0.6 : 1) + ((a === run ? 0 : out1[a]!) / l) * r * 0.74), r] as unknown as readonly [number, number, number, number];
  });
  const inset = unit * 0.03, block: Field = (x, y, z) => {
    let d = base(x, y, z) + inset;
    for (const [a, b, c, r] of scoops) { const k = r - Math.hypot(x - a, y - b, z - c); if (k > d) d = k; }
    return d;
  };
  const rough = weathered(block, { seed, wear: unit * 0.03, freq: 2.2 / unit, layer: unit * 0.3, strata: stone === 'sandstone' ? unit * 0.022 : 0, cuts, fresh: 0.3 });
  const bound: Field = disc ? (x, y, z) => column(x, y, z, disc.r, H / 2) : (x, y, z) => box(x, y, z, W / 2, H / 2, D / 2);
  const f: Field = (x, y, z) => Math.max(rough(x, y, z), bound(x, y, z)), cell = unit / fine, pad = cell * 1.5;
  const { position, index } = mesh(f, [-W / 2 - pad, -H / 2 - pad, -D / 2 - pad], [W / 2 + pad, H / 2 + pad, D / 2 + pad], cell);
  const hold = (v: number, h: number) => clamp(v, -h, h);
  sharpen(position, index, cuts, block, cell, (p) => {
    p[1] = hold(p[1], H / 2);
    if (disc) { const k = Math.min(1, disc.r / Math.hypot(p[0], p[2])); p[0] *= k; p[2] *= k; } else { p[0] = hold(p[0], W / 2); p[2] = hold(p[2], D / 2); }
  });
  const nor = normals(position, index), color = new Uint8Array((position.length / 3) * 4), step = unit * 0.28, deep = unit * 0.13, k = 3.2 / unit;
  for (let i = 0, c = 0; i < position.length; i += 3, c += 4) {
    const x = position[i]!, y = position[i + 1]!, z = position[i + 2]!, nx = nor[i]!, ny = nor[i + 1]!, nz = nor[i + 2]!;
    const open = clamp(0.35 + f(x + nx * step, y + ny * step, z + nz * step) / step);
    // Fresh stone shows along a broken arris, where there is little rock behind the surface.
    const arris = ease(((1 + f(x - nx * deep, y - ny * deep, z - nz * deep) / deep) - 0.12) * 2.2), fleck = 0.9 + 0.2 * noise((x * 9) / unit, (y * 9) / unit, (z * 9) / unit, seed + 29);
    const rgb = tint(st, x * k, y * k, z * k, ny, open, seed);
    for (let a = 0; a < 3; a++) color[c + a] = packed(rgb[a]! * fleck * (1 + 0.28 * arris) + 0.025 * arris);
    color[c + 3] = Math.round(open * 255);
  }
  return { position, color, index };
}
