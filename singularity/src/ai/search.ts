/**
 * Choosing a turn: iterative deepening over whole turns with alpha-beta, a narrow
 * beam after the first look, killer and history ordering, and a tactical check of
 * the choice when time allowed only one turn of look-ahead.
 *
 * The decisions are the original game's. With the same time to spend it simply sees
 * further, because each position costs a fraction of what it did.
 */
import { CABEZA } from '../core/pieces';
import { cellAt } from '../core/grid';
import { moveKeyOf, Position, cellOf } from '../core/position';
import { poseId } from '../core/poses';
import type { Piece, Player, Ruleset } from '../core/types';
import { budgetAt } from '../core/types';
import { Evaluator, WIN } from './evaluate';
import type { LevelConfig } from './levels';
import { LEVELS, OPENING_TURNS } from './levels';
import { Tactics } from './tactics';
import { Turns } from './turns';

export type Place = Pick<Piece, 'row' | 'col' | 'w' | 'h' | 'z' | 'vox'>;

export interface Request {
  rules: Ruleset;
  pieces: readonly Piece[];
  player: Player;
  config: LevelConfig;
  /** Turns in the game so far, both sides' counted. */
  turnIndex: number;
  /** Turns in the whole game so far, for the Punto law. */
  gameTurn: number;
  /** Turns in a row in which this side moved a Cabeza, and each piece. */
  cabezaStreak: number;
  pieceStreaks: Readonly<Record<string, number>>;
  /** Where each piece stood at the start of this side's last few turns. */
  recentPlaces: Readonly<Record<string, readonly Place[]>>;
}

export interface Reply {
  /** What to play, step by step; null if there is no legal turn. */
  steps: { id: string; key: number }[] | null;
  depth: number;
  score: number;
  /** Positions scored, and how long it all took. */
  scored: number;
  ms: number;
}

interface Scored { t: number; score: number }

const FIRST_LOOK_FLOOR = LEVELS.easy.timeMs;

export function think(q: Request, now: () => number = () => performance.now(), random: () => number = Math.random): Reply {
  return new Search(q, now, random).run();
}

class Search {
  readonly #q: Request;
  readonly #c: LevelConfig;
  readonly #now: () => number;
  readonly #random: () => number;
  readonly #pos: Position;
  readonly #me: number;
  readonly #eval: Evaluator;
  readonly #turns: Turns;
  readonly #tactics: Tactics;
  readonly #killers: [number, number][] = [];
  readonly #history = new Map<number, number>();
  /** Ordering score of each listed turn. */
  #order = new Float64Array(4096);
  readonly #start: number;
  readonly #deadline: number;
  #timedOut = false;

  // Results of the last look at the root.
  #best = -1;
  #bestScore = 0;
  #settled = -1;
  #width = 0;
  #cutAt = 0;
  #rootScores: Scored[] | null = null;

  readonly #jitter: number;
  readonly #biased: boolean;
  readonly #backtrack: number;
  readonly #streaks: Float64Array;
  readonly #recent: (Set<number> | undefined)[];
  readonly #rootFirst: number;
  readonly #rootEnd: number;

