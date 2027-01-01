/**
 * Builds small, detailed geometry a face at a time, everything in one mesh. Each vertex carries a
 * grey (`tint`) and a `cell`: a place on its surface, what it is made of, and a number of its own.
 */
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { parseVox } from '../../core/poses';
import type { Piece } from '../../core/types';

/** What a surface is made of; the shader in material.ts paints each of these. */
export const M = {
  plain: 0, brick: 1, ashlar: 2, window: 3, shop: 4, roof: 5, clock: 6, neon: 7, print: 8, glow: 9, cabin: 10, metal: 11, tail: 12,
} as const;

export type V3 = readonly [number, number, number];

/** Numbers per corner: position, normal, tint, cell. */
const STRIDE = 11;
/** Working space, handed on when a geometry is finished, so that building one leaves little behind. */
interface Room { data: Float32Array; index: Uint32Array }
const spare: Room[] = [], NONE: Room = { data: new Float32Array(0), index: new Uint32Array(0) };

export class Mason {
  #room = NONE;
  #n = 0;
  #i = 0;
  /** Seen only from far off, or in the wet street: openings are painted on. */
  plain = false;
  /** Added to everything that follows. */
  at: [number, number, number] = [0, 0, 0];

  #grow(corners: number, entries: number): void {
    if (this.#room === NONE) this.#room = spare.pop() ?? { data: new Float32Array(STRIDE * 4096), index: new Uint32Array(8192) };
    const r = this.#room;
    if ((this.#n + corners) * STRIDE > r.data.length) { const d = new Float32Array(Math.max(r.data.length * 2, (this.#n + corners) * STRIDE)); d.set(r.data); r.data = d; }
    if (this.#i + entries > r.index.length) { const d = new Uint32Array(Math.max(r.index.length * 2, this.#i + entries)); d.set(r.index); r.index = d; }
  }
  #corner(x: number, y: number, z: number, nx: number, ny: number, nz: number, tint: number, u: number, v: number, kind: number, seed: number): void {
    const d = this.#room.data, at = this.at;
    let o = this.#n++ * STRIDE;
    d[o++] = x + at[0]; d[o++] = y + at[1]; d[o++] = z + at[2]; d[o++] = nx; d[o++] = ny; d[o++] = nz; d[o++] = tint; d[o++] = u; d[o++] = v; d[o++] = kind; d[o] = seed;
  }

  /** One corner of a triangle; three make one. */
  vertex(p: V3, n: V3, tint: number, u: number, v: number, kind: number, seed: number): void {
    this.#grow(1, 1);
    this.#room.index[this.#i++] = this.#n;
    this.#corner(p[0], p[1], p[2], n[0], n[1], n[2], tint, u, v, kind, seed);
  }

  /** A parallelogram from corner `o` along `a` then `b`; it faces a x b. Tints may differ along b. */
  quad(o: V3, a: V3, b: V3, tint: number | [number, number], kind: number = M.plain, uv: readonly [number, number, number, number] = [0, 0, 1, 1], seed = 0): void {
    this.#grow(4, 6);
    let x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0];
    const l = Math.sqrt(x * x + y * y + z * z) || 1, t0 = typeof tint === 'number' ? tint : tint[0], t1 = typeof tint === 'number' ? tint : tint[1], n = this.#n, t = this.#room.index;
    x /= l; y /= l; z /= l;
    this.#corner(o[0], o[1], o[2], x, y, z, t0, uv[0], uv[1], kind, seed);
    this.#corner(o[0] + a[0], o[1] + a[1], o[2] + a[2], x, y, z, t0, uv[2], uv[1], kind, seed);
    this.#corner(o[0] + a[0] + b[0], o[1] + a[1] + b[1], o[2] + a[2] + b[2], x, y, z, t1, uv[2], uv[3], kind, seed);
    this.#corner(o[0] + b[0], o[1] + b[1], o[2] + b[2], x, y, z, t1, uv[0], uv[3], kind, seed);
    t[this.#i++] = n; t[this.#i++] = n + 1; t[this.#i++] = n + 2; t[this.#i++] = n; t[this.#i++] = n + 2; t[this.#i++] = n + 3;
  }

  /** An upright box standing on y0, without its underside unless asked. */
  box(x: number, y0: number, z: number, w: number, h: number, d: number, tint: number, kind: number = M.plain, under = false, top = tint, topKind = kind): void {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2;
    this.quad([a, y0, e], [w, 0, 0], [0, h, 0], tint, kind, [0, 0, w, h]);
    this.quad([b, y0, c], [-w, 0, 0], [0, h, 0], tint, kind, [0, 0, w, h]);
    this.quad([b, y0, e], [0, 0, -d], [0, h, 0], tint, kind, [0, 0, d, h]);
    this.quad([a, y0, c], [0, 0, d], [0, h, 0], tint, kind, [0, 0, d, h]);
    this.quad([a, y0 + h, e], [w, 0, 0], [0, 0, -d], top, topKind, [a, c, b, e]);
    if (under) this.quad([a, y0, c], [w, 0, 0], [0, 0, d], tint * 0.5, kind);
  }

  /** A thin square bar between two points. */
  bar(p: V3, q: V3, t: number, tint: number, kind: number = M.plain): void {
    const d = new Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]), s = Math.abs(d.y) > 0.9 * d.length() ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
    const u = s.clone().cross(d).normalize().multiplyScalar(t), w = d.clone().cross(u).normalize().multiplyScalar(t), l = d.toArray();
    for (const [a, b] of [[u, w], [w, u.clone().negate()], [u.clone().negate(), w.clone().negate()], [w.clone().negate(), u]] as const) {
      this.quad([p[0] + (a.x - b.x) / 2, p[1] + (a.y - b.y) / 2, p[2] + (a.z - b.z) / 2], b.toArray(), l, tint, kind);
    }
  }

