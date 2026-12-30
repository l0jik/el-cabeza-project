/**
 * The rock's skin, worked out as real relief: heights first, then slopes and hollows
 * from them, so the low light rakes every groove. Each sheet is one RGBA image:
 * slope along x and z, a multiplier for the colour (160 = unchanged), and a fourth value.
 */
import { MARGIN, Q } from '../../scene/layout';
import { clamp, ease, stream } from './rock';

export interface Sheet { data: Uint8Array; w: number; h: number; /** Half the ground it covers. */ hx: number; hz: number }
const PLAIN = 160;
/** Largest slope a sheet can hold. */
export const STEEP = 1.5;

const slope = (d: number): number => clamp(Math.round((d / STEEP) * 127.5 + 127.5), 0, 255);

/** Value noise that tiles, 0..1. */
export function tile(size: number, cells: number, octaves: number, random: () => number): Float32Array {
  const out = new Float32Array(size * size);
  let amp = 1, total = 0;
  for (let o = 0, n = cells; o < octaves; o++, n *= 2, amp *= 0.5) {
    const g = Float32Array.from({ length: n * n }, random);
    total += amp;
    for (let y = 0, i = 0; y < size; y++) {
      const fy = (y / size) * n, y0 = Math.floor(fy), ty = fy - y0, wy = ty * ty * (3 - 2 * ty), ya = y0 * n, yb = ((y0 + 1) % n) * n;
      for (let x = 0; x < size; x++, i++) {
        const fx = (x / size) * n, x0 = Math.floor(fx), tx = fx - x0, wx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % n;
        const a = g[ya + x0]! + (g[ya + x1]! - g[ya + x0]!) * wx, b = g[yb + x0]! + (g[yb + x1]! - g[yb + x0]!) * wx;
        out[i]! += (a + (b - a) * wy) * amp;
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i]! /= total;
  return out;
}

const T = 512;
let field: Float32Array | null = null;
/** One tiling cloud, read at any scale; smooth between its points. */
function cloud(x: number, y: number): number {
  field ??= tile(T, 8, 6, stream(4242));
  const xf = Math.floor(x), yf = Math.floor(y), tx = x - xf, ty = y - yf, x0 = xf & 511, x1 = (xf + 1) & 511, y0 = (yf & 511) * T, y1 = ((yf + 1) & 511) * T;
  const a = field[y0 + x0]!, c = field[y1 + x0]!, p = a + (field[y0 + x1]! - a) * tx, q = c + (field[y1 + x1]! - c) * tx;
  return p + (q - p) * ty;
}

/** Turns heights (in scene units) into slopes and packs the sheet. */
function pack(height: Float32Array, w: number, h: number, perUnit: number, wrap: boolean, relief: number, rest: (i: number, x: number, y: number) => readonly [number, number]): Uint8Array {
  const data = new Uint8Array(w * h * 4), k = perUnit * 0.5 * relief;
  for (let y = 0, i = 0; y < h; y++) {
    const up = (wrap ? (y + h - 1) % h : Math.max(0, y - 1)) * w, down = (wrap ? (y + 1) % h : Math.min(h - 1, y + 1)) * w;
    for (let x = 0; x < w; x++, i++) {
      const l = wrap ? (x + w - 1) % w : Math.max(0, x - 1), r = wrap ? (x + 1) % w : Math.min(w - 1, x + 1), [tone, fourth] = rest(i, x, y);
      data[i * 4] = slope((height[y * w + l]! - height[y * w + r]!) * k);
      data[i * 4 + 1] = slope((height[up + x]! - height[down + x]!) * k);
      data[i * 4 + 2] = clamp(Math.round(tone * PLAIN), 0, 255);
      data[i * 4 + 3] = clamp(Math.round(fourth * 255), 0, 255);
    }
  }
  return data;
}

/** The tile every rock wears. Fourth value: the same rock without its cracks, for cut stones. */
export function grain(size: number): Uint8Array {
  const R = stream(99), low = tile(size, 5, 7, R), fine = tile(size, 90, 3, R), where = tile(size, 3, 2, R), height = new Float32Array(size * size), crack = new Float32Array(size * size).fill(1), pits = new Float32Array(size * size);
  // Joints: the borders between scattered cells, open only in patches.
  const n = 9, px = Float32Array.from({ length: n * n }, () => R()), py = Float32Array.from({ length: n * n }, () => R());
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const patch = where[i]!;
    let c = 1;
    if (patch > 0.47) {
      const wob = low[i]! * 1.1, u = (x / size) * n + wob, v = (y / size) * n + wob, cu = Math.floor(u), cv = Math.floor(v);
      let a = 9, b = 9;
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
        const j = ((cv + q + n) % n) * n + ((cu + p + n) % n), dx = cu + p + px[j]! - u, dy = cv + q + py[j]! - v, d = dx * dx + dy * dy;
        if (d < a) { b = a; a = d; } else if (d < b) b = d;
      }
      c = clamp((Math.sqrt(b) - Math.sqrt(a)) / (0.05 * ease((patch - 0.47) * 9) + 1e-4));
    }
    crack[i] = c;
    // Pits gather in patches and thin out to nothing between them.
    const pit = ease((0.24 + 0.2 * where[i]! * low[i]! * 2 - fine[i]!) * 9);
    pits[i] = pit;
    height[i] = low[i]! * 0.055 + fine[i]! * 0.005 - pit * 0.006 - (1 - c) * 0.009;
  }
  return pack(height, size, size, size / 4.5, true, 1.4, (i) => {
    const l = low[i]!, f = fine[i]!, pit = pits[i]!, skin = 0.62 + 0.5 * l + 0.3 * f;
    return [(skin - pit * 0.14) * (0.42 + 0.58 * crack[i]!) + 0.04, (0.3 + 0.32 * l + 0.34 * f - pit * 0.15) * 1.02];
  });
}