  constructor(q: Request, now: () => number, random: () => number) {
    const c = q.config, { laws } = q.rules;
    this.#q = q;
    this.#c = c;
    this.#now = now;
    this.#random = random;
    this.#start = now();
    this.#deadline = this.#start + c.timeMs;
    this.#pos = new Position(q.rules, q.pieces);
    this.#me = q.player === 'dark' ? 0 : 1;
    this.#eval = new Evaluator(this.#pos, this.#me, c);
    this.#turns = new Turns(this.#pos);
    this.#tactics = new Tactics(this.#pos, this.#eval.reach, this.#turns, now);
    this.#jitter = c.jitter + (q.turnIndex < OPENING_TURNS ? c.openingJitter : 0);
    this.#backtrack = laws.splitMovement || laws.threeActions ? c.backtrackBias : 0;
    this.#biased = !!(c.twoStepBias || c.cabezaRepeatBias || c.pieceRepeatBias || this.#jitter || this.#backtrack);
    this.#streaks = Float64Array.from(this.#pos.ids, (id) => q.pieceStreaks[id] ?? 0);
    this.#recent = this.#pos.ids.map((id) => {
      const was = q.recentPlaces[id];
      return was && new Set(was.map((s) => (poseId(s.w, s.h, s.z, s.vox) << 12) | cellAt(s.row, s.col)));
    });
    // The root's turns never change, so they are listed once and keep their indices.
    this.#rootFirst = this.#turns.generate(this.#me, budgetAt(laws, q.gameTurn));
    this.#rootEnd = this.#turns.top;
  }

  run(): Reply {
    const c = this.#c, turns = this.#turns;
    let best = -1, reached = 0, oneTurn: Scored[] | null = null, oneTurnUntil = this.#deadline;
    if (this.#rootEnd > this.#rootFirst) {
      for (let depth = 1; depth <= c.maxDepth; depth++) {
        // The first look is always taken, however late: there must be a move to play.
        if (depth > 1 && this.#now() > this.#deadline) break;
        const from = this.#now();
        this.#root(depth, best);
        if (this.#timedOut && depth > 1) {
          if (this.#settled >= 0) best = this.#settled;
          break;
        }
        if (this.#best >= 0) best = this.#best;
        if (depth === 1) {
          oneTurn = this.#rootScores;
          if (this.#cutAt) oneTurnUntil = this.#cutAt;
        }
        reached = depth;
        if (Math.abs(this.#bestScore) >= WIN) break;
        // Don't start a depth that has no chance of finishing.
        const at = this.#now(), took = at - from, left = this.#deadline - at;
        if (depth > 1 && took > 1.25 * left) break;
        if (depth === 1 && this.#width) {
          const kept = c.beam ? Math.min(this.#width, c.beam * 3) : this.#width;
          if (0.35 * kept * took > left) break;
        }
        if (this.#cutAt) break;
      }
      if (reached === 1 && oneTurn) best = this.#check(oneTurn, oneTurnUntil);
    }
    const steps = best < 0 ? null : Array.from({ length: turns.count(best) }, (_, k) => ({
      id: this.#pos.ids[turns.slot(best, k)]!, key: moveKeyOf(this.#pos.mb[turns.move(best, k)]!),
    }));
    return { steps, depth: reached, score: this.#bestScore, scored: this.#eval.scored, ms: this.#now() - this.#start };
  }

  #room(): void {
    if (this.#order.length >= this.#turns.top) return;
    const bigger = new Float64Array(this.#turns.info.length);
    bigger.set(this.#order);
    this.#order = bigger;
  }

  /** The position after turn t, scored for us. */
  #after(t: number, side: number): number {
    this.#turns.play(t);
    const s = this.#eval.score(1 - side);
    this.#turns.takeBack(t);
    return s;
  }

  // ------------------------------------------------------------------ inner nodes

  #node(side: number, depth: number, alpha: number, beta: number, ply: number): number {
    if (this.#now() > this.#deadline) { this.#timedOut = true; return this.#eval.score(side); }
    const turns = this.#turns, mark = turns.mark(), first = turns.generate(side), end = turns.top;
    const most = side === this.#me, sign = most ? 1 : -1;
    // Whoever cannot move has lost.
    if (end === first) { turns.release(mark); return -sign * (WIN + depth); }
    for (let t = first; t < end; t++) if (turns.ends(t)) { turns.release(mark); return sign * (WIN + depth); }
    this.#room();
    for (let t = first; t < end; t++) this.#order[t] = this.#after(t, side);
    const score = depth === 1 ? this.#leaf(first, end, sign, alpha, beta, ply) : this.#beam(side, first, end, depth, alpha, beta, ply);
    turns.release(mark);
    return score;
  }

  /** Last ply: the ordering scores are the answer; only the killers and the best turn can matter. */
  #leaf(first: number, end: number, sign: number, alpha: number, beta: number, ply: number): number {
    const { keys } = this.#turns, order = this.#order, killers = this.#killers[ply], hist = this.#history;
    let best = -1, k1 = -1, k2 = -1;
    for (let t = first; t < end; t++) {
      const key = keys[t]!;
      if (killers && (key === killers[0] || key === killers[1])) { if (k1 < 0) k1 = t; else k2 = t; continue; }
      if (best < 0) { best = t; continue; }
      const d = (order[t]! - order[best]!) * sign;
      if (d > 0 || (d === 0 && (hist.get(key) ?? 0) > (hist.get(keys[best]!) ?? 0))) best = t;
    }
    if (k2 >= 0 && (hist.get(keys[k2]!) ?? 0) > (hist.get(keys[k1]!) ?? 0)) { const t = k1; k1 = k2; k2 = t; }
    let score = -Infinity * sign;
    for (const t of [k1, k2, best]) {
      if (t < 0) continue;
      const s = order[t]!;
      if (sign > 0) { score = Math.max(score, s); alpha = Math.max(alpha, score); }
      else { score = Math.min(score, s); beta = Math.min(beta, score); }
      if (beta <= alpha) { this.#cut(ply, keys[t]!, 1); break; }
    }
    return score;
  }

  #beam(side: number, first: number, end: number, depth: number, alpha: number, beta: number, ply: number): number {
    const { keys } = this.#turns, most = side === this.#me, { beam } = this.#c;
    const list = this.#sorted(first, end, most, ply, 0);
    const n = beam ? Math.min(beam, list.length) : list.length;
    let best = most ? -Infinity : Infinity;
    for (let k = 0; k < n; k++) {
      const t = list[k]!;
      this.#turns.play(t);
      const s = this.#node(1 - side, depth - 1, alpha, beta, ply + 1);
      this.#turns.takeBack(t);
      if (most) { best = Math.max(best, s); alpha = Math.max(alpha, best); }
      else { best = Math.min(best, s); beta = Math.min(beta, best); }
      if (beta <= alpha) { this.#cut(ply, keys[t]!, depth); break; }
      if (this.#timedOut) break;
    }
    return best;
  }

  /** Best first: last depth's choice, then turns that caused cut-offs here, then by score. */
  #sorted(first: number, end: number, most: boolean, ply: number, previous: number): number[] {
    const { keys } = this.#turns, order = this.#order, killers = this.#killers[ply], hist = this.#history;
    const list = Array.from({ length: end - first }, (_, k) => first + k);
    const rank = (key: number) => (key === previous ? 0 : killers && (key === killers[0] || key === killers[1]) ? 1 : 2);
    return list.sort((a, b) => {
      const ka = keys[a]!, kb = keys[b]!, ra = rank(ka), rb = rank(kb);
      if (ra !== rb) return ra - rb;
      if (ra === 2) {
        const d = most ? order[b]! - order[a]! : order[a]! - order[b]!;
        if (d) return d || 0;
      }
      return (hist.get(kb) ?? 0) - (hist.get(ka) ?? 0);
    });
  }

  #cut(ply: number, key: number, depth: number): void {
    const k = (this.#killers[ply] ??= [0, 0]);
    if (k[0] !== key) { k[1] = k[0]; k[0] = key; }
    this.#history.set(key, (this.#history.get(key) ?? 0) + depth * depth);
  }

  // ------------------------------------------------------------------------- root

  #root(depth: number, previous: number): void {
    const turns = this.#turns, c = this.#c, first = this.#rootFirst, end = this.#rootEnd, n = end - first;
    this.#timedOut = false;
    this.#best = this.#settled = -1;
    this.#cutAt = 0;
    this.#width = n;
    this.#rootScores = null;
    for (let t = first; t < end; t++) if (turns.ends(t)) {
      this.#best = t;
      this.#bestScore = WIN + depth;
      this.#rootScores = [{ t, score: this.#bestScore }];
      return;
    }
    this.#room();
    const all = depth === 1 ? this.#firstLook() : true;
    if (depth > 1) for (let t = first; t < end; t++) this.#order[t] = this.#after(t, this.#me);
    const list = this.#sorted(first, end, true, 0, previous < 0 ? 0 : turns.keys[previous]!);
    if (c.beam && depth >= 2 && list.length > c.beam * 3) list.length = c.beam * 3;
    this.#width = list.length;

    const scores: Scored[] | null = depth === 1 && c.verifyReplies ? [] : null;
    const { reach } = this.#eval, inDanger = this.#biased && reach.inDanger(this.#me);
    let alpha = -Infinity, best = -Infinity, bestSafe: boolean | null = null, settled = -Infinity, firstSettled = false;
    for (const t of list) {
      if (!all && this.#order[t] === -Infinity) { scores?.push({ t, score: -Infinity }); continue; }
      turns.play(t);
      let score = depth === 1 ? this.#order[t]! : this.#node(1 - this.#me, depth - 1, alpha, Infinity, 1);
      if (this.#biased) score = this.#bias(t, score, inDanger);
      scores?.push({ t, score });
      if (!this.#timedOut) {
        if (score > settled) { settled = score; this.#settled = t; }
        if (t === previous) firstSettled = true;
      }
      const tied = score === best && this.#best >= 0, safe = tied && !reach.inDanger(this.#me);
      turns.takeBack(t);
      if (tied && bestSafe === null) {
        turns.play(this.#best);
        bestSafe = !reach.inDanger(this.#me);
        turns.takeBack(this.#best);
      }
      if (score > best) { best = score; this.#best = t; bestSafe = null; }
      else if (tied && safe && !bestSafe) { this.#best = t; bestSafe = true; }
      alpha = Math.max(alpha, best);
      if (this.#timedOut) break;
    }
    this.#bestScore = best;
    this.#rootScores = scores;
    if (!firstSettled) this.#settled = -1;
  }

  /** Scores the root's turns, a few of every piece at a time, for as long as there is time. */
  #firstLook(): boolean {
    const turns = this.#turns, c = this.#c, queues = new Map<number, number[]>(), n = this.#rootEnd - this.#rootFirst;
    for (let t = this.#rootFirst; t < this.#rootEnd; t++) {
      const slot = turns.slot(t, 0), queue = queues.get(slot);
      if (queue) queue.push(t); else queues.set(slot, [t]);
    }
    const from = this.#now();
    let until = c.oneTurnScoreMs ? Math.max(from + c.oneTurnScoreMs, this.#start + FIRST_LOOK_FLOOR) : 0;
    let done = 0, out = false;
    for (let round = 0; done < n; round++) for (const queue of queues.values()) {
      if (round >= queue.length) continue;
      if (!out && done > 0 && (done & 31) === 0) {
        const at = this.#now();
        if (at > this.#deadline) out = true;
        else if (until && at >= until) {
          until = 0;
          if (at + ((n - done) * (at - from)) / done > this.#deadline) { out = true; this.#cutAt = at; }
        }
      }
      const t = queue[round]!;
      this.#order[t] = out ? -Infinity : this.#after(t, this.#me);
      done++;
    }
    return !out;
  }

  /** Nudges between near-equal turns, so play is varied and no piece is worked to death. */
  #bias(t: number, score: number, wasInDanger: boolean): number {
    const c = this.#c, turns = this.#turns, p = this.#pos, n = turns.count(t);
    const moved: number[] = [];
    let cabeza = false;
    for (let k = 0; k < n; k++) {
      const i = turns.slot(t, k);
      if (!moved.includes(i)) moved.push(i);
      if (p.type[i] === CABEZA) cabeza = true;
    }
    if (n === 2 && c.twoStepBias && !(wasInDanger && !this.#eval.reach.inDanger(this.#me))) score -= c.twoStepBias;
    if (cabeza) score -= c.cabezaRepeatBias * this.#q.cabezaStreak;
    if (c.pieceRepeatBias) for (const i of moved) if (p.type[i] !== CABEZA) score -= c.pieceRepeatBias * this.#streaks[i]!;
    if (this.#backtrack) for (const i of moved) if (this.#recent[i]?.has((p.pose[i]! << 12) | p.cell[i]!)) score -= this.#backtrack;
    if (this.#jitter > 0 && Math.abs(score) < WIN) score += (this.#random() * 2 - 1) * this.#jitter;
    return score;
  }

  // ------------------------------------------------------ checking a one-turn choice

  #check(scores: Scored[], until: number): number {
    const c = this.#c, turns = this.#turns, tactics = this.#tactics, me = this.#me, foe = 1 - me;
    scores.sort((a, b) => b.score - a.score || 0);
    if (turns.ends(scores[0]!.t)) return scores[0]!.t;
    if (c.forcedCrush) {
      let tried = 0;
      for (const { t } of scores) {
        if (tried >= 30 || this.#now() > until) break;
        turns.play(t);
        const forced = this.#eval.reach.inDanger(foe) && (tried++, tactics.forced(me));
        turns.takeBack(t);
        if (forced) return t;
      }
    }
    const at = this.#now(), stopAt = Math.max(until, at) + c.verifyGraceMs, netStop = Math.max(until, at) + c.netGraceMs;
    const lines: number[][] = [], standing = tactics.endingLine(foe);
    if (standing) lines.push(standing.region);
    let firstSafe = -1, looks = 0;
    const netted = new Set<number>();
    for (let k = 0; k < scores.length; k++) {
      if (k >= 3 && this.#now() > (firstSafe >= 0 ? netStop : stopAt)) break;
      const { t } = scores[k]!;
      if (lines.some((region) => !tactics.touches(t, region))) continue;
      const square = this.#cabezaAfter(t);
      if (netted.has(square)) continue;
      turns.play(t);
      const line = tactics.endingLine(foe);
      const net = !line && c.netGuard && looks < c.netMax && this.#now() < netStop && (looks++, tactics.opponentNet(me, netStop) === true);
      turns.takeBack(t);
      if (line) { if (!tactics.touches(t, line.region)) lines.push(line.region); continue; }
      if (!net) return t;
      netted.add(square);
      if (firstSafe < 0) firstSafe = t;
    }
    return firstSafe >= 0 ? firstSafe : scores[0]!.t;
  }

  #cabezaAfter(t: number): number {
    const p = this.#pos, turns = this.#turns;
    for (let k = turns.count(t) - 1; k >= 0; k--) if (p.type[turns.slot(t, k)] === CABEZA) return cellOf(p.mb[turns.move(t, k) + 1]!);
    for (let i = 0; i < p.count; i++) if (p.alive[i] && p.type[i] === CABEZA && p.owner[i] === this.#me) return p.cell[i]!;
    return -1;
  }
}
