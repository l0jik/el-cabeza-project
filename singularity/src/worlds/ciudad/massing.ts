/**
 * Pieces as buildings. A piece in one of its ways of standing is taken apart into walls,
 * roofs and undersides (`masses`), and a `Mason` builds on those: panes, piers, slabs,
 * parapets, all into one vertex-coloured geometry, so a building is one draw whatever
 * is on it. Works for all shapes, upright, centred on the piece's bounding box.
 *
 *   const m = masses(piece), b = new Mason(hash(piece.id) % 997);
 *   for (const wall of m.walls) b.panes(wall, { bays: 4, floors: 4, pane: [.2, .2, .8, .75], depth: .02, wall: '#eee', glass: '#234' });
 *   for (const roof of m.roofs) b.slab(roof, 0, '#ccc');
 *   for (const under of m.unders) b.slab(under, 0, '#999');
 *   const look = builtLook(piece, b.geometry(), masonry({ night }), { select: 0xffffff });
 *
 * The geometry's attributes: `color`; `uv` (a pane 0..1, a wall in scene units);
 * `win` (window across, storey, face 0-3, windows across that face); `surf` (1 on glass, self-lit by night 0..1, seed).
 */
import {
  BackSide, BufferAttribute, BufferGeometry, Color, Group, Matrix3, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Vector3,
  type ColorRepresentation, type IUniform, type Material,
} from 'three';
import { parseVox } from '../../core/poses';
import type { Piece } from '../../core/types';
import { CUBE, DISC } from '../../scene/layout';
import { bodyGeometry, release } from '../../scene/looks';
import type { PieceLook } from '../../scene/world';

export type Shape = Pick<Piece, 'w' | 'h' | 'z' | 'vox'>;
type V2 = readonly [number, number];
export type V3 = readonly [number, number, number];

/** An outside wall: a flat upright rectangle, as large as it can be. Seen from outside, `at` is its bottom left corner. */
export interface Wall {
  /** 0 faces +z (Light's end), 1 +x, 2 -z, 3 -x. */
  face: 0 | 1 | 2 | 3;
  at: V3;
  /** Unit vector to the right as seen from outside; up is +y, `out` points away from the building. */
  right: V3;
  out: V3;
  /** Size in scene units. */
  width: number;
  height: number;
  /** Lowest level and first cube across, in cubes, and how many cubes the whole piece is across on this side. */
  level: number;
  first: number;
  across: number;
  /** The foot stands on the ground; the head meets a roof. */
  grounded: boolean;
  topped: boolean;
  /** Whether it ends at an outward corner, at the left and the right. */
  corners: [boolean, boolean];
}

/** A flat piece of roof or underside, y its height above the box's middle. */
export interface Flat { x: number; z: number; w: number; d: number; y: number; level: number; up: boolean }

export interface Massing { size: V3; walls: Wall[]; roofs: Flat[]; unders: Flat[]; /** Level the building stands to, in cubes. */ levels: number }

const FACES: { right: V3; out: V3 }[] = [
  { right: [1, 0, 0], out: [0, 0, 1] }, { right: [0, 0, -1], out: [1, 0, 0] },
  { right: [-1, 0, 0], out: [0, 0, -1] }, { right: [0, 0, 1], out: [-1, 0, 0] },
];

/** Covers a set of cells with few rectangles: as wide as they go, then as high. */
function rectangles(w: number, h: number, on: (x: number, y: number) => boolean, same: (x: number, y: number) => string = () => ''): [x: number, y: number, w: number, h: number][] {
  const used = new Set<number>(), out: [number, number, number, number][] = [];
  const free = (x: number, y: number, k: string) => x < w && y < h && !used.has(y * w + x) && on(x, y) && same(x, y) === k;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = same(x, y);
    if (!free(x, y, k)) continue;
    let rw = 1, rh = 1;
    while (free(x + rw, y, k)) rw++;
    grow: for (; y + rh < h; rh++) for (let i = 0; i < rw; i++) if (!free(x + i, y + rh, k)) break grow;
    for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) used.add((y + j) * w + x + i);
    out.push([x, y, rw, rh]);
  }
  return out;
}

