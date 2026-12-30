/** Builds the whole store as one mesh: every face has its light worked out beforehand and its picture on one sheet. */
import { BufferAttribute, BufferGeometry, Color } from 'three';
import { FLOOR } from './plan';
import type { Cell } from './atlas';

export type V3 = readonly [number, number, number];
type Quad4 = readonly [number, number, number, number];
const EVEN: Quad4 = [1, 1, 1, 1];
const tone = new Color();

export interface BoxLook {
  yaw?: number;
  color?: string | number;
  /** Pictures for single faces; those keep their own colours. */
  front?: Cell; back?: Cell; sides?: Cell; top?: Cell;
  /** Faces that are never seen. */
  without?: string;
  /** Extra darkness, for things in the shade. */
  shade?: number;
  /** Darkens the upper edge of the upright faces, for goods under a shelf. */
  under?: number;
}

export class Mesher {
  #pos: number[] = []; #uv: number[] = []; #col: number[] = []; #index: number[] = [];
  constructor(readonly white: Cell) {}
  get triangles(): number { return this.#index.length / 3; }

  /** Low things on a sales floor stand in each other's shade; light comes from everywhere above. */
  static light(y: number, up: number, nx = 0, nz = 0): number {
    const low = Math.sqrt(Math.min(1, Math.max(0, (y - FLOOR) / 26)));
    return up > 0.5 ? 1 : up < -0.5 ? 0.58 : (0.88 + 0.035 * nz + 0.025 * nx) * (0.72 + 0.28 * low);
  }

  /** Corners run bottom left, bottom right, top right, top left, as seen from the front. */
  quad(a: V3, b: V3, c: V3, d: V3, color: string | number = 0xffffff, cell: Cell = this.white, shade: Quad4 = EVEN): void {
    const n = this.#pos.length / 3, [u0, v0, u1, v1] = cell;
    this.#pos.push(...a, ...b, ...c, ...d);
    if (cell === this.white) { const u = (u0 + u1) / 2, v = (v0 + v1) / 2; this.#uv.push(u, v, u, v, u, v, u, v); } else this.#uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    tone.set(color);
    for (const s of shade) { const k = s ** 2.2; this.#col.push(tone.r * k, tone.g * k, tone.b * k); }
    this.#index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }

  /** An upright picture, `turn` 0 facing +z. */
  sheet(x: number, y: number, z: number, w: number, h: number, turn: number, cell: Cell, shade = 1, color: string | number = 0xffffff): void {
    const cx = (Math.cos(turn) * w) / 2, cz = (-Math.sin(turn) * w) / 2;
    this.quad([x - cx, y - h / 2, z - cz], [x + cx, y - h / 2, z + cz], [x + cx, y + h / 2, z + cz], [x - cx, y + h / 2, z - cz], color, cell, [shade, shade, shade, shade]);
  }

  /** A box standing at (x, y, z), its front to +z before turning. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, o: BoxLook = {}): void {
    const c = Math.cos(o.yaw ?? 0), s = Math.sin(o.yaw ?? 0), k = o.shade ?? 1, skip = o.without ?? '', color = o.color ?? 0xffffff;
    const at = (lx: number, ly: number, lz: number): V3 => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c];
    const X = w / 2, Z = d / 2;
    const wall = (p: V3, q: V3, nx: number, nz: number, cell?: Cell) => {
      const wx = nx * c + nz * s, wz = nz * c - nx * s, lo = Mesher.light(y, 0, wx, wz) * k, hi = Mesher.light(y + h, 0, wx, wz) * k * (o.under ?? 1);
      this.quad(p, q, [q[0], y + h, q[2]], [p[0], y + h, p[2]], cell ? 0xffffff : color, cell, [lo, lo, hi, hi]);
    };
    if (!skip.includes('f')) wall(at(-X, 0, Z), at(X, 0, Z), 0, 1, o.front);
    if (!skip.includes('b')) wall(at(X, 0, -Z), at(-X, 0, -Z), 0, -1, o.back);
    if (!skip.includes('r')) wall(at(X, 0, Z), at(X, 0, -Z), 1, 0, o.sides);
    if (!skip.includes('l')) wall(at(-X, 0, -Z), at(-X, 0, Z), -1, 0, o.sides);
    const flat = k * (o.under ?? 1);
    if (!skip.includes('t')) this.quad(at(-X, h, Z), at(X, h, Z), at(X, h, -Z), at(-X, h, -Z), o.top ? 0xffffff : color, o.top, [flat, flat, flat, flat]);
    if (skip.includes('+')) { const u = 0.58 * k; this.quad(at(-X, 0, -Z), at(X, 0, -Z), at(X, 0, Z), at(-X, 0, Z), color, undefined, [u, u, u, u]); }
  }

  /** Any solid in one colour, lit by which way it faces. */
  solid(g: BufferGeometry, color: string | number, shade = 1): void {
    const p = g.attributes['position']!, n = g.attributes['normal']!, base = this.#pos.length / 3, u = (this.white[0] + this.white[2]) / 2, v = (this.white[1] + this.white[3]) / 2;
    tone.set(color);
    for (let i = 0; i < p.count; i++) {
      const up = n.getY(i), side = Mesher.light(p.getY(i), 0, n.getX(i), n.getZ(i)), k = (shade * (up > 0 ? side + (1 - side) * up : side + (side - 0.5) * up)) ** 2.2;
      this.#pos.push(p.getX(i), p.getY(i), p.getZ(i)); this.#uv.push(u, v); this.#col.push(tone.r * k, tone.g * k, tone.b * k);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.#index.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) this.#index.push(base + i);
    g.dispose();
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.#pos), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.#uv), 2));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.#col), 3));
    g.setIndex(new BufferAttribute(new Uint32Array(this.#index), 1));
    this.#pos = []; this.#uv = []; this.#col = []; this.#index = [];
    return g;
  }
}
