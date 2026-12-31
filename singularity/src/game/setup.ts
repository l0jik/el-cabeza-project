/**
 * How a game can start: the standard opening, shuffled openings, and where the
 * black holes and missing squares go. Everything is a 180-degree mirror of itself,
 * so either side may open and neither is favoured by the layout.
 */
import { Reach } from '../ai/reach';
import { Tactics } from '../ai/tactics';
import { Turns } from '../ai/turns';
import { ORIENTATIONS } from '../core/pieces';
import type { Orientation } from '../core/pieces';
import { mirrorVox } from '../core/poses';
import { DARK, LIGHT, Position } from '../core/position';
import type { Piece, PieceType, Player, Ruleset, Square } from '../core/types';
import { opponentOf } from '../core/types';

export type Random = () => number;
export interface RosterEntry { readonly type: PieceType; readonly count: number }
export type Roster = readonly RosterEntry[];

export const CLASSIC_ROSTER: Roster = [
  { type: 'opa', count: 1 }, { type: 'chato', count: 1 }, { type: 'flaco', count: 1 },
  { type: 'turrito', count: 1 }, { type: 'cabeza', count: 1 },
];

/** Rows a shuffled army keeps to unless it is given more. */
export const HOME_BAND = 2;

/** Most pieces a side may have: a Position packs a piece's number into eight bits, with room for "none". */
export const MAX_ARMY = 127;

const SHUFFLES = 300;
const SEARCH_LIMIT = 200_000;
const ATTEMPTS = 200;

// ------------------------------------------------------------------ mirroring

/** The other side's piece of the same name: dark-flaco and light-flaco. */
export const pairId = (id: string): string =>
  id.replace(/^(dark|light)-/, (_, side: Player) => `${opponentOf(side)}-`);

/** A piece turned half-way round about the middle of the board, for the other side. */
export function mirrorPiece(p: Piece, rows: number, cols: number): Piece {
  const m = { ...p, id: pairId(p.id), owner: opponentOf(p.owner), row: rows - p.row - p.h, col: cols - p.col - p.w };
  return p.vox ? { ...m, vox: mirrorVox(p.w, p.h, p.vox) } : m;
}

export const mirrorSquare = (s: Square, rows: number, cols: number): Square =>
  ({ row: rows - 1 - s.row, col: cols - 1 - s.col });

// ----------------------------------------------------------- the standard set

const CLASSIC_WIDTH = 4;
const CLASSIC: readonly Omit<Piece, 'id' | 'owner'>[] = [
  { type: 'flaco', row: 0, col: 0, w: 1, h: 2, z: 1 },
  { type: 'turrito', row: 0, col: 1, w: 1, h: 1, z: 1 },
  { type: 'cabeza', row: 0, col: 2, w: 1, h: 1, z: 1 },
  { type: 'chato', row: 0, col: 3, w: 1, h: 2, z: 2 },
  { type: 'opa', row: 1, col: 1, w: 2, h: 2, z: 2 },
];
// The order pieces are listed in decides ties in the AI's search, so it is kept.
const CLASSIC_LIGHT_ORDER: readonly PieceType[] = ['chato', 'opa', 'cabeza', 'turrito', 'flaco'];

export function classicOpening(rows: number, cols: number): Piece[] {
  const left = Math.floor((cols - CLASSIC_WIDTH) / 2);
  const dark = CLASSIC.map((p): Piece => ({ ...p, id: `dark-${p.type}`, owner: 'dark', col: p.col + left }));
  const light = CLASSIC_LIGHT_ORDER.map((type) => mirrorPiece(dark.find((p) => p.type === type)!, rows, cols));
  return [...dark, ...light];
}

// --------------------------------------------------------- first-move safety

const sideOf = (p: Player): number => (p === 'dark' ? DARK : LIGHT);

// A Position always has a full turn to spend: Punto trims only the opener's first
// turn, and the second player's reply to a mirrored layout has the same reach.

/** Could one enemy block crush a Cabeza of `owner`'s with a full turn? */
export const cabezaInDanger = (rules: Ruleset, pieces: readonly Piece[], owner: Player): boolean =>
  new Reach(new Position(rules, pieces)).inDanger(sideOf(owner));