  /** A surface of revolution about y: [radius, height, tint?] from the bottom up, creased where it turns sharply. */
  turned(x: number, z: number, profile: readonly (readonly [number, number, number?])[], seg: number, tint: number, kind: number = M.plain, uTo = 1): void {
    const facing = profile.slice(1).map(([r, y], k): [number, number] => {
      const [r0, y0] = profile[k]!, l = Math.hypot(r - r0, y - y0) || 1;
      return [(y - y0) / l, (r0 - r) / l];
    });
    const blend = (n: [number, number], o: [number, number] | undefined): [number, number] => (o && n[0] * o[0] + n[1] * o[1] > 0.6 ? [n[0] + o[0], n[1] + o[1]] : n);
    facing.forEach((own, k) => {
      const ends = [[...profile[k]!, blend(own, facing[k - 1])], [...profile[k + 1]!, blend(own, facing[k + 1])]] as const;
      for (let i = 0; i < seg; i++) {
        const put = (j: number, e: 0 | 1) => {
          const a = ((i + j) / seg) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), [r, y] = ends[e], n = ends[e].at(-1) as [number, number], l = Math.hypot(...n);
          this.vertex([x + c * r, y, z + s * r], [(c * n[0]) / l, n[1] / l, (s * n[0]) / l], profile[k + e]![2] ?? tint, ((i + j) / seg) * uTo, e, kind, 0);
        };
        put(0, 0); put(1, 1); put(1, 0); put(0, 0); put(0, 1); put(1, 1);
      }
    });
  }

  /**
   * A hull drawn over ribs along x: [x, half width, bottom, top, bulge]. A rib is a rounded square;
   * bulge 2 is an ellipse, more is squarer. `cell` holds x and y, so the shader can set windows into it.
   */
  hull(ribs: readonly (readonly [number, number, number, number, number])[], z: number, tint: number, kind: number = M.plain, seed = 0, seg = 14): void {
    const point = (i: number, j: number): V3 => {
      const [x, w, lo, hi, e] = ribs[Math.max(0, Math.min(ribs.length - 1, i))]!, a = (j / seg) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), k = 2 / e;
      return [x, (lo + hi) / 2 + ((hi - lo) / 2) * Math.sign(s) * Math.abs(s) ** k, z + w * Math.sign(c) * Math.abs(c) ** k];
    };
    const normal = (i: number, j: number): V3 => {
      const a = new Vector3(...point(i + 1, j)).sub(new Vector3(...point(i - 1, j))), b = new Vector3(...point(i, j + 0.5)).sub(new Vector3(...point(i, j - 0.5)));
      const n = b.cross(a).negate();
      return n.lengthSq() < 1e-14 ? [i === 0 ? -1 : 1, 0, 0] : n.normalize().toArray();
    };
    for (let i = 0; i + 1 < ribs.length; i++) for (let j = 0; j < seg; j++) {
      const put = (di: number, dj: number) => { const p = point(i + di, j + dj); this.vertex(p, normal(i + di, j + dj), tint, p[0], p[1], kind, seed); };
      put(0, 0); put(1, 0); put(1, 1); put(0, 0); put(1, 1); put(0, 1);
    }
    // Closed fore and aft.
    for (const i of [0, ribs.length - 1]) for (let j = 0; j < seg; j++) {
      const [x, , lo, hi] = ribs[i]!, way = i ? 1 : -1;
      for (const p of [[x, (lo + hi) / 2, z] as V3, point(i, i ? j + 1 : j), point(i, i ? j : j + 1)]) this.vertex(p, [way, 0, 0], tint, p[0], p[1], kind, seed);
    }
  }

  /** Hands over what was laid. The mason starts afresh. */
  build(scale = 1): BufferGeometry {
    const g = new BufferGeometry(), count = this.#n, { data, index } = this.#room, pos = new Float32Array(count * 3), nor = new Int8Array(count * 3), tint = new Float32Array(count), cell = new Float32Array(count * 4);
    for (let i = 0, o = 0; i < count; i++, o += STRIDE) {
      for (let k = 0; k < 3; k++) { pos[i * 3 + k] = data[o + k]! * scale; nor[i * 3 + k] = Math.round(data[o + 3 + k]! * 127); }
      tint[i] = data[o + 6]!;
      for (let k = 0; k < 4; k++) cell[i * 4 + k] = data[o + 7 + k]!;
    }
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('normal', new BufferAttribute(nor, 3, true));
    g.setAttribute('tint', new BufferAttribute(tint, 1));
    g.setAttribute('cell', new BufferAttribute(cell, 4));
    g.setIndex(new BufferAttribute(count > 65535 ? index.slice(0, this.#i) : Uint16Array.from(index.subarray(0, this.#i)), 1));
    g.computeBoundingSphere();
    this.#n = this.#i = 0;
    if (this.#room !== NONE && spare.length < 2 && data.length < 1e6) spare.push(this.#room);
    this.#room = NONE;
    return g;
  }
}

/** The unit cubes of any piece, in scene axes [x, level, z], and a test for what is filled. */
export function cubesOf(p: Pick<Piece, 'w' | 'h' | 'z' | 'vox'>): { list: [number, number, number][]; has(x: number, y: number, z: number): boolean } {
  const list: [number, number, number][] = [];
  if (p.vox) for (const [x, y, l] of parseVox(p.vox)) list.push([x, l, y]);
  else for (let x = 0; x < p.w; x++) for (let z = 0; z < p.h; z++) for (let l = 0; l < p.z; l++) list.push([x, l, z]);
  const keys = new Set(list.map((c) => c.join()));
  return { list, has: (x, y, z) => keys.has(`${x},${y},${z}`) };
}
