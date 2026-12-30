/**
 * Rounded solids for any stack of cubes, centred on their bounding box.
 *
 * Outward edges are true quarter-rounds, inward corners stay crisp, faces stay flat
 * and there is no seam between cubes. Every exposed face is a small grid whose rim
 * bends over; where the outline turns inward the rim fans round the corner.
 */
import { BufferAttribute, BufferGeometry, LatheGeometry, Vector2 } from 'three';
import { parseVox } from '../core/poses';
import type { Piece } from '../core/types';
import { CUBE, DISC } from './layout';

type Shape = Pick<Piece, 'w' | 'h' | 'z' | 'vox'>;
export interface SolidOptions {
  /** Radius of the rounded edges. */
  edge?: number;
  /** Facets across half an edge. */
  detail?: number;
  /** Enlarges the solid outward by this much, for shells. */
  grow?: number;
}

export interface Cells { size: [number, number, number]; list: [number, number, number][]; has(x: number, y: number, z: number): boolean; bounds: [number, number, number] }

/** Board coordinates (column, row, level) become scene axes (x, z, y). */
export function cellsOf(s: Shape): Cells {
  const bounds: [number, number, number] = [s.w * CUBE, s.z * CUBE, s.h * CUBE];
  if (!s.vox) return { size: bounds, list: [[0, 0, 0]], has: (x, y, z) => !x && !y && !z, bounds };
  const list = parseVox(s.vox).map(([x, y, l]): [number, number, number] => [x, l, y]);
  const keys = new Set(list.map((c) => c.join()));
  return { size: [CUBE, CUBE, CUBE], list, has: (x, y, z) => keys.has(`${x},${y},${z}`), bounds };
}

const step = (c: readonly number[], a: number, da: number, b = 0, db = 0, e = 0, de = 0): [number, number, number] => {
  const o: [number, number, number] = [c[0]!, c[1]!, c[2]!];
  o[a]! += da; o[b]! += db; o[e]! += de;
  return o;
};