/** The pieces `side` would move, in order, to win with one full turn; null if it cannot. */
export function winningMovers(rules: Ruleset, pieces: readonly Piece[], side: Player): string[] | null {
  const pos = new Position(rules, pieces);
  const line = new Tactics(pos, new Reach(pos), new Turns(pos), () => 0).endingLine(sideOf(side));
  return line && line.steps.map((s) => pos.ids[s.slot]!);
}

/** Can neither side win with its first turn? The layout is a mirror of itself, so what holds for one side holds for both. */
export function safeToOpen(rules: Ruleset, pieces: readonly Piece[], depth: number): boolean {
  if (!pieces.some((p) => p.type === 'cabeza')) return true;
  if (cabezaInDanger(rules, pieces, 'light')) return false;
  // Only past the home band can a Cabeza start within a turn's walk of the far row.
  return depth <= HOME_BAND || !winningMovers(rules, pieces, 'dark');
}

// ------------------------------------------------------------------- shuffling

export interface Placement extends Orientation { type: PieceType; index: number; row: number; col: number }

const instancesOf = (roster: Roster): { type: PieceType; index: number }[] =>
  roster.flatMap(({ type, count }) => Array.from({ length: count }, (_, index) => ({ type, index })));

const largestFootprint = (type: PieceType): number => Math.max(...ORIENTATIONS[type].map((o) => o.w * o.h));

