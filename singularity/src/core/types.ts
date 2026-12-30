/** Vocabulary shared by every layer. Nothing here knows about rendering or UI. */

export type Player = 'dark' | 'light';

export type PieceType =
  | 'cabeza' | 'turrito' | 'opa' | 'flaco' | 'chato'
  | 'block1x3' | 'block1x4' | 'block2x3'
  | 'codo' | 'arcoChico' | 'arcoAlto' | 'arcoAncho' | 'rayo' | 'zeta'
  | 'hombro' | 'cruce' | 'zurdo' | 'diestro' | 'bota';

/**
 * A piece as the live game sees it. The bounding box is `w` columns by `h` rows
 * by `z` levels with its north-west corner at (row, col). Pieces that are not
 * plain boxes also carry `vox`, the canonical list of the unit cubes inside that box.
 */
export interface Piece {
  readonly id: string;
  readonly type: PieceType;
  readonly owner: Player;
  readonly row: number;
  readonly col: number;
  readonly w: number;
  readonly h: number;
  readonly z: number;
  readonly vox?: string;
}

export interface Square {
  readonly row: number;
  readonly col: number;
}

export interface Laws {
  /** A turn's points may be shared between two pieces... */
  splitMovement: boolean;
  /** ...or three. Implies `splitMovement`. */
  splitThree: boolean;
  /** Three points per turn instead of two. */
  threeActions: boolean;
  /** The side that opens has one point fewer on the game's first turn. */
  punto: boolean;
  /** Blocks may slide one square without tipping (2 points), orthogonally... */
  slide: boolean;
  /** ...and, as a law of its own, diagonally. */
  diagonalSlide: boolean;
  /** Paired wormhole squares are on the board. */
  blackHoleSquares: boolean;
  /** With two sets of holes, a piece may leave by any of the other three. */
  holeAnyExit: boolean;
  /** A piece balanced on one cube may turn about it. */
  cantileverPivot: boolean;
  /** A pivot may swing its arm out past the edge and back (a half turn, 2 points). */
  pivotPastEdge: boolean;
  /** Raised parts may rest out past the edge. Replaces `pivotPastEdge`. */
  pivotStopPastEdge: boolean;
  /** Heavier pieces push lighter ones (+1 point). */
  shoving: boolean;
  /** Rolls shove as well as slides. */
  shoveOnRolls: boolean;
  /** A shove may push the mover's own pieces too. */
  shoveOwn: boolean;
  /** Pieces behind a pushed one are pushed along with it. */
  shoveChain: boolean;
  /** A Cabeza may not step diagonally between two pieces that touch at that corner. */
  closedCorners: boolean;
}

/** Everything that is fixed for the duration of one game. Always passed explicitly. */
export interface Ruleset {
  readonly rows: number;
  readonly cols: number;
  readonly laws: Readonly<Laws>;
  /** Empty, or one or two mirrored pairs. */
  readonly blackHoles: readonly Square[];
  /** Impassable squares, in mirrored pairs. */
  readonly missing: readonly Square[];
}

/** The classic game. (The two shove settings are inert while `shoving` is off.) */
export const NO_LAWS: Readonly<Laws> = Object.freeze({
  splitMovement: false, splitThree: false, threeActions: false, punto: false,
  slide: false, diagonalSlide: false, blackHoleSquares: false, holeAnyExit: false,
  cantileverPivot: false, pivotPastEdge: false, pivotStopPastEdge: false,
  shoving: false, shoveOnRolls: true, shoveOwn: true, shoveChain: false,
  closedCorners: false,
});

/** Fills in defaults and settles the laws that imply or replace one another. */
export function makeLaws(partial: Partial<Laws>): Laws {
  const laws = { ...NO_LAWS, ...partial };
  if (laws.splitThree) laws.splitMovement = true;
  if (laws.pivotStopPastEdge) laws.pivotPastEdge = false;
  return laws;
}

export const MIN_BOARD = 6;
export const MAX_BOARD = 20;

export const CLASSIC_RULES: Ruleset = Object.freeze({
  rows: 10, cols: 10, laws: NO_LAWS, blackHoles: [], missing: [],
});

export const opponentOf = (p: Player): Player => (p === 'dark' ? 'light' : 'dark');

/** The row a player's Cabeza must reach. */
export const goalRow = (rules: Ruleset, p: Player): number => (p === 'dark' ? rules.rows - 1 : 0);

/** Points in a full turn. */
export const turnBudget = (laws: Readonly<Laws>): number => (laws.threeActions ? 3 : 2);

/** Points in turn number `index` (0-based) of a game: the Punto law trims the first. */
export const budgetAt = (laws: Readonly<Laws>, index: number): number =>
  turnBudget(laws) - (laws.punto && index === 0 ? 1 : 0);

/** How many different pieces may move in one turn. */
export const piecesPerTurn = (laws: Readonly<Laws>): number =>
  laws.splitThree ? 3 : laws.splitMovement ? 2 : 1;
