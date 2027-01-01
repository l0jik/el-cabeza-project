/** Shapes for the room and the things in it, gathered by group and merged, with one material for them all. */
import { breathe } from '../../scene/pace';
import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, LatheGeometry, Matrix4, Mesh, PlaneGeometry, Vector2, Vector3,
  type ColorRepresentation, type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bake, type Block } from './light';

/** Pictures in the sheet, in order (see surfaces.ts). */
export const PIC = {
  plain: 0, panel: 1, daisies: 2, rings: 3, stone: 4, beam: 5, avocado: 6, rust: 7, plaster: 8, cord: 9, plaid: 10, velvet: 11,
  drapes: 12, books: 13, lake: 14, abstract: 15, bloom: 16, zigzag: 17, walnut: 18, cloth: 19, stereo: 20, bark: 21, odds: 22,
} as const;

type Axis = 0 | 1 | 2;
export interface Surface {
  pic?: number;
  /** World units to one repeat; without it the shape's own mapping is kept, inside `part` of the picture. */
  tile?: number;
  /** Which way the grain, or the cloth's rib, runs. */
  along?: Axis;
  part?: readonly [x: number, y: number, w: number, h: number];
  color?: ColorRepresentation;
  /** 0 dull .. 1 a mirror. */
  gloss?: number;
  /** Pile that catches light at a glancing angle. */
  pile?: number;
  /** Shines by itself, this brightly. */
  glow?: number;
  /** Large enough for soft shade. */
  fine?: boolean;
}

const c = new Color();

/** Texture coordinates from where a surface is, so that neighbours run on into each other. */
export function mapped(g: BufferGeometry, tile: number, along: Axis = 1): BufferGeometry {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const at = [p.getX(i), p.getY(i), p.getZ(i)], m = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    const face = m[1]! >= m[0]! && m[1]! >= m[2]! ? 1 : m[0]! >= m[2]! ? 0 : 2;
    const v = along !== face ? along : face === 1 ? 2 : 1, u = 3 - face - v;
    uv[i * 2] = at[u]! / tile; uv[i * 2 + 1] = at[v]! / tile;
  }
  return g.setAttribute('uv', new BufferAttribute(uv, 2));
}

export class Builder {
  readonly blocks: Block[] = [];
  #groups = new Map<string, BufferGeometry[]>();

  add(group: string, g: BufferGeometry, s: Surface): void {
    if (s.tile) mapped(g, s.tile, s.along);
    const n = g.getAttribute('position').count, uv = g.getAttribute('uv');
    if (s.part) for (let i = 0; i < n; i++) uv.setXY(i, s.part[0] + uv.getX(i) * s.part[2], s.part[1] + uv.getY(i) * s.part[3]);
    c.set(s.color ?? 0xffffff);
    const tint = new Float32Array(n * 3), look = new Float32Array(n * 4), k = s.glow ?? 1;
    for (let i = 0; i < n; i++) {
      tint[i * 3] = c.r * k; tint[i * 3 + 1] = c.g * k; tint[i * 3 + 2] = c.b * k;
      look[i * 4] = s.pic ?? PIC.plain; look[i * 4 + 1] = s.gloss ?? 0; look[i * 4 + 2] = s.pile ?? 0; look[i * 4 + 3] = s.glow ? 1 : 0;
    }
    g.setAttribute('tint', new BufferAttribute(tint, 3));
    g.setAttribute('look', new BufferAttribute(look, 4));
    g.userData = { fine: s.fine ?? false, glow: s.glow !== undefined };
    const list = this.#groups.get(group);
    if (list) list.push(g); else this.#groups.set(group, [g]);
  }

