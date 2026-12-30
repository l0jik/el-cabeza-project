/**
 * How good a position is for one side, as a single number. The terms and their
 * order are the original game's, so scores agree to the last bit; what is new is
 * how they are computed (see reach.ts) and that a position is only scored once.
 */
import { CABEZA, TURRITO } from '../core/pieces';
import { GRID, HOLE, MISSING, OFF } from '../core/grid';
import { DCOL, DROW } from '../core/directions';
import { POSES } from '../core/poses';
import type { Position } from '../core/position';
import { DARK } from '../core/position';
import { Reach } from './reach';

export interface Weights {
  /** Per row each block has advanced, and extra for a Turrito. */
  blockAdvance: number;
  turritoBonus: number;
  /** Per column of open corridor in front of the enemy Cabeza. */
  wall: number;
  centrality: number;
  /** Per safe square the Cabeza is short of three. */
  cabezaSafety: number;
  /** For a threat the side to move will have to answer. */
  threatBonus: number;
}

export const NEUTRAL: Weights = { blockAdvance: 0, turritoBonus: 0, wall: 0, centrality: 0, cabezaSafety: 0, threatBonus: 25 };

export const WIN = 1e6;
const ROUTE_STEP = 12, CABEZA_VALUE = 400, ATTACKED_COST = 3, HANGING = 20000, MOBILITY = 1.5;
const HOLE_STEPS_MAX = 6;
const RING = HOLE_STEPS_MAX + ATTACKED_COST + 2;
const FAR = 32767;

const STEPS = DROW.map((dr, i) => dr * 64 + DCOL[i]!);

/** Half-square resolution, margin included: a raised part may hang past the edge. */
const CENTRAL = 96;

const CACHE_BITS = 17;
const CACHE = 1 << CACHE_BITS;

export class Evaluator {
  readonly reach: Reach;
  readonly #pos: Position;
  readonly #weights: Weights;
  readonly #me: number;

  readonly #dist = new Int16Array(GRID);
  readonly #buckets = Array.from({ length: RING }, () => new Int32Array(GRID));
  readonly #counts = new Int32Array(RING);
  readonly #turnSteps: number;
  readonly #unreachable: number;
  readonly #central: Float64Array;
  readonly #cols: number[] = [];

  readonly #key1 = new Int32Array(CACHE);
  readonly #key2 = new Int32Array(CACHE);
  readonly #scores = new Float64Array(CACHE);
  /** Positions scored, and scores that came from the cache. */
  scored = 0;
  recalled = 0;

  constructor(pos: Position, me: number, weights: Weights = NEUTRAL) {
    this.#pos = pos;
    this.#me = me;
    this.#weights = weights;
    this.reach = new Reach(pos);
    const { rows, cols } = pos.rules;
    this.#turnSteps = Math.min(pos.budget, HOLE_STEPS_MAX);
    this.#unreachable = 2 * rows + 4;
    this.#central = new Float64Array(CENTRAL * CENTRAL);
    const rc = (rows - 1) / 2, cc = (cols - 1) / 2, most = Math.hypot(rc, cc);
    for (let r = 0; r < CENTRAL; r++) for (let c = 0; c < CENTRAL; c++) {
      this.#central[r * CENTRAL + c] = 1 - Math.hypot(r / 2 - 10 - rc, c / 2 - 10 - cc) / most;
    }
  }

