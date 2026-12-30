/**
 * One game from Begin to the last move: whose turn it is, what is left of it, what
 * has happened and how to take it back. Knows nothing about drawing, sound or time.
 *
 * Every step keeps the whole board from before it, so undo, replays and "carry this
 * game to another world" are lookups, not reconstructions.
 */
import { keyName, keyFromName } from '../core/directions';
import { colOf, rowOf } from '../core/grid';
import {
  Position, STRIDE, cellOf, crushOf, moveCostOf, moveKeyOf, poseOf, shoveCountOf, teleportsOf,
} from '../core/position';
import type { Piece, Player, Ruleset } from '../core/types';
import { budgetAt, goalRow, opponentOf, piecesPerTurn, turnBudget } from '../core/types';

export interface Push { id: string; row: number; col: number; through: boolean }

/** One legal single move, spelled out for people and pixels. */
export interface Move {
  id: string;
  key: number;
  cost: number;
  from: Piece;
  /** Where the piece ends up (past the far hole, if it drops through one). */
  to: Piece;
  /** The Cabeza it crushes. */
  crushes: string | null;
  pushes: readonly Push[];
  /** It drops into a black hole, which also ends the turn. */
  teleports: boolean;
}

export interface Step extends Move { before: readonly Piece[]; after: readonly Piece[] }

export interface Turn {
  player: Player;
  start: readonly Piece[];
  steps: readonly Step[];
  /** Why it finished: nothing left to do, by choice, or there was no legal move at all. */
  end: 'spent' | 'chosen' | 'passed' | 'won' | 'abandoned';
}

export type WinReason = 'crush' | 'goal';
export type Status =
  | { kind: 'playing' }
  | { kind: 'won'; winner: Player; reason: WinReason }
  | { kind: 'ended' }
  /** Neither side can move. */
  | { kind: 'stuck' };

export interface MatchSetup { rules: Ruleset; pieces: readonly Piece[]; first: Player }

export interface Played {
  step: Step;
  /** The board now stands as it did earlier this turn, so the points since then came back. */
  refunded: boolean;
  turnOver: boolean;
  /** Points that no legal move could use when the turn finished by itself. */
  unused: number;
}

/** Everything the computer opponent likes to know about its own recent play. */
export interface Habits {
  /** Turns in the game so far, by both sides: what the original counted its opening in. */
  turnIndex: number;
  cabezaStreak: number;
  pieceStreaks: Record<string, number>;
  recentPlaces: Record<string, Piece[]>;
}

/** A turn, or the last step of one, as an undo took it away. No end: it was still going. */
interface Undone { steps: { id: string; key: number }[]; end: Turn['end'] | null }

const PLAYING: Status = { kind: 'playing' };

export class Match {
  readonly rules: Ruleset;
  readonly first: Player;
  readonly opening: readonly Piece[];
  pieces: readonly Piece[];
  player: Player;
  status: Status = PLAYING;
  turns: Turn[] = [];
  /** Steps of the turn in progress. */
  steps: Step[] = [];
  /** What the last undo took away, newest last, for redo. */
  #redo: Undone[] = [];
  #turnStart: readonly Piece[];
  #position: Position | null = null;

  constructor(setup: MatchSetup) {
    this.rules = setup.rules;
    this.first = this.player = setup.first;
    this.opening = this.pieces = this.#turnStart = setup.pieces;
  }

  // -------------------------------------------------------------- questions