  /** Lights everything, a little at a time so the page stays alive, and returns one mesh per group. */
  async finish(material: Material, blocks: readonly Block[] = this.blocks): Promise<Map<string, Mesh>> {
    const out = new Map<string, Mesh>();
    let since = performance.now();
    for (const [name, list] of this.#groups) {
      for (const g of list) {
        if (g.userData['glow']) {
          const n = g.getAttribute('position').count;
          g.setAttribute('lit', new Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
          g.setAttribute('fire', new Float32BufferAttribute(new Float32Array(n), 1));
        } else bake(g, blocks, g.userData['fine'] as boolean);
        if (performance.now() - since > 12) { await breathe(); since = performance.now(); }
      }
      const flat = list.map((g) => { const f = g.index ? g.toNonIndexed() : g; if (f !== g) g.dispose(); return f; });
      const mesh = new Mesh(mergeGeometries(flat), material);
      flat.forEach((g) => g.dispose());
      mesh.name = name;
      out.set(name, mesh);
    }
    this.#groups.clear();
    return out;
  }
}

const cuts = (size: number, step: number) => Math.max(1, Math.round(size / step));

/** A box, its big faces cut every `step` so that light can vary across them. */
export const box = (w: number, h: number, d: number, x: number, y: number, z: number, step = 12): BufferGeometry =>
  new BoxGeometry(w, h, d, cuts(w, step), cuts(h, step), cuts(d, step)).translate(x, y, z);

export type Facing = '+x' | '-x' | '+y' | '-y' | '+z' | '-z';
export function flat(w: number, h: number, facing: Facing, x: number, y: number, z: number, step = 5): BufferGeometry {
  const g = new PlaneGeometry(w, h, cuts(w, step), cuts(h, step)), s = facing[0] === '-' ? -1 : 1;
  if (facing[1] === 'y') g.rotateX((-s * Math.PI) / 2);
  else if (facing[1] === 'x') g.rotateY((s * Math.PI) / 2);
  else if (s < 0) g.rotateY(Math.PI);
  return g.translate(x, y, z);
}

export const tube = (top: number, bottom: number, h: number, x: number, y: number, z: number, sides = 16, open = false): BufferGeometry =>
  new CylinderGeometry(top, bottom, h, sides, 1, open).translate(x, y, z);

export const turned = (profile: readonly (readonly [number, number])[], sides = 28): BufferGeometry => new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), sides);

/** A rounded, slightly overstuffed block: cushions, pillows, arms, a softened table top. */
export function soft(w: number, h: number, d: number, round: number, puff = 0, step = 1.6): BufferGeometry {
  const size = [w, h, d], half = size.map((s) => s / 2), g = new BoxGeometry(1, 1, 1, ...(size.map((s) => Math.min(14, 4 + cuts(s, step))) as [number, number, number]));
  const p = g.getAttribute('position'), v = [0, 0, 0], q = [0, 0, 0];
  for (let i = 0; i < p.count; i++) {
    v[0] = p.getX(i) * 2; v[1] = p.getY(i) * 2; v[2] = p.getZ(i) * 2;
    let len = 0;
    for (let k = 0; k < 3; k++) {
      // More of the cuts go to the edges, where the curve is.
      const t = Math.sign(v[k]!) * (1 - (1 - Math.abs(v[k]!)) ** 1.6), at = t * half[k]!, inner = Math.max(0, half[k]! - round);
      const near = Math.max(-inner, Math.min(inner, at));
      q[k] = at - near; v[k] = near; len += q[k]! ** 2;
    }
    len = Math.sqrt(len) || 1;
    const swell = puff * [0, 1, 2].reduce((m, k) => m * (1 - 0.82 * (Math.abs(v[k]!) / (half[k]! || 1)) ** 3 * (Math.abs(q[k]!) / len < 0.9 ? 1 : 0)), 1);
    for (let k = 0; k < 3; k++) v[k] = v[k]! + (q[k]! / len) * (round + swell);
    p.setXYZ(i, v[0]!, v[1]!, v[2]!);
  }
  return smoothed(g);
}

/** Normals shared by every vertex at the same place, whatever its texture coordinates. */
export function smoothed(g: BufferGeometry): BufferGeometry {
  g.computeVertexNormals();
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), sum = new Map<string, Vector3>(), keys: string[] = [];
  for (let i = 0; i < p.count; i++) {
    const key = `${Math.round(p.getX(i) * 500)},${Math.round(p.getY(i) * 500)},${Math.round(p.getZ(i) * 500)}`;
    keys.push(key);
    let s = sum.get(key);
    if (!s) sum.set(key, (s = new Vector3()));
    s.x += n.getX(i); s.y += n.getY(i); s.z += n.getZ(i);
  }
  for (const s of sum.values()) s.normalize();
  keys.forEach((k, i) => { const s = sum.get(k)!; n.setXYZ(i, s.x, s.y, s.z); });
  return g;
}

const m4 = new Matrix4(), turn = new Matrix4();
/** Turns about x, then y, then sets down. */
export const put = (g: BufferGeometry, x: number, y: number, z: number, ry = 0, rx = 0): BufferGeometry =>
  g.applyMatrix4(m4.makeRotationY(ry).multiply(turn.makeRotationX(rx)).setPosition(x, y, z));

/** A thin sheet with its other side: each is drawn from in front alone, and one may come round behind it. */
export function twoSided(g: BufferGeometry): BufferGeometry {
  const back = g.clone(), n = back.getAttribute('normal'), at = back.index!;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  for (let i = 0; i < at.count; i += 3) { const a = at.getX(i); at.setX(i, at.getX(i + 1)); at.setX(i + 1, a); }
  return mergeGeometries([g, back])!;
}