export function shuffledIndices(n: number, random: Random): number[] {
  const out = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** A footprint's squares as `row * cols + col`. */
function squaresUnder(o: Orientation, row: number, col: number, cols: number): number[] {
  const out: number[] = [];
  for (let r = row; r < row + o.h; r++) for (let c = col; c < col + o.w; c++) out.push(r * cols + c);
  return out;
}

export const bothSides = (placed: readonly Placement[], rows: number, cols: number): Piece[] =>
  placed.flatMap(({ type, index, vox, ...at }) => {
    const base: Piece = { id: `dark-${type}${index > 0 ? `-${index}` : ''}`, type, owner: 'dark', ...at };
    const dark = vox ? { ...base, vox } : base;
    return [dark, mirrorPiece(dark, rows, cols)];
  });

/** Where the pieces of an opening stand, told by the dark side's: the light side's are their mirror image. */
export const placesOf = (pieces: readonly Piece[]): Placement[] =>
  pieces.filter((p) => p.owner === 'dark').map(({ id, type, row, col, w, h, z, vox }) =>
    ({ type, index: Number(/-(\d+)$/.exec(id)?.[1] ?? 0), row, col, w, h, z, ...(vox !== undefined && { vox }) }));

/** One attempt at dropping every piece on a free spot; null as soon as one has none. */
function scatter(
  instances: readonly { type: PieceType; index: number }[], cols: number, depth: number, blocked: readonly number[], random: Random,
): Placement[] | null {
  const taken = new Set(blocked), placed: Placement[] = [];
  for (const { type, index } of instances) {
    const every = ORIENTATIONS[type], fitting = every.filter((o) => o.h <= depth && o.w <= cols);
    const choices = fitting.length ? fitting : every;
    const pose = choices[Math.floor(random() * choices.length)]!;
    const rowOrder = shuffledIndices(Math.max(0, depth - pose.h + 1), random);
    const colOrder = shuffledIndices(Math.max(0, cols - pose.w + 1), random);
    const spot = firstFree(pose, rowOrder, colOrder, cols, taken);
    if (!spot) return null;
    for (const k of squaresUnder(pose, spot.row, spot.col, cols)) taken.add(k);
    placed.push({ type, index, ...spot, ...pose });
  }
  return placed;
}

function firstFree(o: Orientation, rowOrder: number[], colOrder: number[], cols: number, taken: ReadonlySet<number>): Square | null {
  for (const row of rowOrder) for (const col of colOrder) {
    if (!squaresUnder(o, row, col, cols).some((k) => taken.has(k))) return { row, col };
  }
  return null;
}

/**
 * Fits a roster into one side's first `depth` rows by search rather than luck:
 * biggest pieces first, backtracking, identical pieces kept in order so that no
 * arrangement is tried twice. `blocked` squares are `row * cols + col`. Null: no room.
 */
export function packHomeBand(roster: Roster, cols: number, blocked: readonly number[] = [], depth = HOME_BAND): Placement[] | null {
  const instances = instancesOf(roster).sort((a, b) =>
    largestFootprint(b.type) - largestFootprint(a.type) || (a.type < b.type ? -1 : a.type > b.type ? 1 : 0));
  // Only the footprint matters here, so one pose per footprint is enough.
  const poses = new Map<PieceType, Orientation[]>();
  for (const { type } of roster) {
    poses.set(type, ORIENTATIONS[type].filter((o, i, all) =>
      o.h <= depth && o.w <= cols && all.findIndex((q) => q.w === o.w && q.h === o.h) === i));
  }
  if (instances.some(({ type }) => !poses.get(type)!.length)) return null;

  const size = depth * cols, taken = new Set(blocked.filter((k) => k >= 0 && k < size));
  const needFrom = new Array<number>(instances.length + 1).fill(0);
  for (let i = instances.length - 1; i >= 0; i--) {
    needFrom[i] = needFrom[i + 1]! + Math.min(...poses.get(instances[i]!.type)!.map((o) => o.w * o.h));
  }
  const placed: Placement[] = [];
  let free = size - taken.size, budget = SEARCH_LIMIT;

  const fill = (i: number, from: number): boolean => {
    if (i === instances.length) return true;
    if (needFrom[i]! > free || --budget < 0) return false;
    const { type, index } = instances[i]!;
    for (let slot = instances[i - 1]?.type === type ? from : 0; slot < size; slot++) {
      const row = slot % depth, col = Math.floor(slot / depth);
      for (const o of poses.get(type)!) {
        if (row + o.h > depth || col + o.w > cols) continue;
        const squares = squaresUnder(o, row, col, cols);
        if (squares.some((k) => taken.has(k))) continue;
        for (const k of squares) taken.add(k);
        free -= squares.length;
        placed.push({ type, index, row, col, ...o });
        if (fill(i + 1, slot)) return true;
        placed.pop();
        for (const k of squares) taken.delete(k);
        free += squares.length;
      }
    }
    return false;
  };
  return fill(0, 0) ? placed : null;
}

export interface ShuffleOptions {
  /** Squares no piece may start over; their mirror images are kept clear too. */
  blocked?: readonly Square[];
  /** How many rows from its edge a side may use (never past the middle). */
  depth?: number;
  random: Random;
}

/**
 * A random opening in which neither side can win with its first turn. A roster too
 * tight for luck is packed; one that cannot fit at all gives way to the classic five.
 */
export function shuffledOpening(rules: Ruleset, roster: Roster | null, options: ShuffleOptions): Piece[] {
  const { rows, cols } = rules, { blocked = [], random } = options;
  const depth = Math.max(1, Math.min(options.depth ?? HOME_BAND, Math.floor(rows / 2)));
  const clear = blocked.flatMap((s) => [s, mirrorSquare(s, rows, cols)]).map((s) => s.row * cols + s.col);
  const army = roster?.length ? roster : CLASSIC_ROSTER;
  const instances = instancesOf(army).sort((a, b) => largestFootprint(b.type) - largestFootprint(a.type));

  let unsafe: Piece[] | null = null;
  for (let attempt = 0; attempt < SHUFFLES; attempt++) {
    const placed = scatter(instances, cols, depth, clear, random);
    if (!placed) continue;
    const pieces = bothSides(placed, rows, cols);
    if (safeToOpen(rules, pieces, depth)) return pieces;
    unsafe ??= pieces;
  }
  const packed = packHomeBand(army, cols, clear, depth);
  if (packed) {
    const pieces = bothSides(packed, rows, cols);
    if (!unsafe || safeToOpen(rules, pieces, depth)) return pieces;
  }
  if (unsafe) return unsafe;
  return roster ? shuffledOpening(rules, null, options) : classicOpening(rows, cols);
}

/**
 * An opening with some of a roster's pieces where they are told to stand and the others dealt round them. Null where there
 * is no room for that, or none that keeps either side from winning with its first turn.
 */
export function dealRound(
  rules: Ruleset, roster: Roster, stand: readonly Placement[], { blocked = [], depth: rowsIn = HOME_BAND, random }: ShuffleOptions, tries = SHUFFLES,
): Piece[] | null {
  const { rows, cols } = rules, depth = Math.max(1, Math.min(rowsIn, Math.floor(rows / 2)));
  const taken = [...blocked.flatMap((s) => [s, mirrorSquare(s, rows, cols)]).map((s) => s.row * cols + s.col), ...stand.flatMap((p) => squaresUnder(p, p.row, p.col, cols))];
  const rest = instancesOf(roster).filter((i) => !stand.some((p) => p.type === i.type && p.index === i.index))
    .sort((a, b) => largestFootprint(b.type) - largestFootprint(a.type));
  for (let attempt = 0; attempt < (rest.length ? tries : 1); attempt++) {
    const placed = scatter(rest, cols, depth, taken, random), pieces = placed && bothSides([...stand, ...placed], rows, cols);
    if (pieces && safeToOpen(rules, pieces, depth)) return pieces;
  }
  return null;
}

// ------------------------------------------------------------ special squares

/** Black holes keep out of both sides' back two rows. */
export const blackHoleRowAllowed = (row: number, rows: number): boolean => row >= 2 && row <= rows - 3;

/** Too close for two sets of holes: the way out of one could be the other. */
export const holesTouch = (a: Square, b: Square): boolean =>
  Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col)) <= 1;

