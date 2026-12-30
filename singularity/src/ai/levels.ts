/** The three opponents. Values are the original game's, tuned there over hundreds of recorded games. */
import type { Weights } from './evaluate';

export type Level = 'easy' | 'medium' | 'hard';

export interface LevelConfig extends Weights {
  /** Turns to look ahead at most, and the time to do it in. */
  maxDepth: number;
  timeMs: number;
  /** Turns examined per position beyond the first look (three times as many at the root); 0 = all. */
  beam: number;

  // What makes it vary its play: penalties on near-equal turns, and a little chance.
  twoStepBias: number;
  cabezaRepeatBias: number;
  pieceRepeatBias: number;
  /** For putting a piece back where it just was; only in the faster rulesets. */
  backtrackBias: number;
  jitter: number;
  openingJitter: number;

  // When there was only time to look one turn ahead, the choice is checked against every reply.
  verifyReplies: boolean;
  forcedCrush: boolean;
  verifyGraceMs: number;
  /** Also passes over turns that allow a threat with no answer. */
  netGuard: boolean;
  netGraceMs: number;
  netMax: number;
  /** Cuts a first look short that could not finish in time anyway. */
  oneTurnScoreMs: number;
}

const BASE: LevelConfig = {
  maxDepth: 3, timeMs: 450, beam: 0,
  twoStepBias: 0, cabezaRepeatBias: 0, pieceRepeatBias: 0, backtrackBias: 0, jitter: 0, openingJitter: 0,
  verifyReplies: false, forcedCrush: false, verifyGraceMs: 0, netGuard: false, netGraceMs: 0, netMax: 3, oneTurnScoreMs: 0,
  blockAdvance: 0, turritoBonus: 0, wall: 0, centrality: 0, cabezaSafety: 0, threatBonus: 25,
};

export const LEVELS: Record<Level, LevelConfig> = {
  easy: {
    // The original allowed three turns ahead but seldom had time for them; this one always would, and then beats Medium as often as not.
    ...BASE, maxDepth: 2, cabezaRepeatBias: 12, pieceRepeatBias: 8, backtrackBias: 10, jitter: 2.5, openingJitter: 2,
  },
  medium: {
    ...BASE, maxDepth: 8, timeMs: 1200, beam: 8,
    cabezaRepeatBias: 11, pieceRepeatBias: 6, backtrackBias: 10, jitter: 1.8, openingJitter: 3,
    verifyReplies: true, forcedCrush: true, verifyGraceMs: 800, oneTurnScoreMs: 150,
    blockAdvance: 0.8, wall: 2, cabezaSafety: 8,
  },
  hard: {
    ...BASE, maxDepth: 11, timeMs: 2800, beam: 12,
    twoStepBias: 10, cabezaRepeatBias: 9, pieceRepeatBias: 5, backtrackBias: 8, jitter: 0.5, openingJitter: 1.2,
    verifyReplies: true, forcedCrush: true, verifyGraceMs: 1500, netGuard: true, netGraceMs: 2500, netMax: 3,
    blockAdvance: 1.4, wall: 4, centrality: 0.8, cabezaSafety: 8,
  },
};

/** The game's first turns, both sides' counted, carry extra chance, so games open differently. */
export const OPENING_TURNS = 6;
