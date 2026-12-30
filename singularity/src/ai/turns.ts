/**
 * Every whole turn a side can play, as an arena of up to three single moves each.
 * Turns refer to moves in the Position's move arena, so generate, use, then release
 * both together (`mark` / `release`).
 */
import type { Position } from '../core/position';
import { STRIDE, cellOf, crushOf, moveCostOf, moveKeyOf, poseOf, shoveCountOf, teleportsOf } from '../core/position';

/** Ints per turn: slot and move for each of three steps. */
const STEPS = 6;
export const ENDS = 4, CRUSHES = 8, WINS = 16;

export interface Mark { turns: number; moves: number; shoves: number }

/** One step inside a turn's key: unique per piece and direction, never zero. */
const stepKey = (slot: number, a: number): number => slot * 128 + moveKeyOf(a) + 1;

export class Turns {
  steps = new Int32Array(STEPS * 4096);
  /** Low two bits: how many steps. Then the flags above. */
  info = new Uint8Array(4096);
  /** Identifies the turn by what is moved where, regardless of the position. */
  keys = new Float64Array(4096);
  top = 0;

  readonly #pos: Position;
  /** End positions already listed while turns are split between pieces. */
  #seen = new EndSet();
  readonly #start: Int32Array;
  readonly #crushed: Uint8Array;
  readonly #shoves: Uint8Array;
  readonly #moved: number[] = [];
  readonly #path: number[] = [];
  #side = 0;
  #budget = 0;

  constructor(pos: Position) {
    this.#pos = pos;
    this.#start = new Int32Array(pos.count).fill(-1);
    this.#crushed = new Uint8Array(pos.count);
    this.#shoves = new Uint8Array(pos.count);
  }