/** Weather over the floor and the plates beside it. Fourth value: 0 varnish, 0.5 as it is, 1 pale dust. */
export function wear(hx: number, hz: number, boardX: number, boardZ: number, most: number): Sheet {
  const k = most / (2 * Math.max(hx, hz)), w = Math.round(hx * 2 * k), h = Math.round(hz * 2 * k), height = new Float32Array(w * h), crack = new Float32Array(w * h), R = stream(3131);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const u = x / k, v = y / k, quiet = calm(u - hx, v - hz, boardX, boardZ);
    // Slickrock scales off in sheets: the height goes down in steps with ragged edges.
    const a = (cloud(u * 11 + 40, v * 11) * 0.7 + cloud(u * 47, v * 47 + 90) * 0.3) * 9, s = Math.floor(a);
    height[i] = (s + ease((a - s) * 7)) * 0.016 * quiet;
  }
  // Long branching fractures: some cross the board, thinner there.
  const line = (x: number, z: number, a: number, long: number, wide: number, depth: number) => {
    for (let gone = 0; gone < long; gone += 0.1) {
      const taper = wide * Math.min(1, (long - gone) / 1.2) * (0.6 + 0.8 * cloud(gone * 60 + x * 9, a * 40)), r = taper * calm(x, z, boardX, boardZ), x1 = x + Math.cos(a) * 0.1, z1 = z + Math.sin(a) * 0.1;
      segment(crack, w, h, k, x + hx, z + hz, x1 + hx, z1 + hz, r, 1);
      x = x1; z = z1; a += (R() - 0.5) * (R() < 0.16 ? 1.7 : 0.2);
      if (depth && R() < 0.035) line(x, z, a + (R() < 0.5 ? 1 : -1) * (0.5 + R() * 0.6), (long - gone) * 0.6, wide * 0.7, depth - 1);
    }
  };
  for (let i = 0; i < 22; i++) line((R() * 2 - 1) * hx, (R() * 2 - 1) * hz, R() * Math.PI * 2, 2 + R() * 4.5, 0.012 + R() * 0.014, 2);
  for (let i = 0; i < height.length; i++) height[i]! -= crack[i]! * 0.035;
  return {
    w, h, hx, hz, data: pack(height, w, h, k, false, 1.3, (i, x, y) => {
      const u = x / k, v = y / k, quiet = calm(u - hx, v - hz, boardX, boardZ), blot = cloud(u * 14 + 200, v * 14 + 60), sand = cloud(u * 9, v * 9 + 300);
      const stain = ease((blot - 0.56) * 6), dust = ease((sand - 0.55) * 6), much = 0.35 + 0.65 * quiet;
      return [(1 + (cloud(u * 5 + 77, v * 5) - 0.5) * 0.5 * much - 0.3 * stain * much + 0.16 * dust * much) * (1 - 0.6 * crack[i]!), 0.5 + (0.5 * dust - 0.45 * stain) * much];
    }),
  };
}
/** 1 off the board, falling to a third on it, so squares and pieces stay clear. */
const calm = (x: number, z: number, bx: number, bz: number): number => 0.34 + 0.66 * ease((Math.max(Math.abs(x) - bx, Math.abs(z) - bz) + 0.25) / 1.1);

