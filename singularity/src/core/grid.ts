/**
 * The board as one flat grid with a wide margin, so that nothing the rules ever
 * look at (an arm swinging out past the edge included) needs a bounds check:
 * squares off the board simply carry the OFF flag.
 */
export const PAD = 10;
const SHIFT = 6;
export const GRID = (20 + 2 * PAD) << SHIFT;

export const cellAt = (row: number, col: number): number => ((row + PAD) << SHIFT) | (col + PAD);
export const rowOf = (cell: number): number => (cell >> SHIFT) - PAD;
export const colOf = (cell: number): number => (cell & 63) - PAD;
export const offset = (dRow: number, dCol: number): number => dRow * 64 + dCol;

/** Terrain flags. */
export const OFF = 1, MISSING = 2, HOLE = 4;
