/**
 * Exact short-range questions: can a side finish the game this turn, is there a
 * threat nobody can answer? Used to check a choice the search only looked at one
 * turn deep, and by the live game to point out danger.
 *
 * `region` lists are flat boxes: row, column, width, height, ...
 */
import { CABEZA } from '../core/pieces';
import { cellAt } from '../core/grid';
import { POSES } from '../core/poses';
import type { Position } from '../core/position';
import { STRIDE, cellOf, crushOf, moveCostOf, moveKeyOf, poseOf, shoveCountOf, teleportsOf } from '../core/position';
import type { Reach } from './reach';
import { boxDistance, canDrop, spanOf } from './reach';
import type { Turns } from './turns';

export interface Line {
  /** Slot and move key of each step, in order. */
  steps: { slot: number; key: number }[];
  /** Every square the line needs, as boxes. */
  region: number[];
}

const box = (out: number[], pose: number, cell: number): void => {
  const p = POSES[pose]!;
  out.push(cell >> 6, cell & 63, p.w, p.h);
};

const near = (a: readonly number[], i: number, b: readonly number[], j: number): boolean =>
  a[i]! <= b[j]! + b[j + 3]! && b[j]! <= a[i]! + a[i + 3]! && a[i + 1]! <= b[j + 1]! + b[j + 2]! && b[j + 1]! <= a[i + 1]! + a[i + 2]!;

const anyNear = (a: readonly number[], b: readonly number[]): boolean => {
  for (let i = 0; i < a.length; i += 4) for (let j = 0; j < b.length; j += 4) if (near(a, i, b, j)) return true;
  return false;
};

const ANSWERS_KEPT = 8;

export class Tactics {
  readonly #pos: Position;
  readonly #reach: Reach;
  readonly #turns: Turns;
  readonly #now: () => number;
  readonly #holes: readonly number[];

  constructor(pos: Position, reach: Reach, turns: Turns, now: () => number) {
    this.#pos = pos;
    this.#reach = reach;
    this.#turns = turns;
    this.#now = now;
    const { laws, blackHoles } = pos.rules;
    this.#holes = laws.blackHoleSquares && blackHoles.length >= 2 ? blackHoles.map((h) => cellAt(h.row, h.col)) : [];
  }

  /** A turn with which `side` wins at once, or null. */
  endingLine(side: number): Line | null {
    const p = this.#pos, foe = 1 - side, holes = this.#holes.length > 0, goal = p.goalRow(side) + 10;
    if (!p.cabezas[foe]) return null;
    let maxSpan = 1;
    for (let i = 0; i < p.count; i++) if (p.alive[i] && p.owner[i] === side && p.type[i] !== CABEZA) maxSpan = Math.max(maxSpan, spanOf(p.pose[i]!));
    const slack = p.rules.laws.shoving ? 1 : 0;
    const seen = new Set<string>(), moved: number[] = [], line: Line = { steps: [], region: [] };
    let c1 = 0, c2 = 0;

    const matters = (i: number, left: number, aims: readonly number[], direct: number): boolean => {
      const pose = p.pose[i]!, cell = p.cell[i]!;
      if (p.type[i] === CABEZA) {
        if (Math.abs(goal - (cell >> 6)) <= left) return true;
        return aims.some((a) => boxDistance(pose, cell, a) <= left * maxSpan + 1);
      }
      const span = spanOf(pose);
      for (let k = 0; k < aims.length; k++) {
        const d = boxDistance(pose, cell, aims[k]!);
        if ((k < direct || canDrop(pose)) && d <= left * span + slack) return true;
        if (d <= left * maxSpan + 1) return true;
      }
      // A block in our own Cabeza's way home may have to step aside.
      for (let j = 0; j < p.count; j++) {
        if (!p.alive[j] || p.type[j] !== CABEZA || p.owner[j] !== side) continue;
        if (Math.abs(goal - (p.cell[j]! >> 6)) <= left && boxDistance(pose, cell, p.cell[j]!) <= left + 1) return true;
      }
      return false;
    };

    const walk = (used: number): boolean => {
      const left = p.budget - used;
      if (left <= 0) return false;
      const aims: number[] = [];
      for (let j = 0; j < p.count; j++) if (p.alive[j] && p.type[j] === CABEZA && p.owner[j] === foe) aims.push(p.cell[j]!);
      const direct = aims.length;
      if (holes) for (let k = 0; k < direct; k++) this.#reach.holesInto(aims[k]!, aims);
      for (let i = 0; i < p.count; i++) {
        if (!p.alive[i] || p.owner[i] !== side) continue;
        const fresh = !moved.includes(i);
        if (fresh && moved.length >= p.piecesPerTurn) continue;
        if (!matters(i, left, aims, direct)) continue;
        const sMark = p.sTop, start = p.moves(i, left), end = p.mTop;
        for (let m = start; m < end; m += STRIDE) {
          const a = p.mb[m]!, key = moveKeyOf(a), crush = crushOf(a), cost = moveCostOf(a);
          if (p.ends(i, m)) {
            this.#step(line, i, m, key);
            p.release(start, sMark);
            return true;
          }
          if (left - cost < 1 || teleportsOf(a)) continue;
          const wasSteps = line.steps.length, wasRegion = line.region.length;
          this.#step(line, i, m, key);
          let x1 = 0, x2 = 0;
          if (crush >= 0) { p.mix(crush, p.pose[crush]!, p.cell[crush]!); x1 = p.x1; x2 = p.x2; }
          p.make(i, m);
          c1 ^= x1; c2 ^= x2;
          if (fresh) moved.push(i);
          const state = `${p.h1 ^ c1},${p.h2 ^ c2},${used + cost},${moved.length > 1 ? [...moved].sort((x, y) => x - y).join('.') : i}`;
          let hit = false;
          if (!seen.has(state)) {
            seen.add(state);
            hit = walk(used + cost);
          }
          if (fresh) moved.pop();
          c1 ^= x1; c2 ^= x2;
          p.unmake(i, m);
          if (hit) { p.release(start, sMark); return true; }
          line.steps.length = wasSteps;
          line.region.length = wasRegion;
        }
        p.release(start, sMark);
      }
      return false;
    };
    return walk(0) ? line : null;
  }

