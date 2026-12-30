/**
 * The original game's engine, loaded as the reference to compare against, plus
 * random games to compare on. The original keeps its rules in module globals;
 * `useRules` points them at a ruleset.
 */
// @ts-expect-error untyped original source
import * as constants from '../../../engine/constants.js';
// @ts-expect-error untyped original source
import * as rules from '../../../engine/rules.js';
// @ts-expect-error untyped original source
import * as ai from '../../../engine/ai.js';
// @ts-expect-error untyped original source
import * as anomaly from '../../../engine/anomaly.js';
import type { Laws, Piece, PieceType, Ruleset } from '../../src/core/types';
import { makeLaws } from '../../src/core/types';
import { cellAt, colOf, rowOf } from '../../src/core/grid';
import { Position } from '../../src/core/position';
import { Reach } from '../../src/ai/reach';

export const original = { constants, rules, ai, anomaly } as Record<string, any>;

export function useRules(r: Ruleset): void {
  constants.setBoardDimensions(r.rows, r.cols);
  constants.setActiveLaws({ ...r.laws });
  constants.setBlackHoles(r.blackHoles.map((s) => ({ ...s })));
  constants.setMissingSquares(r.missing.map((s) => ({ ...s })));
  constants.setOpeningTurn(-1);
}

/**
 * The original overlooks one kind of crush: a diagonal slide through a black hole, because
 * it only looks at holes squarely beside the Cabeza. To compare everything else, this runs
 * `look` with that oversight put back, and only in games that have both laws.
 */
export function overlooking<T>(r: Ruleset, look: () => T): T {
  if (!r.laws.diagonalSlide || !r.blackHoles.length) return look();
  const { holesInto } = Reach.prototype, board = new Position(r, []), holes = r.blackHoles.map((h) => cellAt(h.row, h.col));
  Reach.prototype.holesInto = (target, out) => {
    const beside = holes.filter((h) => Math.abs(rowOf(h) - rowOf(target)) + Math.abs(colOf(h) - colOf(target)) === 1), found = new Set<number>();
    for (const h of beside) for (const g of holes) if (g !== h && board.holeExitsAt(g).includes(h)) found.add(g);
    out.push(...found);
  };
  try { return look(); } finally { Reach.prototype.holesInto = holesInto; }
}

/** Small seeded generator, so every failure can be replayed. */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BLOCKS: PieceType[] = [
  'turrito', 'opa', 'flaco', 'chato', 'block1x3', 'block2x3', 'codo', 'arcoChico', 'arcoAlto', 'arcoAncho',
  'rayo', 'zeta', 'hombro', 'cruce', 'zurdo', 'diestro', 'bota',
];

export interface Scenario { rules: Ruleset; pieces: Piece[]; seed: number }

export function scenario(seed: number, opts: { classic?: boolean; maxSize?: number } = {}): Scenario {
  const rand = rng(seed);
  const realRandom = Math.random;
  Math.random = rand;
  try {
    const flip = (p = 0.5) => rand() < p;
    const size = () => 8 + Math.floor(rand() * ((opts.maxSize ?? 14) - 7));
    const classic = opts.classic ?? flip(0.2);
    const laws: Laws = classic ? makeLaws({}) : makeLaws({
      splitMovement: flip(), splitThree: flip(0.2), threeActions: flip(), slide: flip(), diagonalSlide: flip(),
      blackHoleSquares: flip(), holeAnyExit: flip(), cantileverPivot: flip(0.7), pivotPastEdge: flip(), pivotStopPastEdge: flip(0.4),
      shoving: flip(0.6), shoveOnRolls: flip(0.7), shoveOwn: flip(0.6), shoveChain: flip(), closedCorners: flip(),
    });
    const rows = classic ? 10 : size(), cols = classic ? 10 : size();
    let r: Ruleset = { rows, cols, laws, blackHoles: [], missing: [] };
    useRules(r);
    let pieces: Piece[];
    if (classic) pieces = rules.createInitialPieces();
    else {
      const roster = [{ type: 'cabeza' as PieceType, count: 1 + +flip(0.3) }];
      const n = 3 + Math.floor(rand() * 5);
      for (let i = 0; i < n; i++) roster.push({ type: BLOCKS[Math.floor(rand() * BLOCKS.length)]!, count: 1 });
      const merged = [...new Set(roster.map((q) => q.type))].map((type) => ({ type, count: roster.filter((q) => q.type === type).reduce((s, q) => s + q.count, 0) }));
      pieces = anomaly.generateAnomalySetup(merged, [], { depth: 2 + +flip(0.4) });
      const blackHoles = laws.blackHoleSquares ? rules.pickBlackHoleSets(pieces, rows, cols, 1 + +flip(0.4), []) : [];
      const missing = flip(0.4) ? rules.pickMissingSquarePairs(pieces, rows, cols, 1 + Math.floor(rand() * 4), blackHoles) : [];
      r = { ...r, blackHoles, missing };
      useRules(r);
    }
    return { rules: r, pieces: pieces.map((p) => ({ ...p })), seed };
  } finally { Math.random = realRandom; }
}

/** Plays `plies` random single moves with the original rules, yielding each position. */
export function* randomWalk(s: Scenario, plies: number): Generator<Piece[]> {
  const rand = rng(s.seed ^ 0xabcdef);
  let pieces = s.pieces;
  yield pieces;
  for (let k = 0; k < plies; k++) {
    const all: { id: string; move: any }[] = [];
    for (const p of pieces) for (const move of Object.values(rules.legalMovesFor(pieces, p, 3)) as any[]) all.push({ id: p.id, move });
    // Rare moves (crushes, shoves, holes) are the interesting ones: prefer them now and then.
    const rare = all.filter((m) => (m.move.crushes && k > plies / 2) || m.move.shoves || m.move.teleports || m.move.isPivot);
    const pool = rare.length && rand() < 0.4 ? rare : all.filter((m) => !m.move.crushes);
    if (!pool.length) return;
    const { id, move } = pool[Math.floor(rand() * pool.length)]!;
    pieces = rules.applyShoves(pieces, move.shoves)
      .filter((p: Piece) => p !== move.crushes && p.id !== move.crushes?.id)
      .map((p: Piece) => (p.id === id ? { ...move.candidate } : p));
    for (const o of ['dark', 'light']) if (!pieces.some((p) => p.type === 'cabeza' && p.owner === o)) return;
    yield pieces;
  }
}
