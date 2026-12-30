/**
 * What a block could do with a whole turn: the squares it attacks and the Cabezas
 * it could crush. Nothing is moved on the board to find out; the block is lifted
 * once and its moves are listed from each hypothetical pose.
 */
import { CABEZA } from '../core/pieces';
import { GRID, cellAt } from '../core/grid';
import { isPivot, isSlide } from '../core/directions';
import { POSES } from '../core/poses';
import type { Square } from '../core/types';
import type { Position } from '../core/position';
import { STRIDE, cellOf, crushOf, moveCostOf, moveKeyOf, poseOf, shoveCountOf, teleportsOf } from '../core/position';

export const spanOf = (pose: number): number => { const p = POSES[pose]!; return Math.max(p.w, p.h, p.z); };

/** Only a piece that can stand on one square drops into a hole. */
export const canDrop = (pose: number): boolean => {
  const p = POSES[pose]!;
  return !p.vox && +(p.w === 1) + +(p.h === 1) + +(p.z === 1) >= 2;
};

/** Squares (king's moves) between a pose's box and one square. */
export function boxDistance(pose: number, cell: number, target: number): number {
  const p = POSES[pose]!, r = cell >> 6, c = cell & 63, tr = target >> 6, tc = target & 63;
  return Math.max(0, tr - (r + p.h - 1), r - tr, tc - (c + p.w - 1), c - tc);
}

const SEEN = 1024;

export class Reach {
  /** Squares attacked by each side carry that side's current stamp. */
  readonly attacked = [new Int32Array(GRID), new Int32Array(GRID)] as const;
  stamp = 1;
  /** Slots of the Cabezas found under threat, as a flag per slot. */
  readonly threatened: Uint8Array;

  readonly #pos: Position;
  readonly #holes: boolean;
  readonly #targets: number[] = [];
  readonly #aims: number[] = [];
  readonly #seen = new Int32Array(SEEN);
  readonly #left = new Int8Array(SEEN);
  readonly #gen = new Int32Array(SEEN);
  #round = 0;
  #i = 0;
  #span = 1;
  #drops = false;
  #marks: Int32Array | null = null;
  #stop = false;
  #found = false;

  constructor(pos: Position) {
    this.#pos = pos;
    this.threatened = new Uint8Array(pos.count);
    this.#holes = pos.rules.laws.blackHoleSquares && pos.rules.blackHoles.length >= 2;
  }