  mark(): Mark { return { turns: this.top, moves: this.#pos.mTop, shoves: this.#pos.sTop }; }
  release(m: Mark): void { this.top = m.turns; this.#pos.release(m.moves, m.shoves); }

  count(t: number): number { return this.info[t]! & 3; }
  ends(t: number): boolean { return (this.info[t]! & ENDS) !== 0; }
  slot(t: number, k: number): number { return this.steps[t * STEPS + 2 * k]!; }
  move(t: number, k: number): number { return this.steps[t * STEPS + 2 * k + 1]!; }
  isSplit(t: number): boolean {
    for (let k = 1; k < this.count(t); k++) if (this.slot(t, k) !== this.slot(t, 0)) return true;
    return false;
  }

  play(t: number): void {
    const n = this.count(t), o = t * STEPS;
    for (let k = 0; k < n; k++) this.#pos.make(this.steps[o + 2 * k]!, this.steps[o + 2 * k + 1]!);
  }
  takeBack(t: number): void {
    const o = t * STEPS;
    for (let k = this.count(t) - 1; k >= 0; k--) this.#pos.unmake(this.steps[o + 2 * k]!, this.steps[o + 2 * k + 1]!);
  }

  #add(n: number, flags: number, key: number, s: readonly number[]): void {
    if (this.top === this.info.length) this.#grow();
    const o = this.top * STEPS;
    for (let k = 0; k < 2 * n; k++) this.steps[o + k] = s[k]!;
    this.info[this.top] = n | flags;
    this.keys[this.top++] = key;
  }

  #grow(): void {
    const n = this.info.length * 2;
    const steps = new Int32Array(n * STEPS), info = new Uint8Array(n), keys = new Float64Array(n);
    steps.set(this.steps); info.set(this.info); keys.set(this.keys);
    this.steps = steps; this.info = info; this.keys = keys;
  }

  /** Lists every turn of `side` with `budget` points; returns the index of the first. */
  generate(side: number, budget = this.#pos.budget): number {
    const p = this.#pos, first = this.top;
    this.#budget = budget;
    this.#side = side;
    for (let i = 0; i < p.count; i++) if (p.alive[i] && p.owner[i] === side) this.#chain(i, 0, 0, 0, false);
    if (p.piecesPerTurn > 1) {
      this.#seen.clear();
      this.#split(0, 0);
    }
    return first;
  }

  /** One piece spending up to the whole budget, never ending where it began for nothing. */
  #chain(i: number, depth: number, used: number, key: number, shoved: boolean): void {
    const p = this.#pos, path = this.#path;
    if (depth === 0) this.#start[i] = (p.pose[i]! << 12) | p.cell[i]!;
    const start = p.moves(i, this.#budget - used), end = p.mTop;
    for (let m = start; m < end; m += STRIDE) {
      const a = p.mb[m]!, shoves = shoved || shoveCountOf(a) > 0;
      if (depth > 0 && !shoves && p.mb[m + 1] === this.#start[i]) continue;
      const ends = p.ends(i, m), next = key * 65536 + stepKey(i, a);
      path[2 * depth] = i;
      path[2 * depth + 1] = m;
      this.#add(depth + 1, flagsOf(p, i, m, ends), next, path);
      const spent = used + moveCostOf(a);
      if (ends || teleportsOf(a) || spent >= this.#budget || depth === 2) continue;
      p.make(i, m);
      this.#chain(i, depth + 1, spent, next, shoves);
      p.unmake(i, m);
    }
    if (depth === 0) this.#start[i] = -1;
  }

  /** Turns shared between pieces: only the end position counts, so each is listed once. */
  #split(depth: number, used: number): void {
    const p = this.#pos, path = this.#path, moved = this.#moved, left = this.#budget - used;
    if (left <= 0) return;
    const full = moved.length >= p.piecesPerTurn, plain = depth === 0 || !this.#rough(depth);
    for (let i = 0; i < p.count; i++) {
      if (!p.alive[i] || p.owner[i] !== this.#side) continue;
      const fresh = this.#start[i]! < 0;
      if (fresh && full) continue;
      const sMark = p.sTop, start = p.moves(i, left), end = p.mTop, was = (p.pose[i]! << 12) | p.cell[i]!, before = this.top;
      if (fresh) { this.#start[i] = was; moved.push(i); }
      let deeper = false;
      for (let m = start; m < end; m += STRIDE) {
        const a = p.mb[m]!, crush = crushOf(a), shoves = shoveCountOf(a) > 0, ends = p.ends(i, m), rest = left - moveCostOf(a);
        path[2 * depth] = i;
        path[2 * depth + 1] = m;
        const goesOn = !ends && !teleportsOf(a) && rest > 0;
        if (!goesOn && plain && crush < 0 && !shoves) {
          // A last quiet move: its end position is known without playing it.
          if (moved.length > 1) this.#quiet(i, m, depth, ends);
          continue;
        }
        p.make(i, m);
        if (crush >= 0) this.#crushed[i]!++;
        if (shoves) this.#shoves[i]!++;
        if (moved.length > 1) this.#record(i, m, depth, ends);
        if (goesOn) { deeper = true; this.#split(depth + 1, left - rest + used); }
        if (shoves) this.#shoves[i]!--;
        if (crush >= 0) this.#crushed[i]!--;
        p.unmake(i, m);
      }
      if (fresh) { this.#start[i] = -1; moved.pop(); }
      // Keep only move lists that some turn refers to.
      if (!deeper && this.top === before) p.release(start, sMark);
    }
  }

  /** Has the turn so far crushed or pushed anything? */
  #rough(depth: number): boolean {
    for (let k = 0; k < depth; k++) {
      const a = this.#pos.mb[this.#path[2 * k + 1]!]!;
      if (crushOf(a) >= 0 || shoveCountOf(a)) return true;
    }
    return false;
  }

  #quiet(i: number, m: number, depth: number, ends: boolean): void {
    const p = this.#pos, b = p.mb[m + 1]!;
    for (const j of this.#moved) if ((j === i ? b : (p.pose[j]! << 12) | p.cell[j]!) === this.#start[j]) return;
    p.mix(i, p.pose[i]!, p.cell[i]!);
    const h1 = p.h1 ^ p.x1, h2 = p.h2 ^ p.x2;
    p.mix(i, poseOf(b), cellOf(b));
    if (this.#seen.add(h1 ^ p.x1, h2 ^ p.x2)) this.#list(i, m, depth, ends);
  }

  #record(i: number, m: number, depth: number, ends: boolean): void {
    const p = this.#pos;
    let shoved = false, crushed = false;
    for (const j of this.#moved) { if (this.#shoves[j]) shoved = true; if (this.#crushed[j]) crushed = true; }
    for (const j of this.#moved) {
      if (((p.pose[j]! << 12) | p.cell[j]!) === this.#start[j] && !this.#crushed[j] && !this.#shoves[j]) return;
    }
    let h1 = p.h1, h2 = p.h2;
    if (crushed || shoved) {
      // Which pieces moved and which were pushed is part of what the turn did.
      let set = 0;
      for (const j of this.#moved) set += Math.imul(j + 1, 0x9e3779b1);
      const pushed = new Set<number>();
      for (let k = 0; k <= depth; k++) {
        const o = this.#path[2 * k + 1]!, n = shoveCountOf(p.mb[o]!), from = p.mb[o + 2]!;
        for (let s = from; s < from + n; s++) { const j = p.sb[s]! & 255; if (p.alive[j]) pushed.add(j); }
      }
      for (const j of pushed) set += Math.imul(j + 1, 0x632be5ab);
      h1 ^= Math.imul(set, 0x85ebca6b);
      h2 ^= Math.imul(set ^ (set >>> 15), 0xc2b2ae35);
    }
    if (this.#seen.add(h1, h2)) this.#list(i, m, depth, ends);
  }

  #list(i: number, m: number, depth: number, ends: boolean): void {
    const p = this.#pos, path = this.#path;
    let key = 0;
    for (let k = 0; k <= depth; k++) key = key * 65536 + stepKey(path[2 * k]!, p.mb[path[2 * k + 1]!]!);
    this.#add(depth + 1, flagsOf(p, i, m, ends), key, path);
  }
}

const flagsOf = (p: Position, i: number, m: number, ends: boolean): number =>
  (ends ? ENDS : 0) | (crushOf(p.mb[m]!) >= 0 ? CRUSHES : 0) | (p.reachesGoal(i, m) ? WINS : 0);

/** A set of 64-bit hashes that empties in no time. */
class EndSet {
  #a = new Int32Array(8192);
  #b = new Int32Array(8192);
  #gen = new Int32Array(8192);
  #round = 0;
  #size = 0;

  clear(): void { this.#round++; this.#size = 0; }

  /** True if it was not there yet. */
  add(a: number, b: number): boolean {
    a |= 0; b |= 0;
    const mask = this.#a.length - 1;
    let k = a & mask;
    while (this.#gen[k] === this.#round) {
      if (this.#a[k] === a && this.#b[k] === b) return false;
      k = (k + 1) & mask;
    }
    this.#a[k] = a; this.#b[k] = b; this.#gen[k] = this.#round;
    if (++this.#size * 2 > mask) this.#grow();
    return true;
  }

  #grow(): void {
    const { length } = this.#a, was = [this.#a, this.#b, this.#gen] as const, round = this.#round;
    this.#a = new Int32Array(length * 2); this.#b = new Int32Array(length * 2); this.#gen = new Int32Array(length * 2);
    this.#round = 1; this.#size = 0;
    for (let k = 0; k < length; k++) if (was[2][k] === round) this.add(was[0][k]!, was[1][k]!);
  }
}
