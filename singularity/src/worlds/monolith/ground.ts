/**
 * The plateau: polygonal plates of fractured rock (the cells of a scatter of points),
 * the board's own floor one level sheet of the same rock with a ragged edge, two broken
 * ledges down, and a plain that rolls away. The same ground on every visit.
 */
import { clamp, ease, noise, normals, packed, stream, type V3 } from './rock';

export interface Extent { hx: number; hz: number }
/** What a job hands back for drawing. `tone` is colour (square root of linear) and openness. */
export interface Tris { position: Float32Array; color: Uint8Array; index: Uint32Array | null; normal?: Float32Array }

export const FAR = 190;
/** The level floor takes in the board and the room its pieces are set out in. */
export const floorOf = (e: Extent): readonly [number, number] => [e.hx + 0.55, e.hz + 2.6];
const outside = (x: number, z: number, [rx, rz]: readonly [number, number]): number => Math.hypot(Math.max(Math.abs(x) - rx, 0), Math.max(Math.abs(z) - rz, 0));

/** Where the plateau breaks off in a direction, how wide the broken slope is, and its two drops. */
function ledge(x: number, z: number): { edge: number; wide: number; first: number; second: number } {
  const l = Math.hypot(x, z) || 1, c = x / l, s = z / l;
  return {
    edge: 12 + 7 * (noise(c * 1.3 + 4, s * 1.3, 0.5, 41) - 0.5) + 3 * (noise(c * 4.2, s * 4.2, 1.5, 43) - 0.5),
    wide: 6 + 5 * (noise(c * 2.1, s * 2.1, 2.5, 47) - 0.5),
    first: 1.3 + 0.9 * noise(c * 3.1, s * 3.1, 3.5, 51), second: 1.8 + 1.4 * noise(c * 2.6, s * 2.6, 4.5, 53),
  };
}

export function groundAt(x: number, z: number, floor: readonly [number, number]): number {
  const d = outside(x, z, floor), { edge, wide, first, second } = ledge(x, z), far = ease((d - edge - wide - 3) / 14);
  return -0.55 + 0.05 * (noise(x * 0.33, 0.7, z * 0.33, 61) - 0.5)
    - first * ease((d - edge + 0.7) / 1.4) - second * ease((d - edge - wide + 1.1) / 2.2)
    + far * (3 * (noise(x * 0.016, 1.1, z * 0.016, 67) - 0.5) + 0.9 * (noise(x * 0.07, 2.1, z * 0.07, 71) - 0.5));
}

const mix = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const PALE: V3 = [0.6, 0.545, 0.49], NIGHT: V3 = [0.27, 0.28, 0.33], DAY: V3 = [0.72, 0.56, 0.42];

/** Basalt country behind Dark's end, sandstone behind Light's, a ragged line between; paler round the board. */
function plateTone(x: number, z: number, d: number): V3 {
  const side = ease((z + 14 * (noise(x * 0.05, 5.3, z * 0.05, 91) - 0.5)) / 26 + 0.5);
  const c = mix(PALE, mix(NIGHT, DAY, side), 0.16 + 0.62 * ease((d - 1.5) / 9)), m = 0.86 + 0.26 * noise(x * 0.4, 0.9, z * 0.4, 93);
  return [c[0] * m, c[1] * m, c[2] * m];
}

function plainTone(x: number, y: number, z: number, d: number, edge: number, steep: number): V3 {
  const side = ease((z + 4 + 12 * (noise(x * 0.04, 3.3, z * 0.04, 73) - 0.5)) / 10);
  let c = mix(mix([0.25, 0.26, 0.31], [0.7, 0.55, 0.42], side), [0.5, 0.38, 0.32], ease((d - edge - 5) / 9) * 0.7);
  if (steep > 0.25) c = mix(c, mix([0.34, 0.25, 0.21], [0.62, 0.48, 0.38], (0.5 + 0.5 * Math.sin(y * 2.6 + 3 * noise(x * 0.05, 0, z * 0.05, 79))) * (0.35 + 0.65 * side)), ease((steep - 0.25) * 2.5));
  const m = (0.78 + 0.44 * noise(x * 0.12, 0.3, z * 0.12, 83)) * (0.4 + 0.6 * ease((d - edge + 0.5) / 1.5));
  return [c[0] * m, c[1] * m, c[2] * m];
}

