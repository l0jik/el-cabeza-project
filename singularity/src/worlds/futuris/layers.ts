/**
 * What is seen through what. Glass shows only what was drawn before it, so the pieces are drawn one after another, the
 * farthest first, and each lays its own depth down before its glass. The lattice, the marks on the board and the pieces
 * further back then show dimly through a piece (the owner misses it when they don't), while a piece in front covers one
 * behind, pixel by pixel. Of its own far side a piece shows the edges, no more (edges.ts).
 */
import { Box3, Vector3, type Camera, type Object3D } from 'three';
import type { Piece } from '../../core/types';
import { DISC } from '../../scene/layout';
import { cellsOf } from '../../scene/solids';

/** After the marks on the board (5), which lie under every piece, and before what flies about over it (6). */
const FROM = 5.05, TO = 5.95;
/** Pieces that touch are still beside each other. */
const HAIR = 0.02;
/** The order in which the parts of one thing are drawn, kept in `userData.part`. */
export const PART = { far: 0, depth: 1, bits: 2, glass: 3, lines: 4, halo: 5 } as const;

/** One piece, or the light round a singularity, and the boxes it fills in its own frame. */
export interface Layer { root: Object3D; boxes: readonly Box3[] }
/** Where it is just now, and how far its middle is from the eye. */
export interface Placed { boxes: readonly Box3[]; far: number }

export function boxesOf(p: Piece): Box3[] {
  if (p.type === 'cabeza') return [new Box3().setFromCenterAndSize(new Vector3(), new Vector3(2 * DISC.radius, DISC.height, 2 * DISC.radius))];
  const { size, list, bounds } = cellsOf(p), whole = new Vector3(...size);
  return list.map((c) => new Box3().setFromCenterAndSize(new Vector3(...(c.map((n, k) => (n + 0.5) * size[k]! - bounds[k]! / 2) as [number, number, number])), whole));
}

/** Can `a` come between the eye and `b`? Not where a plane along the board's axes parts the two, with the eye on the side of `b`. */
const before = (a: Box3, b: Box3, eye: Vector3): boolean => !(['x', 'y', 'z'] as const).some((k) =>
  (a.min[k] > b.max[k] - HAIR && eye[k] < a.min[k]) || (a.max[k] < b.min[k] + HAIR && eye[k] > a.max[k]));
const covers = (a: Placed, b: Placed, eye: Vector3): boolean => a.boxes.some((p) => b.boxes.some((q) => before(p, q, eye)));

/** Puts them in order, the farthest first: each comes after all it can cover. Of two that reach round each other, the one whose middle is nearer covers the other. */
export function farthestFirst<T extends Placed>(list: T[], eye: Vector3): T[] {
  list.sort((a, b) => b.far - a.far);
  const free = (a: T, from: number): boolean => { for (let i = from; i < list.length; i++) { const b = list[i]!; if (a !== b && covers(a, b, eye) && (a.far < b.far || !covers(b, a, eye))) return false; } return true; };
  for (let n = 0; n < list.length; n++) {
    let k = n;
    while (k < list.length && !free(list[k]!, n)) k++;
    if (k > n && k < list.length) list.splice(n, 0, ...list.splice(k, 1));
  }
  return list;
}

export class Layers {
  /** In the last picture's order, so there is little to sort. */
  readonly #all: { of: Layer; boxes: Box3[]; far: number }[] = [];
  readonly #eye = new Vector3();

  add(of: Layer): void { this.#all.push({ of, boxes: of.boxes.map(() => new Box3()), far: 0 }); }
  drop(of: Layer): void { const i = this.#all.findIndex((l) => l.of === of); if (i >= 0) this.#all.splice(i, 1); }

  /** To be asked when everything is in its place, just before it is drawn. */
  order(camera: Camera): void {
    const eye = this.#eye.setFromMatrixPosition(camera.matrixWorld), each = (TO - FROM) / this.#all.length;
    for (const l of this.#all) {
      const { root: { matrixWorld }, boxes } = l.of, { elements: e } = matrixWorld;
      l.boxes.forEach((b, i) => b.copy(boxes[i]!).applyMatrix4(matrixWorld));
      l.far = Math.hypot(e[12]! - eye.x, e[13]! - eye.y, e[14]! - eye.z);
    }
    farthestFirst(this.#all, eye).forEach(({ of }, i) => of.root.traverse((o) => { o.renderOrder = FROM + each * (i + ((o.userData['part'] as number | undefined) ?? 0) / 6); }));
  }
}