/** Can every remaining square still be reached from every other in orthogonal steps? */
export function missingKeepsPath(missing: readonly Square[], rows: number, cols: number): boolean {
  const seen = new Set(missing.filter((m) => m.row >= 0 && m.row < rows && m.col >= 0 && m.col < cols).map((m) => m.row * cols + m.col));
  const total = rows * cols;
  if (seen.size >= total) return false;
  let start = 0;
  while (seen.has(start)) start++;
  seen.add(start);
  const queue = [start];
  const visit = (k: number) => { if (!seen.has(k)) { seen.add(k); queue.push(k); } };
  for (let k = queue.pop(); k !== undefined; k = queue.pop()) {
    if (k >= cols) visit(k - cols);
    if (k + cols < total) visit(k + cols);
    if (k % cols > 0) visit(k - 1);
    if (k % cols < cols - 1) visit(k + 1);
  }
  return seen.size === total;
}

export interface PickOptions {
  /** Squares of the other kind, which may not be shared. */
  avoid?: readonly Square[];
  /** Squares of this kind already chosen: kept, and first in the result. */
  existing?: readonly Square[];
  random: Random;
}

const at = (list: readonly Square[], s: Square): boolean => list.some((q) => q.row === s.row && q.col === s.col);
const covered = (pieces: readonly Piece[], { row, col }: Square): boolean =>
  pieces.some((p) => row >= p.row && row < p.row + p.h && col >= p.col && col < p.col + p.w);

type Pair = readonly [Square, Square];

/** A random free square and its mirror image, or null after a fair number of tries. */
function pickPair(
  pieces: readonly Piece[], rows: number, cols: number, avoid: readonly Square[], random: Random,
  rowAllowed: (row: number) => boolean, accept: (pair: Pair) => boolean,
): Pair | null {
  for (let i = 0; i < ATTEMPTS; i++) {
    const row = Math.floor(random() * rows);
    if (!rowAllowed(row)) continue;
    const a = { row, col: Math.floor(random() * cols) }, b = mirrorSquare(a, rows, cols);
    // The middle of an odd board is its own mirror image.
    if (a.row === b.row && a.col === b.col) continue;
    const pair = [a, b] as const;
    if (pair.some((s) => covered(pieces, s) || at(avoid, s)) || !accept(pair)) continue;
    return pair;
  }
  return null;
}

function pickPairs(count: number, existing: readonly Square[], next: (chosen: readonly Square[]) => Pair | null): Square[] {
  const out = [...existing];
  while (out.length < count * 2) {
    const pair = next(out);
    if (!pair) break;
    out.push(...pair);
  }
  return out;
}

/** Black holes up to `sets` mirrored pairs in all, or as many as there is room for. */
export const pickBlackHoles = (pieces: readonly Piece[], rows: number, cols: number, sets: number, o: PickOptions): Square[] =>
  pickPairs(sets, o.existing ?? [], (chosen) => pickPair(
    pieces, rows, cols, [...(o.avoid ?? []), ...chosen], o.random,
    (row) => blackHoleRowAllowed(row, rows),
    (pair) => !pair.some((s) => chosen.some((c) => holesTouch(s, c))),
  ));

/** Missing squares up to `pairs` mirrored pairs in all, never cutting the board in two. */
export const pickMissing = (pieces: readonly Piece[], rows: number, cols: number, pairs: number, o: PickOptions): Square[] =>
  pickPairs(pairs, o.existing ?? [], (chosen) => pickPair(
    pieces, rows, cols, [...(o.avoid ?? []), ...chosen], o.random,
    () => true,
    (pair) => missingKeepsPath([...chosen, ...pair], rows, cols),
  ));
