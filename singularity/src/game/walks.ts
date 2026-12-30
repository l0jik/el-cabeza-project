/** Places a piece can reach this turn in more than one step, so that one tap can take it all the way. */
import { isPivot, isSlide } from '../core/directions';
import { Position } from '../core/position';
import type { Piece } from '../core/types';
import { goalRow } from '../core/types';
import { applyMove, movesOf, sameBoard, type Match, type Move } from './match';

/** Reads as one move from here to there. Its key is its own, never a rule's. */
export interface Walk extends Move { by: readonly Move[] }
export const isWalk = (m: Move): m is Walk => 'by' in m;

/** Above every rule's key, in steps of 32 so that none reads as a slide or a turn. */
const WALK_KEY = 1 << 16;
const place = (p: Piece): string => `${p.row},${p.col},${p.w},${p.h}`, pose = (p: Piece): string => `${place(p)},${p.z},${p.vox ?? ''}`;

interface Way { by: Move[]; pieces: readonly Piece[]; left: number }

/**
 * One walk to each place, the plainest there is: first the cheapest, then the one that pushes nothing, then rolls and
 * steps before slides and turns, then the straightest. Nothing happens on the way that could surprise: it pushes and
 * crushes nothing, enters no singularity and wins nothing before the last step.
 */
export function walksOf(match: Match, id: string): Walk[] {
  const near = match.moves(id);
  if (!near.length || match.left < 2) return [];
  const { rules } = match, from = match.piece(id)!, goal = from.type === 'cabeza' ? goalRow(rules, from.owner) : -1;

  const skip = new Set([place(from), ...near.map((m) => place(m.to))]), best = new Map<string, { by: Move[]; rank: number }>();
  const known = new Map<string, Move[]>();
  const go = (way: Way): void => {
    const at = way.by.length ? way.by.at(-1)!.to : from, spot = `${pose(at)},${way.left}`;
    let moves = way.by.length ? known.get(spot) : near;
    if (!moves) known.set(spot, moves = movesOf(new Position(rules, way.pieces), id, way.left));
    for (const m of moves) {
      const by = [...way.by, m], quiet = !m.crushes && !m.pushes.length, pieces = quiet ? applyMove(way.pieces, m) : way.pieces;
      // Back to where the turn has been gives actions back, but going there to set off again is not on the way to anywhere.
      if (quiet && match.steps.some((s) => sameBoard(s.before, pieces))) continue;
      const rest = way.left - m.cost;
      if (by.length > 1 && !skip.has(place(m.to))) {
        const rank = rankOf(by), old = best.get(place(m.to));
        if (!old || rank < old.rank) best.set(place(m.to), { by, rank });
      }
      const passes = quiet && !m.teleports && m.to.row !== goal;
      // Never twice over the same place: that is no way to get anywhere.
      if (passes && rest > 0 && by.length < match.budget && pose(m.to) !== pose(from) && !way.by.some((b) => pose(b.to) === pose(m.to))) go({ by, pieces, left: rest });
    }
  };
  go({ by: [], pieces: match.pieces, left: match.left });
  return [...best.values()].map(({ by }, i): Walk => {
    const last = by.at(-1)!;
    return { ...last, key: WALK_KEY + i * 32, cost: by.reduce((n, m) => n + m.cost, 0), from, by };
  });
}

function rankOf(by: readonly Move[]): number {
  const cost = by.reduce((n, m) => n + m.cost, 0);
  const odd = by.filter((m) => isSlide(m.key) || isPivot(m.key)).length, bends = by.filter((m, i) => i > 0 && m.key !== by[i - 1]!.key).length;
  // Of two ways round a corner a Cabeza takes the diagonal first or last by the smaller key, so always the same one.
  return ((cost * 2 + (by.at(-1)!.pushes.length ? 1 : 0)) * 4 + odd) * 4 + bends + by[0]!.key / 256;
}