  /** Sets the Cabezas (all of `owner`'s) the next looks are about. */
  aimAt(owner: number): boolean {
    const p = this.#pos, t = this.#targets, a = this.#aims;
    t.length = a.length = 0;
    for (let i = 0; i < p.count; i++) if (p.alive[i] && p.type[i] === CABEZA && p.owner[i] === owner) t.push(p.cell[i]!);
    if (this.#holes) for (const c of t) this.holesInto(c, a);
    return t.length > 0;
  }

  /**
   * Holes whose far end opens beside `target`. A piece comes out travelling as it went in,
   * so the far end may stand at the target's corner only where blocks slide diagonally.
   */
  holesInto(target: number, out: number[]): void {
    const { blackHoles, laws } = this.#pos.rules, start = out.length;
    for (const h of blackHoles) {
      const cell = cellOfSquare(h), dr = Math.abs((cell >> 6) - (target >> 6)), dc = Math.abs((cell & 63) - (target & 63));
      if (Math.max(dr, dc) !== 1 || (dr === dc && !laws.diagonalSlide)) continue;
      for (const g of blackHoles) {
        const from = cellOfSquare(g);
        if (g !== h && out.indexOf(from, start) < 0 && this.#pos.holeExitsAt(from).includes(cell)) out.push(from);
      }
    }
  }

  /** Can `side` crush one of `owner`'s Cabezas with its next turn? */
  inDanger(owner: number): boolean {
    const p = this.#pos;
    if (!this.aimAt(owner)) return true;
    for (let i = 0; i < p.count; i++) {
      if (p.alive[i] && p.owner[i] !== owner && p.type[i] !== CABEZA && this.crushes(i)) return true;
    }
    return false;
  }

  /** The same for one block (after `aimAt`). */
  crushes(i: number): boolean {
    this.#begin(i, null, true);
    const p = this.#pos;
    if (!this.#within(p.pose[i]!, p.cell[i]!, p.budget)) return false;
    p.lift(i);
    this.#walk(p.pose[i]!, p.cell[i]!, p.budget);
    p.drop(i);
    return this.#found;
  }

  /**
   * Marks everything block `i` attacks and threatens, and returns how many rolls it
   * has (its mobility). The first moves are listed once for both purposes.
   */
  survey(i: number): number {
    const p = this.#pos, pose = p.pose[i]!, cell = p.cell[i]!, start = p.mTop, sStart = p.sTop;
    const marks = this.attacked[p.owner[i]!]!;
    this.#begin(i, marks, false);
    p.lift(i);
    p.rollsFrom(i, pose, cell, 99);
    const end = p.mTop, { threatened, stamp } = this;
    for (let m = start; m < end; m += STRIDE) {
      const crush = crushOf(p.mb[m]!);
      if (crush >= 0) threatened[crush] = 1;
      markGround(marks, stamp, p.mb[m + 1]!);
    }
    p.release(start, sStart);
    if (this.#within(pose, cell, p.budget)) this.#walk(pose, cell, p.budget);
    p.drop(i);
    return (end - start) / STRIDE;
  }

  #begin(i: number, marks: Int32Array | null, stop: boolean): void {
    this.#i = i;
    this.#marks = marks;
    this.#stop = stop;
    this.#found = false;
    this.#round++;
    this.#span = spanOf(this.#pos.pose[i]!);
    this.#drops = this.#holes && this.#aims.length > 0;
  }

  #within(pose: number, cell: number, left: number): boolean {
    const range = left * this.#span + (this.#marks ? 1 : 0), { w, h } = POSES[pose]!;
    const r0 = cell >> 6, c0 = cell & 63, r1 = r0 + h - 1, c1 = c0 + w - 1;
    const t = this.#targets;
    for (let k = 0; k < t.length; k++) {
      const r = t[k]! >> 6, c = t[k]! & 63;
      if (r - r1 <= range && r0 - r <= range && c - c1 <= range && c0 - c <= range) return true;
    }
    if (this.#drops && canDrop(pose)) for (const a of this.#aims) if (boxDistance(pose, cell, a) <= range) return true;
    return false;
  }

  #visited(state: number, left: number): boolean {
    let k = Math.imul(state, 0x9e3779b1) >>> 22;
    while (this.#gen[k] === this.#round) {
      if (this.#seen[k] === state) {
        if (this.#left[k]! >= left) return true;
        this.#left[k] = left;
        return false;
      }
      k = (k + 1) & (SEEN - 1);
    }
    this.#gen[k] = this.#round;
    this.#seen[k] = state;
    this.#left[k] = left;
    return false;
  }

  #walk(pose: number, cell: number, left: number): void {
    if (this.#visited((pose << 12) | cell, left)) return;
    const p = this.#pos, i = this.#i, marks = this.#marks, sStart = p.sTop;
    const start = p.movesFrom(i, pose, cell, left), end = p.mTop;
    for (let m = start; m < end; m += STRIDE) {
      const a = p.mb[m]!, b = p.mb[m + 1]!, crush = crushOf(a);
      if (crush >= 0) {
        this.threatened[crush] = 1;
        this.#found = true;
        if (this.#stop) break;
        continue;
      }
      const key = moveKeyOf(a), roll = !isSlide(key) && !isPivot(key);
      if (marks && roll) markGround(marks, this.stamp, b);
      const rest = left - moveCostOf(a);
      if (rest < 1 || teleportsOf(a) || shoveCountOf(a)) continue;
      if (!(marks && roll && left === p.budget) && !this.#within(poseOf(b), cellOf(b), rest)) continue;
      this.#walk(poseOf(b), cellOf(b), rest);
      if (this.#found && this.#stop) break;
    }
    p.release(start, sStart);
  }
}

function markGround(marks: Int32Array, stamp: number, b: number): void {
  const { at, solid } = POSES[poseOf(b)]!, cell = cellOf(b);
  for (let k = 0; k < at.length; k++) if (solid[k]! & 1) marks[cell + at[k]!] = stamp;
}

const cellOfSquare = (s: Square): number => cellAt(s.row, s.col);