/** Lays a soft-edged stroke into a sheet, keeping the deeper of what is there. */
function segment(out: Float32Array, w: number, h: number, k: number, ax: number, ay: number, bx: number, by: number, r: number, level: number): void {
  const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - r) * k - 1)), x1 = Math.min(w - 1, Math.ceil((Math.max(ax, bx) + r) * k + 1)), y0 = Math.max(0, Math.floor((Math.min(ay, by) - r) * k - 1)), y1 = Math.min(h - 1, Math.ceil((Math.max(ay, by) + r) * k + 1));
  const ex = bx - ax, ey = by - ay, l = ex * ex + ey * ey || 1, soft = Math.max(r, 0.7 / k);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x / k - ax, py = y / k - ay, t = clamp((px * ex + py * ey) / l), d = Math.hypot(px - ex * t, py - ey * t) / soft;
    if (d < 1) { const v = (1 - d * d) * level, i = y * w + x; if (v > out[i]!) out[i] = v; }
  }
}

// -------------------------------------------------------------- the grid

interface Way { long: [number, number]; wide: [number, number]; depth: number; soft: number; chips: number; bow?: boolean; turns?: boolean; step?: boolean; wander?: number }
/** How a stretch of line was cut. No two neighbours alike, and none far off true. */
const WAYS: readonly Way[] = [
  { long: [2, 5], wide: [0.75, 1.05], depth: 0.92, soft: 0.3, chips: 0.3, bow: true },
  { long: [2, 4], wide: [0.8, 1.1], depth: 0.95, soft: 0.25, chips: 0.35, bow: true },
  { long: [1, 3], wide: [1.05, 1.35], depth: 1, soft: 0.1, chips: 0.1 },
  { long: [1, 3], wide: [1.25, 1.6], depth: 0.62, soft: 0.75, chips: 0.18, wander: 0.04 },
  { long: [1, 2.5], wide: [0.7, 0.95], depth: 1, soft: 0.15, chips: 0.5, turns: true },
  { long: [1, 2], wide: [0.8, 1.05], depth: 0.95, soft: 0.2, chips: 0.4, step: true },
  { long: [1, 3], wide: [0.42, 0.55], depth: 0.9, soft: 0.2, chips: 0.12, wander: 0.015 },
];

