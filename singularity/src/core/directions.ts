/**
 * Move directions. Every single move a piece can make has one small integer key
 * and one readable name, so the search, the log and the renderer all agree.
 *
 *   0-7    step or roll, clockwise from north (rolls use only N E S W)
 *   8-15   slide in the same eight directions
 *   16-17  quarter pivot clockwise / counter-clockwise, seen from above
 *   18-19  half pivot the long way round, out past the edge and back
 *
 * With two sets of black holes the same move can come out of different holes, so
 * a key may also carry an exit number: `key + EXIT * n` (n = 1 or 2).
 */
export const N = 0, NE = 1, E = 2, SE = 3, S = 4, SW = 5, W = 6, NW = 7;
export const SLIDE = 8;
export const PIVOT_CW = 16, PIVOT_CCW = 17, PIVOT_HALF = 2;
export const EXIT = 32;

export const DROW = [-1, -1, 0, 1, 1, 1, 0, -1] as const;
export const DCOL = [0, 1, 1, 1, 0, -1, -1, -1] as const;

export const CARDINALS = [N, E, S, W] as const;

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const PLAIN = [...COMPASS, ...COMPASS.map((d) => `slide-${d}`), 'pivot-cw', 'pivot-ccw', 'pivot-cw2', 'pivot-ccw2'];
const EXIT_MARK = ['', '-x', '-y'];

export const plainKey = (key: number): number => key & (EXIT - 1);
export const exitOf = (key: number): number => key >> 5;
export const keyName = (key: number): string => PLAIN[plainKey(key)]! + EXIT_MARK[exitOf(key)]!;

export function keyFromName(name: string): number {
  const exit = name.endsWith('-x') ? 1 : name.endsWith('-y') ? 2 : 0;
  return PLAIN.indexOf(exit ? name.slice(0, -2) : name) + exit * EXIT;
}

export const isSlide = (key: number): boolean => { const k = plainKey(key); return k >= SLIDE && k < PIVOT_CW; };
export const isPivot = (key: number): boolean => plainKey(key) >= PIVOT_CW;

/** The key that exactly undoes `key`. */
export function inverseKey(key: number): number {
  const k = plainKey(key);
  return k >= PIVOT_CW ? k ^ 1 : (k & SLIDE) | ((k + 4) & 7);
}