/** Rings from under the floor out to the horizon. */
export function terrain(e: Extent, floor: readonly [number, number], round: number): Tris {
  const rings = [0, 0.9, 2.5, 4.5, 6.6, 8.4, 9.6, 10.8, 12, 13.2, 14.4, 15.6, 16.8, 18, 19.2, 20.6, 22.4, 24.5, 27, 30, 33.5, 37.5, 42, 47, 53, 60, 68, 77, 87, 98, 111, 126, 143, 162, FAR], n = round;
  const position = new Float32Array(rings.length * n * 3), index: number[] = [];
  rings.forEach((r, i) => {
    for (let j = 0; j < n; j++) {
      const a = (j / n) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), r0 = Math.min(e.hx / Math.max(1e-6, Math.abs(c)), e.hz / Math.max(1e-6, Math.abs(s))) * 0.9;
      const at = r0 + (r * (FAR - r0)) / FAR, x = c * at, z = s * at, k = (i * n + j) * 3;
      position[k] = x; position[k + 1] = groundAt(x, z, floor); position[k + 2] = z;
      if (i) { const p = (i - 1) * n + j, q = (i - 1) * n + ((j + 1) % n), t = i * n + ((j + 1) % n), u = i * n + j; index.push(p, q, u, q, t, u); }
    }
  });
  const tris = new Uint32Array(index), normal = normals(position, tris), color = new Uint8Array(rings.length * n * 4);
  for (let k = 0; k < rings.length * n; k++) {
    const x = position[k * 3]!, y = position[k * 3 + 1]!, z = position[k * 3 + 2]!, c = plainTone(x, y, z, outside(x, z, floor), ledge(x, z).edge, 1 - normal[k * 3 + 1]!);
    c.forEach((v, a) => { color[k * 4 + a] = packed(v); });
    color[k * 4 + 3] = 255;
  }
  return { position, color, index: tris, normal };
}

// ------------------------------------------------------------------ plates

type P2 = [number, number];
interface Poly { p: P2[]; tag: number[] }

/** Keeps the side of a line (through m, facing d) that lies away from d; the new edge gets `tag`. */
function clip({ p, tag }: Poly, d: P2, m: P2, mark: number): Poly {
  const out: Poly = { p: [], tag: [] }, side = (q: P2) => (q[0] - m[0]) * d[0] + (q[1] - m[1]) * d[1];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length]!, fa = side(a), fb = side(b), k = fa / (fa - fb), cross = (): P2 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    if (fa <= 0) { out.p.push(a); out.tag.push(tag[i]!); if (fb > 0) { out.p.push(cross()); out.tag.push(mark); } } else if (fb <= 0) { out.p.push(cross()); out.tag.push(tag[i]!); }
  });
  return out;
}
/** Draws a counter-clockwise outline in along the edges that `which` picks. */
function drawIn(poly: Poly, by: number, which: (tag: number) => boolean = () => true): Poly {
  let out = poly;
  poly.p.forEach((a, i) => {
    if (!which(poly.tag[i]!) || out.p.length < 3) return;
    const b = poly.p[(i + 1) % poly.p.length]!, ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez) || 1, n: P2 = [ez / l, -ex / l];
    out = clip(out, n, [a[0] - n[0] * by, a[1] - n[1] * by], poly.tag[i]!);
  });
  return out;
}
const areaOf = (p: P2[]): number => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]!; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
const middle = (p: P2[]): P2 => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];

function meets(p: P2[], rx: number, rz: number): boolean {
  const rect: P2[] = [[-rx, -rz], [rx, -rz], [rx, rz], [-rx, rz]], axes: P2[] = [[1, 0], [0, 1], ...p.map((a, i): P2 => { const b = p[(i + 1) % p.length]!; return [b[1] - a[1], a[0] - b[0]]; })];
  return axes.every(([x, z]) => {
    const on = (q: P2) => q[0] * x + q[1] * z, a = p.map(on), b = rect.map(on);
    return Math.max(...a) >= Math.min(...b) && Math.max(...b) >= Math.min(...a);
  });
}