  /** The score for `me`, with `mover` to play. */
  score(mover: number): number {
    // Lane 2 also carries whose move it is; a zero lane can only mean "empty".
    const { h1, h2 } = this.#pos, k2 = (h2 & ~1) | mover | 0, slot = (h1 ^ Math.imul(mover, 0x9e3779b1)) & (CACHE - 1);
    if (this.#key1[slot] === h1 && this.#key2[slot] === k2 && (h1 || k2)) { this.recalled++; return this.#scores[slot]!; }
    this.scored++;
    const s = this.evaluate(mover);
    this.#key1[slot] = h1;
    this.#key2[slot] = k2;
    this.#scores[slot] = s;
    return s;
  }

  evaluate(mover: number): number {
    const p = this.#pos, { reach } = this, me = this.#me, foe = 1 - me, w = this.#weights, { rules } = p;
    if (!p.cabezas[me]) return -WIN;
    if (!p.cabezas[foe]) return WIN;
    const stamp = ++reach.stamp, mobility = [0, 0];
    reach.threatened.fill(0);
    for (let side = 0; side < 2; side++) {
      reach.aimAt(1 - side);
      let n = 0;
      for (let i = 0; i < p.count; i++) {
        if (!p.alive[i] || p.owner[i] !== side) continue;
        n += p.type[i] === CABEZA ? this.#cabezaMoves(i) : reach.survey(i);
      }
      mobility[side] = n;
    }

    const route = [Infinity, Infinity], best = [-1, -1], hit = [0, 0];
    for (let i = 0; i < p.count; i++) {
      if (!p.alive[i] || p.type[i] !== CABEZA) continue;
      const side = p.owner[i]!, d = this.#route(p.cell[i]!, p.goalRow(side), reach.attacked[1 - side]!, stamp);
      if (best[side]! < 0) best[side] = i;
      if (d < route[side]!) { route[side] = d; best[side] = i; }
      if (reach.threatened[i]) hit[side]!++;
    }

    let score = (route[foe]! - route[me]!) * ROUTE_STEP;
    score += (p.cabezas[me]! - p.cabezas[foe]!) * CABEZA_VALUE;
    score += (mobility[me]! - mobility[foe]!) * MOBILITY;
    const hanging = (side: number) => (hit[side] === 0 ? 0 : hit[side]! >= p.cabezas[side]! ? HANGING : CABEZA_VALUE * 0.9);
    if (mover === foe) {
      score -= Math.max(hanging(me), this.#walksHome(foe, route[foe]!) ? HANGING : 0);
      if (hit[foe]) score += hit[foe]! >= 2 ? CABEZA_VALUE * 0.8 : w.threatBonus;
    } else {
      score += Math.max(hanging(foe), this.#walksHome(me, route[me]!) ? HANGING : 0);
      if (hit[me]) score -= hit[me]! >= 2 ? CABEZA_VALUE * 0.8 : w.threatBonus;
    }

    if (w.blockAdvance || w.turritoBonus) {
      for (let i = 0; i < p.count; i++) {
        if (!p.alive[i] || p.type[i] === CABEZA) continue;
        const row = (p.cell[i]! >> 6) - 10, advanced = p.owner[i] === DARK ? row : rules.rows - 1 - row;
        const rate = w.blockAdvance + (p.type[i] === TURRITO ? w.turritoBonus : 0);
        score += (p.owner[i] === me ? 1 : -1) * advanced * rate;
      }
    }
    if (w.wall) {
      const mine = this.#corridor(me, best[foe]!), theirs = this.#corridor(foe, best[me]!);
      score += (theirs - mine) * w.wall;
    }
    if (w.cabezaSafety) {
      score -= this.#cornered(best[me]!) * w.cabezaSafety;
      score += this.#cornered(best[foe]!) * w.cabezaSafety;
    }
    if (w.centrality) {
      let value = 0;
      for (let i = 0; i < p.count; i++) {
        if (!p.alive[i]) continue;
        const { w: pw, h: ph } = POSES[p.pose[i]!]!, cell = p.cell[i]!;
        value += (p.owner[i] === me ? 1 : -1) * this.#central[(2 * (cell >> 6) + ph - 1) * CENTRAL + 2 * (cell & 63) + pw - 1]!;
      }
      score += value * w.centrality;
    }
    return score;
  }

  #cabezaMoves(i: number): number {
    const p = this.#pos, s = p.sTop, start = p.moves(i, 99), n = (p.mTop - start) / 3;
    p.release(start, s);
    return n;
  }

  /**
   * Steps a Cabeza needs to walk home around everything standing in the way, with
   * squares the other side attacks counted dearer (a bucketed Dijkstra).
   */
  #route(from: number, goalRow: number, attacked: Int32Array | null, stamp: number): number {
    const p = this.#pos, { occ, terrain } = p, dist = this.#dist, buckets = this.#buckets, counts = this.#counts;
    const goal = goalRow + 10, closed = p.rules.laws.closedCorners, none = this.#unreachable;
    dist.fill(FAR);
    counts.fill(0);
    // The Cabeza itself does not stand in its own way.
    const own = occ[from]!;
    occ[from] = own & ~1;
    dist[from] = 0;
    buckets[0]![counts[0]!++] = from;
    let pending = 1, answer = none;
    search: for (let d = 0; pending > 0 && d < none; d++) {
      const slot = d % RING, bucket = buckets[slot]!;
      for (let k = 0; k < counts[slot]!; k++) {
        const at = bucket[k]!;
        pending--;
        if (dist[at] !== d) continue;
        if (at >> 6 === goal) { answer = d; break search; }
        for (let dir = 0; dir < 8; dir++) {
          const step = STEPS[dir]!, to = at + step, t = terrain[to]!;
          if (t & OFF) continue;
          if (closed && dir & 1 && occ[at + STEPS[dir - 1]!]! & occ[at + STEPS[(dir + 1) & 7]!]! & 1) continue;
          if (t === HOLE) {
            for (const far of p.holeExitsAt(to)) {
              const out = far - step;
              if (terrain[out] || occ[out]! & 1) continue;
              const nd = d + this.#turnSteps + (attacked && attacked[out] === stamp ? ATTACKED_COST : 0);
              if (nd < dist[out]!) { dist[out] = nd; const s = nd % RING; buckets[s]![counts[s]!++] = out; pending++; }
            }
            continue;
          }
          if (t & MISSING || occ[to]! & 1) continue;
          const nd = d + 1 + (attacked && attacked[to] === stamp ? ATTACKED_COST : 0);
          if (nd < dist[to]!) { dist[to] = nd; const s = nd % RING; buckets[s]![counts[s]!++] = to; pending++; }
        }
      }
      counts[slot] = 0;
    }
    occ[from] = own;
    return answer;
  }

  /** Could one of the side's Cabezas simply walk home with a full turn? */
  #walksHome(side: number, route: number): boolean {
    const p = this.#pos;
    if (route <= p.budget) return true;
    for (let i = 0; i < p.count; i++) {
      if (!p.alive[i] || p.type[i] !== CABEZA || p.owner[i] !== side) continue;
      if (Math.abs(p.goalRow(side) + 10 - (p.cell[i]! >> 6)) > p.budget) continue;
      if (this.#route(p.cell[i]!, p.goalRow(side), null, 0) <= p.budget) return true;
    }
    return false;
  }

  /** The widest gap `side`'s blocks leave between the enemy Cabeza and its goal. */
  #corridor(side: number, cabeza: number): number {
    const p = this.#pos, from = (p.cell[cabeza]! >> 6) - 10, goal = p.goalRow(1 - side), cols = this.#cols;
    const lo = Math.min(from, goal), hi = Math.max(from, goal);
    cols.length = 0;
    for (let i = 0; i < p.count; i++) {
      if (!p.alive[i] || p.owner[i] !== side || p.type[i] === CABEZA) continue;
      const { w, h } = POSES[p.pose[i]!]!, r = (p.cell[i]! >> 6) - 10 + (h - 1) / 2;
      if (r < lo || r > hi) continue;
      const c = (p.cell[i]! & 63) - 10 + (w - 1) / 2;
      let k = cols.length;
      while (k > 0 && cols[k - 1]! > c) { cols[k] = cols[k - 1]!; k--; }
      cols[k] = c;
    }
    let gap = 0, last = -1;
    for (const c of cols) { gap = Math.max(gap, c - last - 1); last = c; }
    return Math.max(gap, p.rules.cols - last - 1);
  }

  /** How many of three safe neighbouring squares a Cabeza is missing. */
  #cornered(i: number): number {
    const p = this.#pos, { occ, terrain } = p, cell = p.cell[i]!, foes = this.reach.attacked[1 - p.owner[i]!]!, { stamp } = this.reach;
    const closed = p.rules.laws.closedCorners;
    let safe = 0;
    for (let dir = 0; dir < 8; dir++) {
      const to = cell + STEPS[dir]!;
      if (terrain[to]! & (OFF | MISSING) || occ[to]! & 1 || foes[to] === stamp) continue;
      if (closed && dir & 1 && occ[cell + STEPS[dir - 1]!]! & occ[cell + STEPS[(dir + 1) & 7]!]! & 1) continue;
      safe++;
    }
    return Math.max(0, 3 - safe);
  }
}