export function masses(s: Shape): Massing {
  const cells = s.vox ? parseVox(s.vox) : null, keys = cells && new Set(cells.map((c) => c.join()));
  const has = (x: number, y: number, l: number) => x >= 0 && y >= 0 && l >= 0 && x < s.w && y < s.h && l < s.z && (!keys || keys.has(`${x},${y},${l}`));
  const X = (s.w * CUBE) / 2, Y = (s.z * CUBE) / 2, Z = (s.h * CUBE) / 2, walls: Wall[] = [], roofs: Flat[] = [], unders: Flat[] = [];
  for (const face of [0, 1, 2, 3] as const) {
    const { right, out } = FACES[face]!, alongX = right[0] !== 0, across = alongX ? s.w : s.h, deep = alongX ? s.h : s.w, sign = out[0] + out[2];
    for (let k = 0; k < deep; k++) {
      // Position across, counted from the left as seen from outside.
      const cube = (i: number, l: number, dk = 0) => { const a = right[0] + right[2] > 0 ? i : across - 1 - i; return alongX ? has(a, k + dk, l) : has(k + dk, a, l); };
      const open = (i: number, l: number) => cube(i, l) && !cube(i, l, sign);
      for (const [i, l, w, h] of rectangles(across, s.z, open, (i, l) => `${l > 0 || cube(i, l)}`)) {
        const plane = (sign > 0 ? k + 1 : k) * CUBE, left = i * CUBE;
        const at: V3 = alongX ? [right[0] * (left - X), l * CUBE - Y, plane - Z] : [plane - X, l * CUBE - Y, right[2] * (left - Z)];
        const corner = (e: number) => !cube(e, l) && !cube(e, l, sign);
        walls.push({
          face, at, right, out, width: w * CUBE, height: h * CUBE, level: l, first: i, across, grounded: l === 0,
          topped: Array.from({ length: w }, (_, j) => !cube(i + j, l + h)).every(Boolean), corners: [corner(i - 1), corner(i + w)],
        });
      }
    }
  }
  for (let l = 0; l < s.z; l++) for (const [list, dl] of [[roofs, 1], [unders, -1]] as const) {
    for (const [x, y, w, h] of rectangles(s.w, s.h, (x, y) => has(x, y, l) && !has(x, y, l + dl))) {
      list.push({ x: x * CUBE - X, z: y * CUBE - Z, w: w * CUBE, d: h * CUBE, y: (dl > 0 ? l + 1 : l) * CUBE - Y, level: dl > 0 ? l + 1 : l, up: dl > 0 });
    }
  }
  return { size: [2 * X, 2 * Y, 2 * Z], walls, roofs, unders, levels: s.z };
}

export interface Panes {
  /** Windows across and storeys up, per cube (or per `unit`). */
  bays: number;
  floors: number;
  /** Glass within its cell: left, bottom, right, top, as fractions. */
  pane: [number, number, number, number];
  /** How far the glass is set back. */
  depth: number;
  wall: ColorRepresentation;
  glass: ColorRepresentation;
  /** Sides of the opening; the wall's colour, darker, if left out. */
  reveal?: ColorRepresentation;
  /** Which stretch of the wall's height, in scene units from its foot. */
  from?: number;
  to?: number;
  unit?: number;
  /** Shifts the whole face outward. */
  shift?: number;
  /** Width of a solid post at the ends of the wall, for ribbon windows that would otherwise meet at the corner. */
  post?: number;
  /** A colour for the band under a window, or for the glass, cell by cell. */
  band?: (bay: number, floor: number) => ColorRepresentation | undefined;
  tint?: (bay: number, floor: number) => ColorRepresentation | undefined;
}

/** Numbers per corner: position, normal, colour, uv, window, surface. */
const STRIDE = 18, PLAN = [['position', 0, 3], ['normal', 3, 3], ['color', 6, 3], ['uv', 9, 2], ['win', 11, 4], ['surf', 15, 3]] as const;
/** Working space, handed on when a geometry is finished, so that building one leaves little behind. */
interface Room { data: Float32Array; index: Uint32Array }
const spare: Room[] = [], NONE: Room = { data: new Float32Array(0), index: new Uint32Array(0) };

/** Lays quads. Colours are given as sRGB and kept linear, as three wants vertex colours. */
export class Mason {
  #room = NONE;
  #n = 0;
  #i = 0;
  #paint = new Map<ColorRepresentation, Color>();
  /** Applied to what is laid from now on. */
  win: readonly [number, number, number, number] = [0, 0, 0, 1];
  glass = 0;
  /** Lit from within at night, 0..1. */
  glow = 0;
  constructor(public seed = 0) {}