export function solidGeometry(shape: Shape, { edge = 0.05, detail = 3, grow = 0 }: SolidOptions = {}): BufferGeometry {
  const { size, list, has, bounds } = cellsOf(shape);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], index: number[] = [];
  // Rim lines at equal angles of the round-over, from the very edge inward.
  const rim = Array.from({ length: detail + 1 }, (_, k) => edge * (1 - Math.tan((Math.PI / 4) * (1 - k / detail))));

  for (const cell of list) for (let n = 0; n < 3; n++) for (const s of [1, -1]) {
    if (has(...step(cell, n, s))) continue;
    const u = (n + 1) % 3, v = (n + 2) % 3, du = size[u]!, dv = size[v]!;
    const top = (cell[n]! + (s > 0 ? 1 : 0)) * size[n]! - bounds[n]! / 2;
    const ou = cell[u]! * du - bounds[u]! / 2, ov = cell[v]! * dv - bounds[v]! / 2;
    const side = (a: number, d: number) => (!has(...step(cell, a, d)) ? 'round' : has(...step(cell, a, d, n, s)) ? 'wall' : 'flat');
    const uLo = side(u, -1), uHi = side(u, 1), vLo = side(v, -1), vHi = side(v, 1);
    const as = [...rim, ...rim.map((r) => du - r).reverse()], bs = [...rim, ...rim.map((r) => dv - r).reverse()];

    const vertex = (a: number, b: number, h: number, na: number, nb: number, nh: number): number => {
      const p = [0, 0, 0], q = [0, 0, 0];
      p[u] = ou + a + na * grow; p[v] = ov + b + nb * grow; p[n] = top + s * (h + nh * grow);
      q[u] = na; q[v] = nb; q[n] = s * nh;
      pos.push(p[0]!, p[1]!, p[2]!);
      nor.push(q[0]!, q[1]!, q[2]!);
      uv.push((ou + a) / CUBE, (ov + b) / CUBE);
      return pos.length / 3 - 1;
    };
    const tri = (a: number, b: number, c: number) => { if (s > 0) index.push(a, b, c); else index.push(a, c, b); };

    const grid = as.map((a) => bs.map((b) => {
      const ca = uLo === 'round' && a < edge ? edge : uHi === 'round' && a > du - edge ? du - edge : a;
      const cb = vLo === 'round' && b < edge ? edge : vHi === 'round' && b > dv - edge ? dv - edge : b;
      const len = Math.hypot(a - ca, b - cb, edge) || 1, na = (a - ca) / len, nb = (b - cb) / len, nh = edge ? edge / len : 1;
      return vertex(ca + na * edge, cb + nb * edge, (nh - 1) * edge, na, nb, nh);
    }));

    const m = as.length - 1, fans: ((i: number, j: number) => boolean)[] = [];
    for (const [su, uSide] of [[-1, uLo], [1, uHi]] as const) for (const [sv, vSide] of [[-1, vLo], [1, vHi]] as const) {
      if (uSide !== 'flat' || vSide !== 'flat' || has(...step(cell, u, su, v, sv)) || !edge) continue;
      fans.push((i, j) => (su < 0 ? i < detail : i >= m - detail) && (sv < 0 ? j < detail : j >= m - detail));
      // Rings round the inward corner, from flat down to where the two walls meet.
      const at = (d: number, e: number, h: number, nu: number, nv: number, nh: number) =>
        vertex(su < 0 ? d : du - d, sv < 0 ? e : dv - e, h, su * nu, sv * nv, nh);
      const outer: [number, number][] = [...rim.map((r): [number, number] => [r, edge]), ...rim.slice(0, -1).reverse().map((r): [number, number] => [edge, r])];
      const half = Array.from({ length: detail + 1 }, (_, k) => ((Math.PI / 4) * k) / detail);
      const tilts = [...half, ...half.slice(0, -1).reverse().map((t) => Math.PI / 2 - t)];
      const flat = outer.map(([d, e]) => at(d, e, 0, 0, 0, 1));
      const rings = tilts.map((t) => outer.map(([d, e]) => {
        const len = Math.hypot(d, e), x = d / len, y = e / len, r = edge * (1 - Math.sin(t));
        return at(x * r, y * r, -edge * (1 - Math.cos(t)), x * Math.sin(t), y * Math.sin(t), Math.cos(t));
      }));
      const turned = su * sv < 0;
      const quad = (a: number, b: number, c: number, d: number) => { if (turned) { tri(a, b, c); tri(a, c, d); } else { tri(a, c, b); tri(a, d, c); } };
      for (let k = 0; k + 1 < outer.length; k++) {
        quad(flat[k]!, flat[k + 1]!, rings[0]![k + 1]!, rings[0]![k]!);
        for (let t = 0; t + 1 < rings.length; t++) quad(rings[t]![k]!, rings[t]![k + 1]!, rings[t + 1]![k + 1]!, rings[t + 1]![k]!);
      }
    }
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
      if (fans.some((f) => f(i, j))) continue;
      const a = grid[i]![j]!, b = grid[i + 1]![j]!, c = grid[i + 1]![j + 1]!, d = grid[i]![j + 1]!;
      tri(a, b, c); tri(a, c, d);
    }
  }
  if (shape.vox && edge) caps(list, has, bounds, edge, detail, grow, pos, nor, uv, index);
  return geometry(pos, nor, uv, index);
}