/** The board's squares, chiselled crookedly into the floor. Fourth value: how open the rock is (0 deep in a cut). */
export function chiselled(rows: number, cols: number, most: number): Sheet {
  const bx = (cols * Q) / 2, bz = (rows * Q) / 2, hx = bx + MARGIN + 0.12, hz = bz + MARGIN + 0.12, k = Math.min(most / (2 * Math.max(hx, hz)), 176), w = Math.round(hx * 2 * k), h = Math.round(hz * 2 * k);
  const height = new Float32Array(w * h), cut = new Float32Array(w * h), halo = new Float32Array(w * h), R = stream(1717);
  /** One short length of groove: a flat-bottomed V with ragged lips and a halo of fresh stone. */
  const groove = (ax: number, ay: number, bx1: number, by1: number, half: number, way: Way) => {
    const reach = half * 2.6, x0 = Math.max(0, Math.floor((Math.min(ax, bx1) - reach) * k)), x1 = Math.min(w - 1, Math.ceil((Math.max(ax, bx1) + reach) * k)), y0 = Math.max(0, Math.floor((Math.min(ay, by1) - reach) * k)), y1 = Math.min(h - 1, Math.ceil((Math.max(ay, by1) + reach) * k));
    const ex = bx1 - ax, ey = by1 - ay, l = ex * ex + ey * ey || 1, inner = 0.75 - 0.6 * way.soft, deep = 0.021 + half * 0.55;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x / k - ax, py = y / k - ay, t = clamp((px * ex + py * ey) / l), d = Math.hypot(px - ex * t, py - ey * t) / half + (cloud(x * 2.3, y * 2.3) - 0.5) * 0.9;
      if (d > 2.6) continue;
      const i = y * w + x, v = d < 1 ? (1 - ease((d - (1 - inner)) / inner)) * way.depth : 0, f = 1 - Math.abs(d - 1.35) / 1.25;
      if (v > cut[i]!) { cut[i] = v; height[i] = Math.min(height[i]!, -v * deep); }
      if (f > halo[i]!) halo[i] = f;
    }
  };
  const bowl = (x: number, y: number, r: number, depth: number) => {
    const x0 = Math.max(0, Math.floor((x - r) * k)), x1 = Math.min(w - 1, Math.ceil((x + r) * k)), y0 = Math.max(0, Math.floor((y - r) * k)), y1 = Math.min(h - 1, Math.ceil((y + r) * k)), sx = 0.7 + R() * 0.6, spin = R() * 3;
    for (let py = y0; py <= y1; py++) for (let qx = x0; qx <= x1; qx++) {
      const ox = qx / k - x, oy = py / k - y, c = Math.cos(spin), s = Math.sin(spin), d = Math.hypot((ox * c + oy * s) / sx, oy * c - ox * s) / r + (cloud(qx * 3.1, py * 3.1) - 0.5) * 0.7;
      if (d < 1) { const i = py * w + qx, v = 1 - d * d; height[i] = Math.min(height[i]!, -depth * v); cut[i] = Math.max(cut[i]!, v * 0.42); }
    }
  };
  /** One line from end to end; `at` maps (along, across) to the sheet. */
  const rule = (length: number, border: boolean, at: (t: number, off: number) => [number, number]) => {
    let from = 0, end = (R() - 0.5) * 0.04, last = -1;
    while (from < length - 1e-6) {
      let pick = Math.floor(R() * WAYS.length);
      if (pick === last || (border && pick === WAYS.length - 1)) pick = (pick + 1 + Math.floor(R() * 3)) % (WAYS.length - 1);
      last = pick;
      const way = WAYS[pick]!, run = Math.min(length - from, (way.long[0] + R() * (way.long[1] - way.long[0])) * Q), next = (R() - 0.5) * 0.06, half = ((border ? 0.108 : 0.072) * (way.wide[0] + R() * (way.wide[1] - way.wide[0]))) / 2;
      const bow = way.bow ? (R() < 0.5 ? -1 : 1) * (0.045 + R() * 0.045) : 0, step = way.step ? (R() < 0.5 ? -1 : 1) * (0.045 + R() * 0.03) : 0, turnAt = 0.3 + R() * 0.4;
      const bends = way.turns ? Array.from({ length: 1 + Math.floor(R() * 3) }, (_, i, a = 0) => [(i + 0.6 + R() * 0.5) / 4 + a, (R() - 0.5) * 0.14] as const) : [];
      const legs = [[0, 0], ...bends, [1, 0]] as (readonly [number, number])[], offAt = (t: number) => {
        let o = from === 0 && t === 0 ? end : end + (next - end) * t;
        o += bow * Math.sin(Math.PI * t) + step * ease((t - turnAt) * 14) * (1 - ease((t - 0.8) * 5));
        for (let i = 1; i < legs.length; i++) if (t <= legs[i]![0] || i === legs.length - 1) { const a = legs[i - 1]!, b = legs[i]!; o += a[1] + (b[1] - a[1]) * clamp((t - a[0]) / Math.max(1e-6, b[0] - a[0])); break; }
        if (way.wander) o += (cloud((from + t * run) * 90, next * 9000) - 0.5) * 2 * way.wander;
        return o + (cloud((from + t * run) * 210, end * 9000) - 0.5) * 0.02;
      };
      const n = Math.max(2, Math.ceil(run / 0.05)), split = R() < 0.14 ? [0.1 + R() * 0.3, 0.6 + R() * 0.3, (R() < 0.5 ? -1 : 1) * (0.05 + R() * 0.03)] as const : null;
      let p = at(from, offAt(0)), side: [number, number] | null = null;
      for (let i = 1; i <= n; i++) {
        const t = i / n, o = offAt(t), q = at(from + t * run, o), wide = half * (0.72 + 0.6 * cloud((from + t * run) * 70, last * 300 + 5));
        groove(p[0], p[1], q[0], q[1], wide, way);
        if (split && t > split[0] && t < split[1]) { const s = Math.sin((Math.PI * (t - split[0])) / (split[1] - split[0])), c = at(from + t * run, o + split[2] * s); if (side) groove(side[0], side[1], c[0], c[1], half * 0.4, WAYS[6]!); side = c; }
        if (R() < way.chips * 0.3) { const big = R() < 0.09, lip = at(from + t * run, o + (R() < 0.5 ? -1 : 1) * wide * (0.8 + R() * 0.5)); bowl(lip[0], lip[1], big ? 0.045 + R() * 0.045 : 0.014 + R() * 0.024, big ? 0.02 : 0.012); }
        p = q;
      }
      from += run; end = next;
    }
  };
  const x0 = hx - bx, y0 = hz - bz;
  for (let c = 0; c <= cols; c++) rule(rows * Q, c === 0 || c === cols, (t, o) => [x0 + c * Q + o, y0 + t]);
  for (let r = 0; r <= rows; r++) rule(cols * Q, r === 0 || r === rows, (t, o) => [x0 + t, y0 + r * Q + o]);
  for (let c = 0; c <= cols; c++) for (let r = 0; r <= rows; r++) bowl(x0 + c * Q + (R() - 0.5) * 0.03, y0 + r * Q + (R() - 0.5) * 0.03, 0.035 + R() * 0.03, 0.045);
  // Hairlines wandering across the squares.
  const hair = new Float32Array(w * h);
  for (let i = 0; i < rows * cols * 0.55; i++) {
    let x = R() * hx * 2, y = R() * hz * 2, a = R() * Math.PI * 2;
    for (let s = 0, n = 4 + R() * 12; s < n; s++) { const x1 = x + Math.cos(a) * 0.035, y1 = y + Math.sin(a) * 0.035; segment(hair, w, h, k, x, y, x1, y1, 0.006, 0.8); x = x1; y = y1; a += (R() - 0.5) * 0.9; }
  }
  // The two goal rows are dressed: close, slanting strokes of a mason's point, worn and a little darker.
  const goal = new Float32Array(w * h), rowPx = Q * k;
  for (const [top, way] of [[y0 * k, 1], [(y0 + (rows - 1) * Q) * k, -1]] as const) for (let y = Math.max(0, Math.floor(top)); y < Math.min(h, top + rowPx); y++) for (let x = Math.floor(x0 * k); x < (x0 + cols * Q) * k; x++) {
    const i = y * w + x, u = x / k, v = y / k, edge = Math.min(v - top / k, top / k + Q - v, u - x0, x0 + cols * Q - u), inside = ease((edge - 0.05 - (cloud(u * 60, v * 60) - 0.5) * 0.12) * 22);
    if (!inside) continue;
    const stroke = 0.5 + 0.5 * Math.sin((u * 0.72 + v * way) * 62 + (cloud(u * 34, v * 34) - 0.5) * 34);
    goal[i] = inside;
    height[i]! -= inside * (0.006 * stroke * (0.35 + cloud(u * 80, v * 80 + 50)));
  }
  for (let i = 0; i < height.length; i++) height[i]! -= hair[i]! * 0.006;
  return {
    w, h, hx, hz, data: pack(height, w, h, k, false, 1, (i) => {
      const c = cut[i]!, fresh = Math.max(0, halo[i]!) * (1 - Math.min(1, c * 2)) * 0.34;
      return [(1 + fresh - 0.2 * goal[i]!) * (1 - 0.86 * ease((c - 0.3) * 1.9)) * (1 - 0.4 * hair[i]!), 1 - 0.85 * c - 0.3 * hair[i]!];
    }),
  };
}