  get triangles(): number { return this.#i / 3; }

  #grow(corners: number, entries: number): void {
    if (this.#room === NONE) this.#room = spare.pop() ?? { data: new Float32Array(STRIDE * 4096), index: new Uint32Array(8192) };
    const r = this.#room;
    if ((this.#n + corners) * STRIDE > r.data.length) { const d = new Float32Array(Math.max(r.data.length * 2, (this.#n + corners) * STRIDE)); d.set(r.data); r.data = d; }
    if (this.#i + entries > r.index.length) { const d = new Uint32Array(Math.max(r.index.length * 2, this.#i + entries)); d.set(r.index); r.index = d; }
  }
  #corner(p: V3, x: number, y: number, z: number, k: Color, u: number, v: number): void {
    const d = this.#room.data, w = this.win;
    let o = this.#n++ * STRIDE;
    d[o++] = p[0]; d[o++] = p[1]; d[o++] = p[2]; d[o++] = x; d[o++] = y; d[o++] = z; d[o++] = k.r; d[o++] = k.g; d[o++] = k.b; d[o++] = u; d[o++] = v;
    d[o++] = w[0]; d[o++] = w[1]; d[o++] = w[2]; d[o++] = w[3]; d[o++] = this.glass; d[o++] = this.glow; d[o] = this.seed;
  }

  paint(c: ColorRepresentation): Color {
    let p = this.#paint.get(c);
    if (!p) this.#paint.set(c, (p = new Color(c)));
    return p;
  }
  /** Corners anticlockwise as seen from the front. */
  quad(a: V3, b: V3, c: V3, d: V3, color: ColorRepresentation, uv: readonly [number, number, number, number] = [0, 0, 1, 1]): void {
    this.#grow(4, 6);
    const n = this.#n, k = this.paint(color), t = this.#room.index;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const len = Math.sqrt(x * x + y * y + z * z) || 1;
    x /= len; y /= len; z /= len;
    this.#corner(a, x, y, z, k, uv[0], uv[1]); this.#corner(b, x, y, z, k, uv[2], uv[1]); this.#corner(c, x, y, z, k, uv[2], uv[3]); this.#corner(d, x, y, z, k, uv[0], uv[3]);
    t[this.#i++] = n; t[this.#i++] = n + 1; t[this.#i++] = n + 2; t[this.#i++] = n; t[this.#i++] = n + 2; t[this.#i++] = n + 3;
  }
  /** Axis-aligned block. `sides` picks faces by letter: x X y Y z Z (capital = the positive side). */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: ColorRepresentation, sides = 'xXYzZ'): void {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    if (sides.includes('Z')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color, [0, 0, w, h]);
    if (sides.includes('z')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], color, [0, 0, w, h]);
    if (sides.includes('X')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], color, [0, 0, d, h]);
    if (sides.includes('x')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color, [0, 0, d, h]);
    if (sides.includes('Y')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], color, [0, 0, w, d]);
    if (sides.includes('y')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], color, [0, 0, w, d]);
  }
  /** A bar that runs at a slant, closed all round: its four corners anticlockwise as seen from +z, and how deep it is. */
  plank(corners: readonly [V2, V2, V2, V2], z0: number, z1: number, color: ColorRepresentation): void {
    const at = (i: number, z: number): V3 => { const c = corners[i % 4]!; return [c[0], c[1], z]; };
    this.quad(at(0, z1), at(1, z1), at(2, z1), at(3, z1), color);
    this.quad(at(3, z0), at(2, z0), at(1, z0), at(0, z0), color);
    for (let i = 0; i < 4; i++) this.quad(at(i, z0), at(i + 1, z0), at(i + 1, z1), at(i, z1), color);
  }
  /** An upright round: a drum, a cone or a mast; `cap` closes the top. */
  drum(x: number, y: number, z: number, r0: number, r1: number, height: number, color: ColorRepresentation, sides = 16, cap: ColorRepresentation | null = color): void {
    const at = (i: number, r: number, h: number): V3 => { const a = (i / sides) * 2 * Math.PI; return [x + Math.sin(a) * r, y + h, z + Math.cos(a) * r]; };
    for (let i = 0; i < sides; i++) {
      this.quad(at(i, r0, 0), at(i + 1, r0, 0), at(i + 1, r1, height), at(i, r1, height), color);
      if (cap !== null && r1 > 0 && i % 2 === 0) this.quad([x, y + height, z], at(i, r1, height), at(i + 1, r1, height), at(Math.min(sides, i + 2), r1, height), cap);
    }
  }
  /** A point of a wall: `a` to the right, `b` up, `out` proud of it (negative: set back). */
  on(w: Wall, a: number, b: number, out = 0): [number, number, number] {
    return [w.at[0] + w.right[0] * a + w.out[0] * out, w.at[1] + b, w.at[2] + w.right[2] * a + w.out[2] * out];
  }
  /** A flat panel on a wall. */
  panel(w: Wall, a0: number, b0: number, a1: number, b1: number, color: ColorRepresentation, out = 0): void {
    this.quad(this.on(w, a0, b0, out), this.on(w, a1, b0, out), this.on(w, a1, b1, out), this.on(w, a0, b1, out), color, [a0, b0, a1, b1]);
  }
  /** A block standing out from a wall, from `out0` to `out1`: fins, slabs, rails, cornices. `free`: nothing is right behind it, so it has a back as well. `ends`: which of its two it shows. */
  bar(w: Wall, a0: number, b0: number, a1: number, b1: number, out0: number, out1: number, color: ColorRepresentation, free = false, ends: readonly [boolean, boolean] = [true, true]): void {
    const p = (a: number, b: number, o: number) => this.on(w, a, b, o);
    this.panel(w, a0, b0, a1, b1, color, out1);
    if (ends[0]) this.quad(p(a0, b0, out0), p(a0, b0, out1), p(a0, b1, out1), p(a0, b1, out0), color);
    if (ends[1]) this.quad(p(a1, b0, out1), p(a1, b0, out0), p(a1, b1, out0), p(a1, b1, out1), color);
    this.quad(p(a0, b1, out1), p(a1, b1, out1), p(a1, b1, out0), p(a0, b1, out0), color);
    this.quad(p(a0, b0, out0), p(a1, b0, out0), p(a1, b0, out1), p(a0, b0, out1), color);
    if (free) this.quad(p(a1, b0, out0), p(a0, b0, out0), p(a0, b1, out0), p(a1, b1, out0), color);
  }
  /** The four sides of an opening between two depths. */
  reveal(w: Wall, a0: number, b0: number, a1: number, b1: number, front: number, back: number, color: ColorRepresentation): void {
    const p = (a: number, b: number, o: number) => this.on(w, a, b, o);
    this.quad(p(a0, b0, front), p(a1, b0, front), p(a1, b0, back), p(a0, b0, back), color);
    this.quad(p(a0, b1, back), p(a1, b1, back), p(a1, b1, front), p(a0, b1, front), color);
    this.quad(p(a0, b0, front), p(a0, b0, back), p(a0, b1, back), p(a0, b1, front), color);
    this.quad(p(a1, b0, back), p(a1, b0, front), p(a1, b1, front), p(a1, b1, back), color);
  }
  /** A pane of glass that knows which window it is. */
  pane(w: Wall, a0: number, b0: number, a1: number, b1: number, color: ColorRepresentation, out: number, bay: number, floor: number, bays: number): void {
    this.win = [bay, floor, w.face, bays];
    this.glass = 1;
    this.quad(this.on(w, a0, b0, out), this.on(w, a1, b0, out), this.on(w, a1, b1, out), this.on(w, a0, b1, out), color);
    this.glass = 0;
    this.win = [0, 0, 0, 1];
  }
  /** A wall of windows really set into it. Storeys and bays are numbered alike all round the building. */
  panes(w: Wall, o: Panes): void {
    const unit = o.unit ?? CUBE, from = o.from ?? 0, to = o.to ?? w.height, cw = unit / o.bays, ch = unit / o.floors, shift = o.shift ?? 0, back = shift - o.depth;
    const nx = Math.max(1, Math.round(w.width / cw)), ny = Math.max(1, Math.round((to - from) / ch)), sx = w.width / nx, sy = (to - from) / ny;
    const [pl, pb, pr, pt] = o.pane, total = Math.max(nx, Math.round((w.across * CUBE) / cw)), across0 = Math.round((w.first * CUBE) / cw), floor0 = Math.round((w.level * CUBE + from) / ch);
    const reveal = o.reveal ?? new Color(o.wall).multiplyScalar(0.62), post = o.post ?? 0;
    // At an outward corner nothing that is set back may reach into the neighbour's openings.
    const left = Math.max(post, w.corners[0] ? o.depth : 0), right = w.width - Math.max(post, w.corners[1] ? o.depth : 0);
    // What shows through the hairline between two strips is wall, not sky.
    this.panel(w, left, from, right, to, o.wall, back - 0.002);
    for (let f = 0; f < ny; f++) {
      const y = from + f * sy, y0 = y + pb * sy, y1 = y + pt * sy;
      if (pb > 0) for (let b = 0; b < (o.band ? nx : 1); b++) this.panel(w, o.band ? b * sx : 0, y, o.band ? (b + 1) * sx : w.width, y0, o.band?.(across0 + b, floor0 + f) ?? o.wall, shift);
      if (pt < 1) this.panel(w, 0, y1, w.width, y + sy, o.wall, shift);
      for (let b = 0; b <= nx; b++) {
        const a0 = b === 0 ? 0 : Math.min((b - 1 + pr) * sx, post ? w.width : right), a1 = b === nx ? w.width : Math.max((b + pl) * sx, post ? 0 : left);
        if (a1 - a0 > 1e-4) this.panel(w, a0, y0, a1, y1, o.wall, shift);
      }
      // Panes that touch side by side share one opening.
      if (pl <= 0 && pr >= 1) this.reveal(w, 0, y0, w.width, y1, shift, back, reveal);
      // A post at the end of a wall shows no side there: it would lie in the next wall's plane, in that wall's bands of colour.
      if (post) for (const k of [0, 1]) { const a = k ? w.width - post : 0; this.bar(w, a, y0, a + post, y1, back, shift, o.wall, false, [k === 1, k === 0]); }
      for (let b = 0; b < nx; b++) {
        const a0 = Math.max(left, (b + pl) * sx), a1 = Math.min(right, (b + pr) * sx);
        if (pl > 0 || pr < 1) this.reveal(w, a0, y0, a1, y1, shift, back, reveal);
        this.pane(w, a0, y0, a1, y1, o.tint?.(across0 + b, floor0 + f) ?? o.glass, back, across0 + b, floor0 + f, total);
      }
    }
  }
  /** A roof or an underside, drawn in by `inset` on every side. */
  slab(f: Flat, inset: number, color: ColorRepresentation, lift = 0): void {
    const x0 = f.x + inset, x1 = f.x + f.w - inset, z0 = f.z + inset, z1 = f.z + f.d - inset, y = f.y + lift, uv = [0, 0, x1 - x0, z1 - z0] as const;
    if (f.up) this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], color, uv);
    else this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], color, uv);
  }
  /** Low walls along every outer edge of the roofs, so a flat roof reads as one. */
  parapet(m: Massing, high: number, thick: number, color: ColorRepresentation): void {
    for (const w of m.walls) {
      if (!w.topped) continue;
      // At an inward corner the neighbour's parapet is met, not crossed.
      this.bar(w, 0, w.height, w.width, w.height + high, -thick, 0, color, true);
    }
  }

  /** Any other solid, put in place and painted one colour. */
  solid(g: BufferGeometry, at: Matrix4, color: ColorRepresentation | ((x: number, y: number, z: number) => Color)): void {
    this.#grow(g.getAttribute('position').count, g.index?.count ?? g.getAttribute('position').count);
    const n = this.#n, t = this.#room.index, at3: [number, number, number] = [0, 0, 0], p = g.getAttribute('position'), q = g.getAttribute('normal'), v = new Vector3(), turn = new Matrix3().getNormalMatrix(at), flat = typeof color === 'function' ? null : this.paint(color);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const k = flat ?? (color as (x: number, y: number, z: number) => Color)(v.x, v.y, v.z);
      v.applyMatrix4(at);
      at3[0] = v.x; at3[1] = v.y; at3[2] = v.z;
      v.fromBufferAttribute(q, i).applyMatrix3(turn).normalize();
      this.#corner(at3, v.x, v.y, v.z, k, 0, 0);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) t[this.#i++] = n + g.index.getX(i); else for (let i = 0; i < p.count; i++) t[this.#i++] = n + i;
  }

  /** Hands over what was laid. The mason starts afresh. */
  geometry(): BufferGeometry {
    const g = new BufferGeometry(), count = this.#n, { data, index } = this.#room;
    for (const [name, from, size] of PLAN) {
      const out = new Float32Array(count * size);
      for (let i = 0, o = from, k = 0; i < count; i++, o += STRIDE) for (let j = 0; j < size; j++) out[k++] = data[o + j]!;
      g.setAttribute(name, new BufferAttribute(out, size));
    }
    g.setIndex(new BufferAttribute(count > 65535 ? index.slice(0, this.#i) : Uint16Array.from(index.subarray(0, this.#i)), 1));
    g.computeBoundingSphere();
    this.#n = this.#i = 0;
    if (this.#room !== NONE && spare.length < 2 && data.length < 1e6) spare.push(this.#room);
    this.#room = NONE;
    return g;
  }
}

/**
 * Which windows are lit, by plan rather than by chance: offices a storey at a time, homes a flat at a time,
 * a stair up one side, a television here and there; now and then one switches over.
 * `windowPlan(seed, across, storey, face, windows, kind, warm, piece)` gives light (rgb), already scaled.
 * kind: 0 offices, 1 homes. warm 0..1: the share of buildings with warm light. piece 1: never a dark building, never gone to bed.
 */
export const PLAN_GLSL = /* glsl */ `
  uniform float clock, asleep;
  float hp(float a, float b) { vec3 p = fract(vec3(a, b, a) * .1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
  vec3 homeLight(float s, float r, float warm) {
    return hp(s, 3.) < warm ? mix(vec3(1., .49, .13), vec3(1., .74, .42), r) : mix(vec3(.62, .74, 1.), vec3(1., .82, .58), r);
  }
  vec3 officeLight(float r) { return mix(vec3(.72, .8, 1.), vec3(1., .82, .52), r); }
  float switched(float s, float k, float share) {
    return step(hp(s, k + .5), share) * step(fract(clock / (90. + 210. * hp(s, k + .25)) + hp(s, k + .75)), .15);
  }
  float occupied(float s, float kind, float piece) {
    float dark = step(hp(s, 1.), .12) * (1. - piece), o = mix(.22, .65, kind) + .3 * (hp(s, 2.) - .5);
    return mix(o, .03, dark);
  }
  vec3 windowPlan(float s, float u, float fl, float face, float n, float kind, float warm, float piece) {
    float occ = occupied(s, kind, piece), out_ = asleep * (1. - piece);
    if (kind < .5) {
      float on = abs(step(hp(s, 10. + fl), occ) - switched(s, 20. + fl, .12));
      float len = hp(s, 30. + fl) < .6 ? n : max(2., floor(n * (.35 + .3 * hp(s, 40. + fl)) + .5));
      float run = hp(s, 50. + fl) < .5 ? step(u, len - .5) : step(n - len - .5, u);
      float desk = step(hp(s + face * 7., 60. + fl * 3.1 + u), .025) * (1. - on);
      float a = on > .5 ? .22 + .22 * hp(s, 80. + fl) : .18;
      return officeLight(hp(s, 70. + fl)) * a * max(on * run, desk) * step(out_, hp(s, 800. + fl));
    }
    float wide = hp(s, 4.) < .5 ? 3. : 2., off = floor(hp(s, 5.) * wide);
    if (hp(s, 6.) < .35 && face < .5 && u == floor(hp(s, 7.) * n)) return vec3(.58, .66, .76) * .13 * step(hp(s, 90. + fl), .85);
    float k = fl * 31. + floor((u + off) / wide) + face * 17., i = mod(u + off, wide);
    float on = abs(step(hp(s, 100. + k), occ) - switched(s, 200. + k, .15));
    float room = i == floor(hp(s, 300. + k) * wide) ? 1. : step(hp(s + i * 3., 400. + k), .68);
    vec3 c = hp(s, 500. + k) < .08 ? vec3(.1, .18, 1.) : homeLight(s, hp(s, 600. + k), warm);
    return c * (.3 + .6 * hp(s, 700. + k)) * on * room * step(out_, hp(s, 850. + k));
  }
  /** The same building on the whole, for when its windows are too small to tell apart. */
  vec3 windowPlanMean(float s, float kind, float warm, float piece) {
    float occ = occupied(s, kind, piece) * (1. - asleep * (1. - piece));
    return kind < .5 ? officeLight(hp(s, 70.)) * occ * .26 : homeLight(s, .5, warm) * occ * .48;
  }`;

/** Shared by every material of one city: how far into the night, the clock the windows switch by, the share of the city gone to bed. */
export interface Hour { night: IUniform<number>; clock: IUniform<number>; asleep: IUniform<number> }
export const hour = (night = 0): Hour => ({ night: { value: night }, clock: { value: 0 }, asleep: { value: 0 } });

export interface Masonry {
  hour: Hour;
  roughness?: number;
  metalness?: number;
  /** The glass. */
  gloss?: number;
  mirror?: number;
  /** Painted sky in the panes, lighter towards their heads, no two quite alike: 0 (default) .. 1. */
  sheen?: number;
  /** Lights a pane: a GLSL expression for `vec3`, given `win`, `surf`, `vUv2` (0..1 on the pane). The city's plan if left out. */
  lit?: string;
  /** More GLSL to go before `main`. */
  helpers?: string;
  /** Strength of the lit windows and of what is painted with `glow`. */
  level?: number;
  /** Albedo at night, 1 = unchanged. */
  dusk?: number;
}

/** The one material a side's buildings share. */
export function masonry(o: Masonry): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: o.roughness ?? 0.82, metalness: o.metalness ?? 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, o.hour);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 win; attribute vec3 surf; flat varying vec4 vWin; flat varying float vSeed; varying vec2 vSurf; varying vec2 vUv2;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vWin = win; vSeed = surf.z; vSurf = surf.xy; vUv2 = uv;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float night; flat varying vec4 vWin; flat varying float vSeed; varying vec2 vSurf; varying vec2 vUv2;
        ${PLAN_GLSL}
        ${o.helpers ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${o.sheen ? `if (vSurf.x > .5) diffuseColor.rgb *= mix(1., (.55 + 1.1 * vUv2.y * vUv2.y) * (.72 + .56 * hp(vWin.x * 1.7 + vSeed, vWin.y + vWin.z * 5.)), ${o.sheen.toFixed(3)});` : ''}
        diffuseColor.rgb *= mix(1., ${(o.dusk ?? 0.7).toFixed(3)}, night);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(roughness, ${(o.gloss ?? 0.12).toFixed(3)}, vSurf.x);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = mix(metalness, ${(o.mirror ?? 0.55).toFixed(3)}, vSurf.x);`)
      .replace('#include <emissivemap_fragment>', `
        if (night > .001) {
          vec4 win = vWin; vec3 surf = vec3(vSurf, vSeed);
          if (vSurf.x > .5) totalEmissiveRadiance += (${o.lit ?? 'windowPlan(surf.z, win.x, win.y, win.z, win.w, step(.5, hp(surf.z, 9.)), .85, 1.)'}) * night * ${(o.level ?? 1.6).toFixed(3)};
          totalEmissiveRadiance += vColor.rgb * vSurf.y * night * ${(o.level ?? 1.6).toFixed(3)};
        }`);
  };
  m.customProgramCacheKey = () => `masonry|${JSON.stringify({ ...o, hour: 0 })}`;
  return m;
}

/** Lifts a swollen outline so that its foot stands on the board, not under it, and shows all round. */
export function onFloor(outline: Mesh, high: number, grow: number): void {
  outline.scale.y = (high + grow) / (high + 2 * grow);
  outline.position.y = grow / 2 + 0.004;
}

/** A finished building as a piece. The geometry is its own and goes with it; the material is shared. */
export function builtLook(p: Piece, geometry: BufferGeometry, material: Material, o: { select: ColorRepresentation; extra?: (Mesh | Group)[]; halo?: number; dispose?: () => void }): PieceLook {
  const mesh = new Group(), body = new Mesh(geometry, material), base = new Color(o.select);
  body.castShadow = body.receiveShadow = true;
  mesh.add(body, ...(o.extra ?? []));
  let halo: Mesh<BufferGeometry, MeshBasicMaterial> | null = null;
  return {
    mesh, materials: [material],
    highlight(level) {
      if (level && !halo) {
        const grow = o.halo ?? 0.04, high = p.type === 'cabeza' ? DISC.height : p.z * CUBE;
        halo = new Mesh(bodyGeometry(p, { edge: 0.02, detail: 2, grow }), new MeshBasicMaterial({ side: BackSide, toneMapped: false }));
        onFloor(halo, high, grow);
        mesh.add(halo);
      }
      if (!halo) return;
      halo.visible = level > 0;
      halo.material.color.copy(base).multiplyScalar(level === 2 ? 1 : 0.6);
    },
    dispose() {
      geometry.dispose();
      if (halo) { release(halo.geometry); halo.material.dispose(); }
      o.dispose?.();
    },
  };
}