/** Where a rounded edge runs into an inward corner, the sliver between round and square is closed with a flat cap. */
function caps(
  list: readonly (readonly number[])[], has: Cells['has'], bounds: readonly number[], edge: number, detail: number, grow: number,
  pos: number[], nor: number[], uv: number[], index: number[],
): void {
  const half = Array.from({ length: detail + 1 }, (_, k) => ((Math.PI / 4) * k) / detail);
  const angles = [...half, ...half.slice(0, -1).reverse().map((t) => Math.PI / 2 - t)];
  for (const cell of list) for (let e = 0; e < 3; e++) for (const se of [1, -1]) for (const sa of [1, -1]) for (const sb of [1, -1]) {
    // The cube's edge towards (sa, sb), at the end that faces -se.
    const a = (e + 1) % 3, b = (e + 2) % 3;
    if (has(...step(cell, a, sa)) || has(...step(cell, b, sb)) || has(...step(cell, a, sa, b, sb))) continue;
    // Beyond that end the outline must turn inward: at least three of the four cubes round the line.
    const [x, y, z] = step(cell, e, -se);
    if (!has(x, y, z) || +has(...step([x, y, z], a, sa)) + +has(...step([x, y, z], b, sb)) + +has(...step([x, y, z], a, sa, b, sb)) < 2) continue;
    const v = [0, 0, 0], n = [0, 0, 0];
    v[e] = cell[e]! + +(se < 0); v[a] = cell[a]! + +(sa > 0); v[b] = cell[b]! + +(sb > 0);
    n[e] = se;
    const at = (da: number, db: number): number => {
      const p = v.map((x, i) => x * CUBE - bounds[i]! / 2);
      p[a]! -= sa * da * edge; p[b]! -= sb * db * edge;
      pos.push(p[0]! + n[0]! * grow, p[1]! + n[1]! * grow, p[2]! + n[2]! * grow);
      nor.push(n[0]!, n[1]!, n[2]!);
      uv.push(p[a]! / CUBE, p[b]! / CUBE);
      return pos.length / 3 - 1;
    };
    // The square corner's two sides carry the neighbours' rim lines, so no T-junctions are left.
    const flip = se * sa * sb < 0, tri = (i: number, j: number, k: number) => { if (flip) index.push(i, k, j); else index.push(i, j, k); };
    const arc = angles.map((t) => at(1 - Math.sin(t), 1 - Math.cos(t)));
    const alongA = half.map((t) => at(1 - Math.tan(t), 0)), alongB = half.map((t) => at(0, 1 - Math.tan(t)));
    for (let k = 0; k < detail; k++) {
      tri(alongA[k]!, arc[k]!, arc[k + 1]!); tri(alongA[k]!, arc[k + 1]!, alongA[k + 1]!);
      const m = arc.length - 1 - k;
      tri(alongB[k]!, arc[m - 1]!, arc[m]!); tri(alongB[k]!, alongB[k + 1]!, arc[m - 1]!);
    }
  }
}

function geometry(pos: number[], nor: number[], uv: number[], index: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(new BufferAttribute(pos.length / 3 > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1));
  g.computeBoundingSphere();
  return g;
}

/** How round the Cabeza's rim is, as a part of the roundness of the blocks' edges: it is so low that the same looks like a pebble. The owner chose this one of ten. */
export const RIM = 0.4;

/** The Cabeza: a low disc with a rounded rim. */
export function discGeometry({ edge = 0.05, detail = 3, grow = 0, segments = 56, rim = RIM }: SolidOptions & { segments?: number; rim?: number } = {}): BufferGeometry {
  const r = DISC.radius + grow, y = DISC.height / 2 + grow, e = edge * rim + grow, profile = [new Vector2(0, -y)];
  for (const [cy, from] of [[-(y - e), -Math.PI / 2], [y - e, 0]] as const) {
    for (let k = 0; k <= 2 * detail; k++) {
      const a = from + (Math.PI / 2) * (k / (2 * detail));
      profile.push(new Vector2(r - e + Math.cos(a) * e, cy + Math.sin(a) * e));
    }
  }
  profile.push(new Vector2(0, y));
  return new LatheGeometry(profile, segments);
}

/** The shape's hard edges as pairs of points, coplanar faces merged. */
export function solidEdges(shape: Shape, grow = 0): Float32Array {
  const { size, list, has, bounds } = cellsOf(shape), out = new Map<string, number[]>();
  for (const cell of list) for (let n = 0; n < 3; n++) for (const s of [1, -1]) {
    if (has(...step(cell, n, s))) continue;
    for (const [a, b] of [[(n + 1) % 3, (n + 2) % 3], [(n + 2) % 3, (n + 1) % 3]] as const) for (const d of [1, -1]) {
      const beside = has(...step(cell, a, d)), above = has(...step(cell, a, d, n, s));
      if (beside && !above) continue;
      const p = [0, 0, 0];
      p[n] = (cell[n]! + (s > 0 ? 1 : 0)) * size[n]!;
      p[a] = (cell[a]! + (d > 0 ? 1 : 0)) * size[a]!;
      p[b] = cell[b]! * size[b]!;
      const q = [...p];
      q[b]! += size[b]!;
      const out3 = (t: number[]) => t.map((x, i) => (x - bounds[i]! / 2) * (1 + (2 * grow) / bounds[i]!));
      out.set(`${p.map((x) => x.toFixed(3))}|${b}`, [...out3(p), ...out3(q)]);
    }
  }
  return new Float32Array([...out.values()].flat());
}