export function plates(e: Extent, spacing: number): { floor: Tris; plates: Tris; heightAt(x: number, z: number): number | null } {
  const floorRect = floorOf(e), [rx, rz] = floorRect, E = Math.max(rx, rz) + 27, R = stream(0x2b9d71c3), seeds: P2[] = [], grid = new Map<string, number[]>();
  for (let gx = -E; gx <= E; gx += spacing) for (let gz = -E; gz <= E; gz += spacing) {
    const x = gx + (R() - 0.5) * spacing * 0.95, z = gz + (R() - 0.5) * spacing * 0.95;
    // Some points are left out away from the board, so the plates come in every size.
    if (outside(x, z, floorRect) > 3 && R() < 0.3) continue;
    const key = `${Math.floor(x / spacing)},${Math.floor(z / spacing)}`;
    grid.set(key, [...(grid.get(key) ?? []), seeds.length]);
    seeds.push([x, z]);
  }
  const near = ([x, z]: P2): number[] => {
    const out: number[] = [], cx = Math.floor(x / spacing), cz = Math.floor(z / spacing);
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) out.push(...(grid.get(`${cx + a},${cz + b}`) ?? []));
    return out;
  };
  const L = spacing * 2.2, cells = seeds.map((s, i) => {
    let c: Poly = { p: [[s[0] - L, s[1] - L], [s[0] + L, s[1] - L], [s[0] + L, s[1] + L], [s[0] - L, s[1] + L]], tag: [-1, -1, -1, -1] };
    for (const j of near(s)) if (j !== i && c.p.length > 2) { const q = seeds[j]!; c = clip(c, [q[0] - s[0], q[1] - s[1]], [(s[0] + q[0]) / 2, (s[1] + q[1]) / 2], j); }
    return c;
  });
  const kind = cells.map((c) => {
    if (c.p.length < 3) return 'none';
    const m = middle(c.p), d = outside(m[0], m[1], floorRect), l = ledge(m[0], m[1]);
    return meets(c.p, rx, rz) ? 'floor' : d < l.edge ? 'plateau' : d < l.edge + l.wide + 1 && Math.max(Math.abs(m[0]), Math.abs(m[1])) < E - spacing * 1.5 ? 'slope' : 'none';
  });
  const make = () => ({ pos: [] as number[], col: [] as number[] });
  const floor = make(), rest = make();
  const push = (o: typeof floor, p: readonly number[], c: V3, open: number) => { o.pos.push(p[0]!, p[1]!, p[2]!); o.col.push(packed(c[0]), packed(c[1]), packed(c[2]), Math.round(open * 255)); };
  const dim = (c: V3, k: number): V3 => [c[0] * k, c[1] * k, c[2] * k];
  /** A wall from an edge down into the dark. */
  const wall = (o: typeof floor, a: readonly number[], b: readonly number[], base: number, c: V3) => {
    const a1 = [a[0]!, base, a[2]!], b1 = [b[0]!, base, b[2]!], low = dim(c, 0.45);
    for (const [p, top] of [[a, 1], [b1, 0], [a1, 0], [a, 1], [b, 1], [b1, 0]] as const) push(o, p, top ? c : low, top ? 0.75 : 0.1);
  };
  const tops = new Map<number, { h: number; tx: number; tz: number; m: P2; p: P2[] }[]>();
  cells.forEach((c, i) => {
    const K = kind[i]!;
    if (K === 'none') return;
    if (K === 'floor') {
      const { p, tag } = drawIn(c, 0.035, (t) => kind[t] !== 'floor'), tone = (q: P2) => plateTone(q[0], q[1], 0);
      for (let k = 1; k + 1 < p.length; k++) for (const q of [p[0]!, p[k + 1]!, p[k]!]) push(floor, [q[0], 0, q[1]], tone(q), 1);
      p.forEach((a, k) => { if (kind[tag[k]!] !== 'floor') { const b = p[(k + 1) % p.length]!; wall(floor, [a[0], 0, a[1]], [b[0], 0, b[1]], -0.9, dim(tone(a), 0.75)); } });
      return;
    }
    const m = middle(c.p), d = outside(m[0], m[1], floorRect), r = stream(0x9e3779b9 ^ Math.imul(i, 2654435761));
    if (K === 'plateau' && d > 4 && r() < 0.05) return;
    let h: number, tx: number, tz: number;
    if (K === 'plateau') {
      h = 0.03 + 0.1 * ease(d / 2.5) + 0.45 * ease((d - 1) / 9) * (0.3 + 0.7 * r()) + (r() - 0.35) * 0.1 * ease(d / 3);
      if (d > 3 && r() < 0.1) h += 0.15 + r() * 0.28;
      h = clamp(h, 0.02, 0.85);
      const tilt = d > 2 && r() < 0.25 ? 0.16 : 0.05;
      tx = (r() - 0.5) * tilt; tz = (r() - 0.5) * tilt;
    } else {
      const away = Math.hypot(...m) || 1;
      h = groundAt(m[0], m[1], floorRect) + 0.12 + r() * 0.45;
      tx = (-m[0] / away) * (0.06 + r() * 0.18) + (r() - 0.5) * 0.08; tz = (-m[1] / away) * (0.06 + r() * 0.18) + (r() - 0.5) * 0.08;
    }
    const gap = 0.03 + Math.min(0.09, d * 0.004) + r() * 0.025, whole = drawIn(c, gap), parts: [Poly, number][] = [];
    if (whole.p.length < 3) return;
    if (d > 1.5 && r() < 0.28 && areaOf(whole.p) > 1.2) {
      const a = r() * Math.PI, n: P2 = [Math.cos(a), Math.sin(a)], q = middle(whole.p), w = gap * 0.8;
      parts.push([clip(whole, n, [q[0] - n[0] * w, q[1] - n[1] * w], -1), 0], [clip(whole, [-n[0], -n[1]], [q[0] + n[0] * w, q[1] + n[1] * w], -1), (r() - 0.4) * 0.14]);
    } else parts.push([whole, 0]);
    const kept: { h: number; tx: number; tz: number; m: P2; p: P2[] }[] = [];
    for (const [outer, dh] of parts) {
      if (outer.p.length < 3) continue;
      const hp = K === 'slope' ? h + dh : Math.max(0.02, h + dh), y = (q: P2, by: number) => [q[0], hp + tx * (q[0] - m[0]) + tz * (q[1] - m[1]) + by, q[1]];
      const inner = drawIn(outer, 0.05 + r() * 0.09).p, drop = 0.025 + r() * 0.06, rim = outer.p.map((q) => y(q, -drop + (r() - 0.5) * 0.03));
      const tone = dim(plateTone(m[0], m[1], d), 0.84 + r() * 0.3), base = Math.min(...rim.map((q) => q[1]!)) - (K === 'slope' ? 1.6 : 0.9);
      const top = (inner.length > 2 ? inner : outer.p).map((q) => y(q, (r() - 0.5) * 0.012));
      for (let k = 1; k + 1 < top.length; k++) for (const q of [top[0]!, top[k + 1]!, top[k]!]) push(rest, q, tone, 1);
      if (inner.length > 2) {
        // The broken rim: walk both outlines together, always stepping to the nearer next corner.
        const gapTo = (a: readonly number[], b: readonly number[]) => (a[0]! - b[0]!) ** 2 + (a[2]! - b[2]!) ** 2, lip = dim(tone, 1.12);
        let t = 0;
        top.forEach((q, k) => { if (gapTo(q, rim[0]!) < gapTo(top[t]!, rim[0]!)) t = k; });
        for (let a = 0, b = 0; a < rim.length || b < top.length;) {
          const ra = rim[a % rim.length]!, rn = rim[(a + 1) % rim.length]!, tb = top[(t + b) % top.length]!, tn = top[(t + b + 1) % top.length]!;
          if (b >= top.length || (a < rim.length && gapTo(rn, tb) <= gapTo(ra, tn))) { for (const q of [ra, tb, rn]) push(rest, q, lip, 1); a++; } else { for (const q of [ra, tb, tn]) push(rest, q, lip, 1); b++; }
        }
      }
      rim.forEach((a, k) => wall(rest, a, rim[(k + 1) % rim.length]!, base, dim(tone, 0.7)));
      kept.push({ h: hp, tx, tz, m, p: outer.p });
    }
    tops.set(i, kept);
  });
  const done = (o: typeof floor): Tris => ({ position: new Float32Array(o.pos), color: new Uint8Array(o.col), index: null });
  return {
    floor: done(floor), plates: done(rest),
    /** Height of the plate at a point; null in a crack or on the board's floor. */
    heightAt(x, z) {
      let best = -1, least = Infinity;
      for (const j of near([x, z])) { const q = seeds[j]!, dd = (q[0] - x) ** 2 + (q[1] - z) ** 2; if (dd < least) { least = dd; best = j; } }
      const part = tops.get(best)?.find((t) => t.p.every((a, i) => { const b = t.p[(i + 1) % t.p.length]!; return (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]) >= 0; }));
      return part ? part.h + part.tx * (x - part.m[0]) + part.tz * (z - part.m[1]) : null;
    },
  };
}