  #step(line: Line, i: number, m: number, key: number): void {
    const p = this.#pos, b = p.mb[m + 1]!, n = shoveCountOf(p.mb[m]!), first = p.mb[m + 2]!;
    line.steps.push({ slot: i, key });
    box(line.region, p.pose[i]!, p.cell[i]!);
    box(line.region, poseOf(b), cellOf(b));
    for (let k = first; k < first + n; k++) {
      const j = p.sb[k]! & 255;
      box(line.region, p.pose[j]!, p.cell[j]!);
      box(line.region, p.pose[j]!, (p.sb[k]! >> 8) & 4095);
    }
  }

  /** Every square a listed turn leaves or lands on, before it is played. */
  #boxes(t: number, out: number[] = []): number[] {
    const p = this.#pos, turns = this.#turns, at = new Map<number, number>();
    for (let k = 0; k < turns.count(t); k++) {
      const i = turns.slot(t, k), m = turns.move(t, k), b = p.mb[m + 1]!;
      const before = at.get(i) ?? ((p.pose[i]! << 12) | p.cell[i]!);
      box(out, before >> 12, before & 4095);
      box(out, poseOf(b), cellOf(b));
      at.set(i, b);
      const n = shoveCountOf(p.mb[m]!), first = p.mb[m + 2]!;
      for (let s = first; s < first + n; s++) {
        const j = p.sb[s]! & 255, was = at.get(j), pose = was === undefined ? p.pose[j]! : was >> 12;
        box(out, p.pose[j]!, p.cell[j]!);
        box(out, p.pose[j]!, (p.sb[s]! >> 8) & 4095);
        if (was !== undefined) { box(out, was >> 12, was & 4095); box(out, pose, (p.sb[s]! >> 8) & 4095); }
      }
    }
    return out;
  }

  touches(t: number, region: readonly number[]): boolean { return anyNear(this.#boxes(t), region); }

  /** Has the opponent a turn after which `me` is lost whatever it plays? null: out of time. */
  opponentNet(me: number, stopAt: number): boolean | null {
    const p = this.#pos, turns = this.#turns, foe = 1 - me, holes = this.#holes.length > 0;
    if (!p.cabezas[me]) return true;
    const pts = p.budget, goal = p.goalRow(foe) + 10;
    const mine: number[] = [];
    let walkers = false, close = false;
    for (let i = 0; i < p.count; i++) if (p.alive[i] && p.type[i] === CABEZA) {
      if (p.owner[i] === me) mine.push(p.cell[i]!);
      else if (Math.abs(goal - (p.cell[i]! >> 6)) <= 2 * pts || this.#holes.some((h) => boxDistance(p.pose[i]!, p.cell[i]!, h) <= pts)) walkers = true;
    }
    for (let i = 0; i < p.count && !close; i++) {
      if (!p.alive[i] || p.owner[i] !== foe || p.type[i] === CABEZA) continue;
      const pose = p.pose[i]!, reach = pts * spanOf(pose);
      close = (holes && canDrop(pose)) || mine.some((c) => boxDistance(pose, p.cell[i]!, c) <= 2 * reach + 1);
    }
    if (!walkers && !close) return false;

    const mark = turns.mark(), first = turns.generate(foe);
    // Look at the replies nearest our Cabeza first.
    const order = Array.from({ length: turns.top - first }, (_, k) => {
      const t = first + k;
      let d = Infinity;
      if (walkers) for (let q = 0; q < turns.count(t); q++) {
        if (p.type[turns.slot(t, q)] === CABEZA && Math.abs(goal - (cellOf(p.mb[turns.move(t, q) + 1]!) >> 6)) <= pts) d = -1;
      }
      if (d === Infinity) {
        const b = this.#boxes(t);
        for (let j = 0; j < b.length; j += 4) for (const c of mine) d = Math.min(d, gap(b, j, c >> 6, c & 63, 1, 1));
      }
      return { t, d };
    }).sort((a, b) => a.d - b.d);

    const answers: number[][] = [];
    let result: boolean | null = false;
    for (const { t } of order) {
      if (this.#now() > stopAt) { result = null; break; }
      if (turns.ends(t)) { result = true; break; }
      const boxes = this.#boxes(t);
      let movesCabeza = false;
      for (let q = 0; q < turns.count(t); q++) {
        const m = turns.move(t, q), from = p.mb[m + 2]!, n = shoveCountOf(p.mb[m]!);
        for (let s = from; s < from + n; s++) { const j = p.sb[s]! & 255; if (p.type[j] === CABEZA && p.owner[j] === me) movesCabeza = true; }
      }
      turns.play(t);
      let threatened = false;
      if (movesCabeza) threatened = this.#reach.inDanger(me);
      else {
        this.#reach.aimAt(me);
        for (let i = 0; i < p.count && !threatened; i++) {
          if (!p.alive[i] || p.owner[i] !== foe || p.type[i] === CABEZA) continue;
          const pose = p.pose[i]!, cell = p.cell[i]!, span = spanOf(pose), reach = pts * span, { w, h } = POSES[pose]!;
          if (!(holes && canDrop(pose)) && !mine.some((c) => boxDistance(pose, cell, c) <= reach + 1)) continue;
          let touched = false;
          for (let j = 0; j < boxes.length && !touched; j += 4) touched = gap(boxes, j, cell >> 6, cell & 63, w, h) <= reach + span + 1;
          if (touched) threatened = this.#reach.crushes(i);
        }
      }
      if (!threatened && walkers) {
        for (let i = 0; i < p.count; i++) {
          if (!p.alive[i] || p.type[i] !== CABEZA || p.owner[i] !== foe) continue;
          const r = p.cell[i]! >> 6, c = p.cell[i]! & 63;
          if (Math.abs(goal - r) > pts) continue;
          if (!anyNear(boxes, [Math.min(r, goal), c - pts, 2 * pts + 1, Math.abs(goal - r) + 1])) continue;
          if (this.endingLine(foe)) { threatened = true; break; }
        }
      }
      const netted = threatened && !this.hasAnswer(me, stopAt, answers);
      turns.takeBack(t);
      if (netted) { result = true; break; }
    }
    turns.release(mark);
    return result;
  }

  /** Can `me`, to move, still hold the position for a turn? `answers` remembers what has worked. */
  hasAnswer(me: number, stopAt: number, answers: number[][] = []): boolean {
    const p = this.#pos, turns = this.#turns, foe = 1 - me;
    for (let i = 0; i < answers.length; i++) {
      if (!this.#holds(me, answers[i]!)) continue;
      if (i) answers.unshift(answers.splice(i, 1)[0]!);
      return true;
    }
    if (this.endingLine(me)) return true;
    const remember = (steps: number[]) => { answers.unshift(steps); if (answers.length > ANSWERS_KEPT) answers.pop(); };

    // Stepping the Cabeza aside is the usual answer.
    for (let i = 0; i < p.count; i++) {
      if (!p.alive[i] || p.type[i] !== CABEZA || p.owner[i] !== me) continue;
      const tried = new Set<number>(), path: number[] = [];
      const walk = (left: number): boolean => {
        const s = p.sTop, start = p.moves(i, left), end = p.mTop;
        let found = false;
        for (let m = start; m < end && !found; m += STRIDE) {
          const a = p.mb[m]!;
          if (crushOf(a) >= 0) continue;
          if (p.reachesGoal(i, m)) { found = true; break; }
          p.make(i, m);
          path.push(i, moveKeyOf(a));
          if (!tried.has(p.cell[i]!)) {
            tried.add(p.cell[i]!);
            if (!this.#reach.inDanger(me) && !this.endingLine(foe)) { found = true; remember(path.slice()); }
          }
          if (!found && left > 1 && !teleportsOf(a)) found = walk(left - 1);
          path.length -= 2;
          p.unmake(i, m);
        }
        p.release(start, s);
        return found;
      };
      if (walk(p.budget)) return true;
    }

    const threat = this.endingLine(foe);
    if (!threat) return true;
    const lines = [threat.region], mark = turns.mark(), first = turns.generate(me), last = turns.top;
    let answered = false;
    for (let t = first; t < last && !answered; t++) {
      if (this.#now() > stopAt || turns.ends(t)) { answered = true; break; }
      const boxes = this.#boxes(t);
      // A turn that leaves a known line alone does not stop it.
      if (lines.some((region) => !anyNear(boxes, region))) continue;
      turns.play(t);
      const danger = this.#reach.inDanger(me), line = danger ? null : this.endingLine(foe);
      turns.takeBack(t);
      if (!line && !danger) {
        const steps: number[] = [];
        for (let k = 0; k < turns.count(t); k++) steps.push(turns.slot(t, k), moveKeyOf(p.mb[turns.move(t, k)]!));
        remember(steps);
        answered = true;
      } else if (line && !anyNear(boxes, line.region)) lines.push(line.region);
    }
    turns.release(mark);
    return answered;
  }

  /** Does an answer that worked elsewhere work here too? */
  #holds(me: number, steps: readonly number[]): boolean {
    const p = this.#pos, mark = p.mTop, sMark = p.sTop, played: number[] = [], moved: number[] = [];
    let used = 0, ok = true, won = false;
    for (let k = 0; k < steps.length && ok && !won; k += 2) {
      const i = steps[k]!, left = p.budget - used;
      if (!p.alive[i] || left <= 0 || (!moved.includes(i) && moved.length >= p.piecesPerTurn)) { ok = false; break; }
      const start = p.moves(i, left);
      let m = start;
      while (m < p.mTop && moveKeyOf(p.mb[m]!) !== steps[k + 1]) m += STRIDE;
      if (m >= p.mTop || (teleportsOf(p.mb[m]!) && k < steps.length - 2)) { ok = false; break; }
      won = p.ends(i, m);
      used += moveCostOf(p.mb[m]!);
      p.make(i, m);
      played.push(i, m);
      if (!moved.includes(i)) moved.push(i);
    }
    const holds = ok && (won || (!this.#reach.inDanger(me) && !this.endingLine(1 - me)));
    for (let k = played.length - 2; k >= 0; k -= 2) p.unmake(played[k]!, played[k + 1]!);
    p.release(mark, sMark);
    return holds;
  }

  /** After this position, with `side` just moved, is the enemy Cabeza lost whatever it replies? */
  forced(side: number): boolean {
    const p = this.#pos, turns = this.#turns, foe = 1 - side;
    const mark = turns.mark(), first = turns.generate(foe), last = turns.top;
    const movesCabeza = (t: number) => { for (let k = 0; k < turns.count(t); k++) if (p.type[turns.slot(t, k)] === CABEZA) return true; return false; };
    let forced = last > first;
    // Cabeza moves refute most threats, so they go first.
    for (let pass = 0; pass < 2 && forced; pass++) {
      for (let t = first; t < last && forced; t++) {
        if (movesCabeza(t) !== (pass === 0)) continue;
        if (turns.ends(t)) { forced = false; break; }
        turns.play(t);
        forced = this.#reach.inDanger(foe);
        turns.takeBack(t);
      }
    }
    turns.release(mark);
    return forced;
  }
}

const gap = (b: readonly number[], j: number, r: number, c: number, w: number, h: number): number =>
  Math.max(0, b[j]! - (r + h - 1), r - (b[j]! + b[j + 3]! - 1), b[j + 1]! - (c + w - 1), c - (b[j + 1]! + b[j + 2]! - 1));