  get budget(): number { return budgetAt(this.rules.laws, this.turns.length); }
  get spent(): number { return this.steps.reduce((n, s) => n + s.cost, 0); }
  get left(): number { return this.budget - this.spent; }
  get playing(): boolean { return this.status.kind === 'playing'; }
  get turnStart(): readonly Piece[] { return this.#turnStart; }

  piece(id: string): Piece | undefined { return this.pieces.find((p) => p.id === id); }

  /** The board as the rules see it (rebuilt only when it changes). */
  get position(): Position { return (this.#position ??= new Position(this.rules, this.pieces)); }

  /** Distinct pieces moved this turn, in order. */
  get movedIds(): string[] { return [...new Set(this.steps.map((s) => s.id))]; }

  /** May this piece act now, given what else has moved this turn? Nothing may after a black hole. */
  mayUse(id: string): boolean {
    const p = this.piece(id);
    if (!this.playing || !p || p.owner !== this.player || this.left <= 0 || this.steps.at(-1)?.teleports) return false;
    const moved = this.movedIds;
    return moved.length === 0 || moved.includes(id) || moved.length < piecesPerTurn(this.rules.laws);
  }

  /** The piece's legal moves with `left` points (this turn's remainder by default). */
  moves(id: string, left = this.left): Move[] {
    return this.mayUse(id) ? movesOf(this.position, id, left) : [];
  }

  canMove(id: string): boolean { return this.moves(id).length > 0; }

  /** Does anything on the side to move still have a legal move? */
  get canContinue(): boolean { return this.pieces.some((p) => p.owner === this.player && this.canMove(p.id)); }

  // --------------------------------------------------------------- playing

  find(id: string, key: number): Move | undefined { return this.moves(id).find((m) => m.key === key); }

  play(id: string, key: number, opts: { refund?: boolean } = {}): Played | null {
    const move = this.find(id, key);
    if (!move) return null;
    this.#redo = [];
    return this.#play(move, opts.refund ?? true);
  }

  #play(move: Move, refund: boolean): Played {
    const step: Step = { ...move, before: this.pieces, after: applyMove(this.pieces, move) };
    this.#set(step.after);
    this.steps = [...this.steps, step];

    const mover = move.to, foe = opponentOf(mover.owner);
    if (move.crushes && !this.pieces.some((p) => p.type === 'cabeza' && p.owner === foe)) return this.#win(step, 'crush');
    if (!move.crushes && mover.type === 'cabeza' && mover.row === goalRow(this.rules, mover.owner)) return this.#win(step, 'goal');

    // Out and back costs nothing, unless something was changed for good on the way.
    if (refund && !move.crushes && !move.pushes.length) {
      const back = this.steps.findIndex((s) => sameBoard(s.before, this.pieces));
      if (back >= 0) {
        this.steps = this.steps.slice(0, back);
        return { step, refunded: true, turnOver: false, unused: 0 };
      }
    }
    const over = !this.canContinue;
    return { step, refunded: false, turnOver: over, unused: over && !move.teleports ? this.left : 0 };
  }

  #win(step: Step, reason: WinReason): Played {
    const winner = step.to.owner;
    this.turns = [...this.turns, { player: this.player, start: this.#turnStart, steps: this.steps, end: 'won' }];
    this.steps = [];
    this.#turnStart = this.pieces;
    this.status = { kind: 'won', winner, reason };
    return { step, refunded: false, turnOver: true, unused: 0 };
  }

  /** Hands over to the other side. */
  endTurn(end: 'spent' | 'chosen' = 'chosen'): boolean {
    if (!this.playing || !this.steps.length) return false;
    this.#redo = [];
    this.#handOver(end);
    return true;
  }

  /** A side with no legal move at all passes; if neither can move, the game is over. */
  pass(): boolean {
    if (!this.playing || this.steps.length || this.canContinue) return false;
    this.#redo = [];
    this.#pass();
    return true;
  }

  #pass(): void {
    const last = this.turns.at(-1);
    this.#handOver('passed');
    if (last?.end === 'passed') this.status = { kind: 'stuck' };
  }

  #handOver(end: Turn['end']): void {
    this.turns = [...this.turns, { player: this.player, start: this.#turnStart, steps: this.steps, end }];
    this.steps = [];
    this.#turnStart = this.pieces;
    this.player = opponentOf(this.player);
  }

  /** Stops the game where it stands; a turn in progress is kept in the log as unfinished. */
  abandon(): void {
    if (!this.playing) return;
    if (this.steps.length) this.turns = [...this.turns, { player: this.player, start: this.#turnStart, steps: this.steps, end: 'abandoned' }];
    this.steps = [];
    this.#redo = [];
    this.status = { kind: 'ended' };
  }

  // ------------------------------------------------------------ taking back

  /**
   * Takes back the last step. Between turns that reopens the previous turn; passes,
   * which nobody chose, are taken back on the way to it.
   */
  undoStep(): Step | null {
    if (!this.canUndo) return null;
    let end: Undone['end'] = null;
    while (!this.steps.length) {
      end = this.#reopen()!;
      if (end === 'passed') this.#remember([], end);
    }
    const step = this.steps.at(-1)!;
    this.steps = this.steps.slice(0, -1);
    this.#set(step.before);
    this.#remember([step], end);
    return step;
  }

  /**
   * Takes back the turn in progress, or else the last finished one, a pass being a turn;
   * with `until`, goes on back to the latest turn that player made a move in. Returns the
   * steps, newest first.
   */
  undoTurn(until?: Player): Step[] {
    const undone: Step[] = [];
    let steps: readonly Step[];
    do {
      const end = this.steps.length ? null : this.#reopen();
      if (!this.steps.length && !end) break;
      steps = this.steps;
      this.#remember(steps, end);
      undone.push(...[...steps].reverse());
      this.steps = [];
      this.#set(this.#turnStart);
    } while (until && (this.player !== until || !steps.length));
    return undone;
  }

  /** Makes the last finished turn the one in progress again; says how it had ended. */
  #reopen(): Turn['end'] | null {
    const last = this.turns.at(-1);
    if (!last) return null;
    this.turns = this.turns.slice(0, -1);
    this.steps = [...last.steps];
    this.player = last.player;
    this.#turnStart = last.start;
    this.status = PLAYING;
    return last.end;
  }

  #remember(steps: readonly Step[], end: Undone['end']): void {
    this.#redo.push({ steps: steps.map(({ id, key }) => ({ id, key })), end });
  }

  get canUndo(): boolean { return this.steps.length > 0 || this.turns.some((t) => t.steps.length > 0); }
  get canRedo(): boolean { return this.#redo.length > 0; }

  /** Plays again what the last undo took back, and any passes that followed. An abandoned game goes on. */
  redo(): Step[] {
    const steps: Step[] = [], again = this.#redo.pop();
    if (!again) return steps;
    for (const { id, key } of again.steps) steps.push(this.#play(this.find(id, key)!, false).step);
    if (again.end === 'passed') this.#pass();
    else if (again.end === 'spent' || again.end === 'chosen') this.#handOver(again.end);
    while (this.#redo.at(-1)?.end === 'passed') { this.#redo.pop(); this.#pass(); }
    return steps;
  }

  // --------------------------------------------------------------- the rest

  /** Derived from the record rather than kept alongside, so undo cannot leave it stale. */
  habits(player: Player): Habits {
    const own = this.turns.filter((t) => t.player === player);
    const movedIn = (t: Turn) => new Set(t.steps.map((s) => s.id));
    const isCabeza = (t: Turn) => t.steps.some((s) => s.from.type === 'cabeza');
    let cabezaStreak = 0;
    for (let i = own.length - 1; i >= 0 && isCabeza(own[i]!); i--) cabezaStreak++;
    const pieceStreaks: Record<string, number> = {};
    const last = own.at(-1);
    if (last) for (const id of movedIn(last)) {
      let n = 0;
      for (let i = own.length - 1; i >= 0 && movedIn(own[i]!).has(id); i--) n++;
      pieceStreaks[id] = n;
    }
    const recentPlaces: Record<string, Piece[]> = {};
    for (const t of own.slice(-3)) for (const p of t.start) if (p.owner === player) (recentPlaces[p.id] ??= []).push(p);
    return { turnIndex: this.turns.length, cabezaStreak, pieceStreaks, recentPlaces };
  }

  #set(pieces: readonly Piece[]): void { this.pieces = pieces; this.#position = null; }
}

export function movesOf(pos: Position, id: string, left: number): Move[] {
  const i = pos.slotOf(id);
  if (i < 0 || left < 1) return [];
  const sMark = pos.sTop, start = pos.moves(i, left), from = pos.pieceAt(i), out: Move[] = [];
  for (let m = start; m < pos.mTop; m += STRIDE) {
    const a = pos.mb[m]!, b = pos.mb[m + 1]!, crush = crushOf(a);
    const pushes = Array.from({ length: shoveCountOf(a) }, (_, k): Push => {
      const s = pos.sb[pos.mb[m + 2]! + k]!, cell = (s >> 8) & 4095;
      return { id: pos.ids[s & 255]!, row: rowOf(cell), col: colOf(cell), through: s >> 20 === 1 };
    });
    out.push({
      id, key: moveKeyOf(a), cost: moveCostOf(a), from, to: pos.pieceAt(i, poseOf(b), cellOf(b)),
      crushes: crush < 0 ? null : pos.ids[crush]!, pushes, teleports: teleportsOf(a),
    });
  }
  pos.release(start, sMark);
  return out;
}

export function applyMove(pieces: readonly Piece[], move: Move): Piece[] {
  const pushed = new Map(move.pushes.map((p) => [p.id, p]));
  const out: Piece[] = [];
  for (const p of pieces) {
    if (p.id === move.crushes) continue;
    const push = pushed.get(p.id);
    out.push(p.id === move.id ? move.to : push ? { ...p, row: push.row, col: push.col } : p);
  }
  return out;
}

export const samePlace = (a: Piece, b: Piece): boolean =>
  a === b || (a.row === b.row && a.col === b.col && a.w === b.w && a.h === b.h && a.z === b.z && (a.vox ?? '') === (b.vox ?? ''));

export function sameBoard(a: readonly Piece[], b: readonly Piece[]): boolean {
  return a.length === b.length && a.every((p, i) => p.id === b[i]!.id && samePlace(p, b[i]!));
}

/** Full points for the other side: what it could do with its next turn. */
export const nextBudget = (rules: Ruleset): number => turnBudget(rules.laws);

export { keyName, keyFromName };
