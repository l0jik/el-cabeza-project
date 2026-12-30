/**
 * What the check alert points at: who can crush a Cabeza next turn, by which moves,
 * and where that Cabeza could step to be safe. Always reckoned with a whole turn's
 * points for the attacker, whatever the Punto law takes off the first one.
 */
import { colOf, rowOf } from '../core/grid';
import { CABEZA } from '../core/pieces';
import { DARK, LIGHT, Position, STRIDE, crushOf, moveCostOf, moveKeyOf, shoveCountOf, teleportsOf } from '../core/position';
import type { Piece, Player, Ruleset, Square } from '../core/types';
import { Reach } from '../ai/reach';
import { Tactics } from '../ai/tactics';
import { Turns } from '../ai/turns';
import type { Move } from './match';
import { applyMove, movesOf } from './match';

export interface Threat { attacker: string; cabeza: string }
export interface Escape extends Square { safe: boolean }

const sideOf = (p: Player): number => (p === 'dark' ? DARK : LIGHT);

/** Every enemy block that could crush one of `owner`'s Cabezas next turn, paired with each it could crush. */
export function cabezaThreats(rules: Ruleset, pieces: readonly Piece[], owner: Player): Threat[] {
  const pos = new Position(rules, pieces), reach = new Reach(pos), side = sideOf(owner), out: Threat[] = [];
  if (!reach.aimAt(side)) return out;
  for (let i = 0; i < pos.count; i++) {
    // `crushes` settles whether, as it does for the AI and the escapes below; the survey, which looks a little wider, says whom.
    if (pos.owner[i] === side || pos.type[i] === CABEZA || !reach.crushes(i)) continue;
    reach.threatened.fill(0);
    reach.survey(i);
    reach.threatened.forEach((hit, j) => { if (hit) out.push({ attacker: pos.ids[i]!, cabeza: pos.ids[j]! }); });
  }
  return out;
}

/** The fewest moves with which the attacker crushes that Cabeza this turn, or null. */
export function crushLine(rules: Ruleset, pieces: readonly Piece[], attackerId: string, cabezaId: string): Move[] | null {
  const pos = new Position(rules, pieces), i = pos.slotOf(attackerId), target = pos.slotOf(cabezaId);
  if (i < 0 || target < 0) return null;
  const spell = (m: number, left: number): Move => movesOf(pos, attackerId, left).find((v) => v.key === moveKeyOf(pos.mb[m]!))!;

  const walk = (left: number, depth: number): Move[] | null => {
    const sMark = pos.sTop, start = pos.moves(i, left), end = pos.mTop;
    let line: Move[] | null = null;
    for (let m = start; m < end && !line; m += STRIDE) if (crushOf(pos.mb[m]!) === target) line = [spell(m, left)];
    if (depth > 1) for (let m = start; m < end && !line; m += STRIDE) {
      const a = pos.mb[m]!, rest = left - moveCostOf(a);
      if (crushOf(a) >= 0 || teleportsOf(a) || shoveCountOf(a) || rest < 1) continue;
      pos.make(i, m);
      const next = walk(rest, depth - 1);
      pos.unmake(i, m);
      if (next) line = [spell(m, left), ...next];
    }
    pos.release(start, sMark);
    return line;
  };
  for (let depth = 1; depth <= pos.budget; depth++) {
    const line = walk(pos.budget, depth);
    if (line) return line;
  }
  return null;
}

/**
 * The squares a Cabeza can walk to with `points`. Safe means none of its side's
 * Cabezas could be crushed next turn. Leaving by a black hole is not listed.
 */
export function cabezaEscapes(rules: Ruleset, pieces: readonly Piece[], cabezaId: string, points: number): Escape[] {
  const pos = new Position(rules, pieces), i = pos.slotOf(cabezaId);
  if (i < 0 || pos.type[i] !== CABEZA || points < 1) return [];
  const reach = new Reach(pos), home = pos.cell[i]!, found = new Map<number, { left: number; safe: boolean }>();
  const walk = (left: number): void => {
    const sMark = pos.sTop, start = pos.moves(i, left), end = pos.mTop;
    for (let m = start; m < end; m += STRIDE) {
      if (teleportsOf(pos.mb[m]!)) continue;
      const rest = left - moveCostOf(pos.mb[m]!);
      pos.make(i, m);
      const cell = pos.cell[i]!, known = found.get(cell);
      if (cell !== home && (!known || known.left < rest)) {
        found.set(cell, { left: rest, safe: known ? known.safe : !reach.inDanger(pos.owner[i]!) });
        if (rest >= 1) walk(rest);
      }
      pos.unmake(i, m);
    }
    pos.release(start, sMark);
  };
  walk(points);
  return [...found].map(([cell, { safe }]) => ({ row: rowOf(cell), col: colOf(cell), safe }));
}

/** A whole turn with which `side` wins at once (by crushing or by walking home), or null. */
export function endingLineFor(rules: Ruleset, pieces: readonly Piece[], side: Player): Move[] | null {
  const pos = new Position(rules, pieces);
  const line = new Tactics(pos, new Reach(pos), new Turns(pos), () => 0).endingLine(sideOf(side));
  if (!line) return null;
  const out: Move[] = [];
  let board = pieces, left = pos.budget;
  for (const { slot, key } of line.steps) {
    const move = movesOf(new Position(rules, board), pos.ids[slot]!, left).find((m) => m.key === key)!;
    out.push(move);
    board = applyMove(board, move);
    left -= move.cost;
  }
  return out;
}
