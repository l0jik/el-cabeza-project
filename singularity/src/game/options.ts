/**
 * A custom game as one plain value: which pieces, which laws, which board, how it
 * opens. The menu is generated from OPTIONS, edits go through `change`, anything
 * loaded from outside goes through `normalise`, and `resolve` makes it playable.
 */
import type { Laws, Piece, PieceType, Ruleset, Square } from '../core/types';
import { MAX_BOARD, MIN_BOARD, NO_LAWS, makeLaws } from '../core/types';
import type { Placement, Random, Roster } from './setup';
import {
  HOME_BAND, MAX_ARMY, blackHoleRowAllowed, bothSides, cabezaInDanger, classicOpening, dealRound, holesTouch, mirrorSquare, missingKeepsPath,
  packHomeBand, pickBlackHoles, pickMissing, placesOf, safeToOpen, shuffledIndices, shuffledOpening,
} from './setup';

// ------------------------------------------------------------------ the value

/** One square of a mirrored pair. A rolled one may be moved by the game, a marked one may not. */
export interface Spot extends Square { readonly random: boolean }

export type RuleId =
  | 'slide' | 'diagonalSlide' | 'shoving' | 'cantileverPivot' | 'threeActions'
  | 'splitMovement' | 'splitThree' | 'punto' | 'closedCorners';

/** Where a pivoting arm may go: never past the edge, past it and back, or left out there. */
export type PivotEdge = 'over' | 'swing' | 'stop';
export type Opening = 'standard' | 'shuffled' | 'byHand';
/** Rows a side may start in: its home rows (two dealt, three by hand) or its whole half. */
export type OpeningDepth = 'home' | 'half';

export interface GameOptions extends Readonly<Record<PieceType, number>>, Readonly<Record<RuleId, boolean>> {
  readonly shoveOnRolls: boolean;
  readonly shoveOwn: boolean;
  readonly shoveChain: boolean;
  readonly pivotEdge: PivotEdge;
  readonly cols: number;
  readonly rows: number;
  readonly opening: Opening;
  readonly openingDepth: OpeningDepth;
  readonly missingSquares: boolean;
  readonly missingPairs: number;
  readonly missingSpots: readonly Spot[];
  readonly blackHoleSquares: boolean;
  readonly holeSets: number;
  /** One hole of each set; the place in the list is the set's colour. */
  readonly holeSpots: readonly Spot[];
  readonly holeAnyExit: boolean;
}

export type OptionId = keyof GameOptions;
export type OptionValue = GameOptions[OptionId];

// ---------------------------------------------------------------- the metadata

export type OptionGroup = 'pieces' | 'rules' | 'board' | 'opening';

interface Info<K extends OptionId> {
  id: K;
  group: OptionGroup;
  /** What a reset sets, which is the classic game but for Punto. */
  default: GameOptions[K];
  /** Every one must hold for the option to mean anything. */
  dependsOn?: readonly { id: OptionId; is: readonly OptionValue[] }[];
}
type Matching<T> = { [K in OptionId]: GameOptions[K] extends T ? K : never }[OptionId];

export type ToggleInfo = Info<Matching<boolean>> & { kind: 'toggle' };
export type NumberInfo = Info<Matching<number>> & { kind: 'number'; min: number; max: number };
export type ChoiceInfo = Info<Matching<string>> & { kind: 'choice'; choices: readonly string[] };
/** Squares marked on the board, as many pairs as option `count` says. */
export type SquaresInfo = Info<Matching<readonly Spot[]>> & { kind: 'squares'; count: 'missingPairs' | 'holeSets' };
export type OptionInfo = ToggleInfo | NumberInfo | ChoiceInfo | SquaresInfo;

/** Two home rows of the widest board filled with the smallest piece. */
export const MAX_OF_A_KIND = 2 * MAX_BOARD;
export const MAX_MISSING_PAIRS = 5;
export const MAX_HOLE_SETS = 2;
/** Quick picks for the board's size. */
export const BOARD_PRESETS: readonly { cols: number; rows: number }[] = [8, 10, 12].map((n) => ({ cols: n, rows: n }));

const army = (id: PieceType, count: number): NumberInfo =>
  ({ id, group: 'pieces', kind: 'number', default: count, min: id === 'cabeza' ? 1 : 0, max: id === 'cabeza' ? 2 : MAX_OF_A_KIND });
const toggle = (group: OptionGroup, id: ToggleInfo['id'], dependsOn?: ToggleInfo['dependsOn'], on = false): ToggleInfo =>
  ({ id, group, kind: 'toggle', default: on, ...(dependsOn && { dependsOn }) });
const needs = (id: OptionId, ...is: OptionValue[]) => [{ id, is: is.length ? is : [true] }];

/** Every option, in the order a menu shows them. */
export const OPTIONS: readonly OptionInfo[] = [
  army('cabeza', 1), army('turrito', 1), army('flaco', 1), army('chato', 1), army('opa', 1),
  army('block1x3', 0), army('block1x4', 0), army('block2x3', 0), army('arcoChico', 0), army('arcoAlto', 0), army('arcoAncho', 0),
  // The ones that can pivot stand together, so a menu can point at them.
  army('codo', 0), army('hombro', 0), army('cruce', 0), army('bota', 0),
  army('rayo', 0), army('zeta', 0), army('zurdo', 0), army('diestro', 0),

  toggle('rules', 'slide'),
  toggle('rules', 'diagonalSlide'),
  toggle('rules', 'shoving'),
  toggle('rules', 'shoveOnRolls', needs('shoving')),
  toggle('rules', 'shoveOwn', needs('shoving')),
  toggle('rules', 'shoveChain', needs('shoving')),
  toggle('rules', 'cantileverPivot'),
  { id: 'pivotEdge', group: 'rules', kind: 'choice', default: 'over', choices: ['over', 'swing', 'stop'], dependsOn: needs('cantileverPivot') },
  toggle('rules', 'threeActions'),
  toggle('rules', 'splitMovement'),
  toggle('rules', 'splitThree'),
  toggle('rules', 'punto', undefined, true),
  toggle('rules', 'closedCorners'),

  { id: 'cols', group: 'board', kind: 'number', default: 10, min: MIN_BOARD, max: MAX_BOARD },
  { id: 'rows', group: 'board', kind: 'number', default: 10, min: MIN_BOARD, max: MAX_BOARD },
  toggle('board', 'missingSquares'),
  { id: 'missingPairs', group: 'board', kind: 'number', default: 1, min: 1, max: MAX_MISSING_PAIRS, dependsOn: needs('missingSquares') },
  { id: 'missingSpots', group: 'board', kind: 'squares', default: [], count: 'missingPairs', dependsOn: needs('missingSquares') },
  toggle('board', 'blackHoleSquares'),
  { id: 'holeSets', group: 'board', kind: 'number', default: 1, min: 1, max: MAX_HOLE_SETS, dependsOn: needs('blackHoleSquares') },
  { id: 'holeSpots', group: 'board', kind: 'squares', default: [], count: 'holeSets', dependsOn: needs('blackHoleSquares') },
  toggle('board', 'holeAnyExit', [...needs('blackHoleSquares'), ...needs('holeSets', 2)]),

  { id: 'opening', group: 'opening', kind: 'choice', default: 'standard', choices: ['standard', 'shuffled', 'byHand'] },
  { id: 'openingDepth', group: 'opening', kind: 'choice', default: 'home', choices: ['home', 'half'], dependsOn: needs('opening', 'shuffled', 'byHand') },
];

const PIECES = OPTIONS.filter((o) => o.group === 'pieces') as readonly (NumberInfo & { id: PieceType })[];
const RULES = OPTIONS.filter((o) => o.group === 'rules' && o.kind === 'toggle' && !o.dependsOn).map((o) => o.id as RuleId);

const collect = (value: (o: OptionInfo) => OptionValue): GameOptions =>
  Object.fromEntries(OPTIONS.map((o) => [o.id, value(o)])) as unknown as GameOptions;

/** What a reset gives: a starting point for custom games, with the opener's handicap on. */
export const DEFAULT_OPTIONS: GameOptions = Object.freeze(collect((o) => o.default));
/** The classic game: no law at all. */
export const CLASSIC_OPTIONS: GameOptions = Object.freeze({ ...DEFAULT_OPTIONS, punto: false });

/** Pieces that can ever stand balanced on one cube. */
export const PIVOT_CAPABLE: readonly PieceType[] = ['codo', 'hombro', 'cruce', 'bota', 'rayo', 'zeta', 'zurdo', 'diestro'];

/** Past this many a side the computer opponent plays noticeably worse. */
export const BIG_ARMY = 10;

export const totalPieces = (o: GameOptions): number => PIECES.reduce((n, p) => n + o[p.id], 0);

const applies = (o: GameOptions, info: OptionInfo): boolean =>
  (info.dependsOn ?? []).every(({ id, is }) => is.includes(o[id]));

// ------------------------------------------------------------- special squares

export type SpotKind = 'missing' | 'hole';
export type SpotProblem = 'off' | 'centre' | 'taken' | 'repeat' | 'backRow' | 'near' | 'wall';

const same = (a: Square, b: Square): boolean => a.row === b.row && a.col === b.col;
const spotsOf = (o: GameOptions, kind: SpotKind): readonly Spot[] => (kind === 'hole' ? o.holeSpots : o.missingSpots);
const spotCount = (o: GameOptions, kind: SpotKind): number => (kind === 'hole' ? o.holeSets : o.missingPairs);
const spotsOn = (o: GameOptions, kind: SpotKind): boolean => (kind === 'hole' ? o.blackHoleSquares : o.missingSquares);
const withSpots = (o: GameOptions, kind: SpotKind, spots: readonly Spot[]): GameOptions =>
  (kind === 'hole' ? { ...o, holeSpots: spots } : { ...o, missingSpots: spots });

const pairsOf = (spots: readonly Square[], rows: number, cols: number): Square[] =>
  spots.flatMap(({ row, col }) => [{ row, col }, mirrorSquare({ row, col }, rows, cols)]);

/** Every square a feature takes up, mirror images included; none while it is off. */
export const squaresOf = (o: GameOptions, kind: SpotKind): Square[] =>
  spotsOn(o, kind) ? pairsOf(spotsOf(o, kind), o.rows, o.cols) : [];

/** Why a square cannot be marked for a feature, given that feature's other spots; null if it can. */
export function spotProblem(o: GameOptions, kind: SpotKind, { row, col }: Square, others: readonly Square[] = []): SpotProblem | null {
  const { rows, cols } = o, spot = { row, col }, twin = mirrorSquare(spot, rows, cols);
  if (row < 0 || col < 0 || row >= rows || col >= cols) return 'off';
  if (same(spot, twin)) return 'centre';
  if (squaresOf(o, kind === 'hole' ? 'missing' : 'hole').some((s) => same(s, spot))) return 'taken';
  const kept = pairsOf(others, rows, cols);
  if (kept.some((s) => same(s, spot))) return 'repeat';
  if (kind === 'missing') return missingKeepsPath([...kept, spot, twin], rows, cols) ? null : 'wall';
  if (!blackHoleRowAllowed(row, rows)) return 'backRow';
  // A hole beside its own partner is as bad as one beside another set's: no way out on that side.
  return [...kept, twin].some((s) => holesTouch(s, spot)) ? 'near' : null;
}

/** The spots that can stand together, those marked by hand first in line for a place. */
function settleSpots(o: GameOptions, kind: SpotKind): Spot[] {
  const spots = spotsOf(o, kind), kept = new Set<Spot>();
  for (const random of [false, true]) for (const s of spots) {
    if (s.random === random && kept.size < spotCount(o, kind) && !spotProblem(o, kind, s, [...kept])) kept.add(s);
  }
  return spots.filter((s) => kept.has(s));
}

/** Sets of holes this board can take, with the marked ones where they are. */
function holeRoom(o: GameOptions): number {
  const marked = o.blackHoleSquares ? o.holeSpots.filter((s) => !s.random) : [];
  const more = (chosen: readonly Square[]): number => {
    if (chosen.length === MAX_HOLE_SETS) return chosen.length;
    let best = chosen.length;
    // The other half holds the same pairs over again.
    for (let row = 0; row < Math.ceil(o.rows / 2); row++) for (let col = 0; col < o.cols; col++) {
      if (!spotProblem(o, 'hole', { row, col }, chosen)) best = Math.max(best, more([...chosen, { row, col }]));
      if (best === MAX_HOLE_SETS) return best;
    }
    return best;
  };
  return more(marked);
}

const ROLLS = 60;

export interface FillOptions {
  /** Roll the random spots again instead of keeping them. */
  reroll?: boolean;
  /** Pieces that rolled spots must stay clear of: the standard opening, if not given. */
  clear?: readonly Piece[];
}

/**
 * Brings a feature's spots up to its count. Marked spots stay while they are valid,
 * rolled ones too, each in its own place in the list; the gaps are rolled. A board
 * without room gives fewer.
 */
export function fillSpots(o: GameOptions, kind: SpotKind, random: Random, { reroll = false, clear }: FillOptions = {}): GameOptions {
  const { rows, cols } = o, count = spotCount(o, kind);
  const slots: (Spot | null)[] = new Array<null>(count).fill(null);
  const taken = (list: readonly (Spot | null)[]) => list.filter((s) => s !== null);
  const pieces = clear ?? classicOpening(rows, cols);

  for (const rolled of reroll ? [false] : [false, true]) spotsOf(o, kind).forEach((s, i) => {
    if (s.random !== rolled || !slots.includes(null) || spotProblem(o, kind, s, taken(slots))) return;
    if (rolled && pairsOf([s], rows, cols).some((q) => under(pieces, q))) return;
    slots[i < count && !slots[i] ? i : slots.indexOf(null)] = s;
  });

  const avoid = squaresOf(o, kind === 'hole' ? 'missing' : 'hole');
  const pick = kind === 'hole' ? pickBlackHoles : pickMissing;
  let best = slots;
  for (let roll = 0; best.includes(null) && roll < ROLLS; roll++) {
    // On a tiny board the opening may be in the way; the pieces are then dealt round the squares.
    const off = clear || roll < ROLLS / 2 ? pieces : [];
    const list = [...slots];
    for (let i = 0; i < count; i++) {
      if (list[i]) continue;
      const others = taken(list), existing = pairsOf(others, rows, cols);
      const at = pick(off, rows, cols, others.length + 1, { avoid, existing, random })[existing.length];
      if (at && !spotProblem(o, kind, at, others)) list[i] = { ...at, random: true };
    }
    if (taken(list).length > taken(best).length) best = list;
  }
  return withSpots(o, kind, taken(best));
}

const under = (pieces: readonly Pick<Piece, 'row' | 'col' | 'w' | 'h'>[], { row, col }: Square): boolean =>
  pieces.some((p) => row >= p.row && row < p.row + p.h && col >= p.col && col < p.col + p.w);

/** Fills a feature's spots clear of the pieces on the board, if there are any, and under them only where there is no other room. */
const fillRound = (o: GameOptions, kind: SpotKind, random: Random, on: Start | undefined, reroll = false): GameOptions =>
  (on ? fillSpots(fillSpots(o, kind, random, { reroll, clear: standing(on, o) }), kind, random, { clear: [] }) : fillSpots(o, kind, random, { reroll }));

/** The Random button: rolls again what was rolled, or everything if all was marked by hand. */
export function rerollSpots(o: GameOptions, kind: SpotKind, random: Random, on?: Start): GameOptions {
  const spots = spotsOf(o, kind), allMarked = spots.length >= spotCount(o, kind) && spots.every((s) => !s.random);
  return fillRound(allMarked ? withSpots(o, kind, []) : o, kind, random, on, true);
}

/** Rolls every random spot afresh and keeps the marked ones: a preset or a new size made ready. */
export function rerollAll(o: GameOptions, random: Random, on?: Start): GameOptions {
  // Holes are harder to place, so they go first, without minding squares about to move.
  let out = withSpots(o, 'missing', o.missingSpots.filter((s) => !s.random));
  for (const kind of ['hole', 'missing'] as const) if (spotsOn(out, kind)) out = fillRound(out, kind, random, on, true);
  return out;
}

// ------------------------------------------------------------- making it valid

/** Why an option, or one value of it, does nothing or cannot be had as things stand. */
export interface Unavailable {
  id: OptionId;
  /** Only this value is ruled out. */
  value?: OptionValue;
  /**
   * `needs`: it is a setting of `needs`, which is off (or has another value).
   * `customArmy`, `squaresInTheWay`: the pieces will be dealt at random instead.
   * `noRoom`: this board cannot take that many black holes.
   */
  code: 'needs' | 'customArmy' | 'squaresInTheWay' | 'noRoom';
  needs?: OptionId;
}

export interface Normalised { options: GameOptions; unavailable: Unavailable[] }

const asSpots = (v: unknown): Spot[] => (Array.isArray(v) ? v : [])
  .filter((s) => s && Number.isInteger(s.row) && Number.isInteger(s.col))
  .map((s) => ({ row: s.row, col: s.col, random: !!s.random }));

/** Known keys only, each of its own type and within its own limits. */
function readValues(raw: unknown): GameOptions {
  const from = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return collect((info) => {
    const v = from[info.id];
    switch (info.kind) {
      case 'toggle': return typeof v === 'boolean' ? v : info.default;
      case 'number': return typeof v === 'number' && Number.isFinite(v) ? Math.max(info.min, Math.min(info.max, Math.round(v))) : info.default;
      case 'choice': return info.choices.includes(v as string) ? (v as PivotEdge | Opening | OpeningDepth) : info.default;
      case 'squares': return asSpots(v);
    }
  });
}

function settle(values: GameOptions): Normalised {
  let o = values;
  // Three pieces a turn takes three points, and replaces two pieces a turn.
  if (o.splitThree) o = { ...o, threeActions: true, splitMovement: false };
  if (o.shoving && !o.shoveOnRolls) o = { ...o, slide: true };
  // Where both features claim a square, the missing square keeps it.
  o = { ...o, missingSpots: settleSpots({ ...o, blackHoleSquares: false }, 'missing') };
  o = { ...o, holeSpots: settleSpots(o, 'hole') };
  const room = holeRoom(o);
  if (o.holeSets > room && o.blackHoleSquares) {
    o = { ...o, blackHoleSquares: room > 0, holeSets: Math.max(1, room) };
    o = { ...o, holeSpots: settleSpots(o, 'hole') };
  }
  return { options: o, unavailable: unavailableIn(o, room) };
}

function unavailableIn(o: GameOptions, room: number): Unavailable[] {
  const out: Unavailable[] = [];
  for (const { id, dependsOn } of OPTIONS) {
    const unmet = dependsOn?.find((d) => !d.is.includes(o[d.id]));
    if (unmet) out.push({ id, code: 'needs', needs: unmet.id });
  }
  if (room === 0) out.push({ id: 'blackHoleSquares', value: true, code: 'noRoom' });
  else if (room < MAX_HOLE_SETS) out.push({ id: 'holeSets', value: MAX_HOLE_SETS, code: 'noRoom' });
  if (!classicArmy(o)) out.push({ id: 'opening', value: 'standard', code: 'customArmy' });
  else if (openingBlocked(o)) out.push({ id: 'opening', value: 'standard', code: 'squaresInTheWay' });
  return out;
}

/** Any value at all (a saved game, half a value, rubbish) as valid options. */
export const normalise = (raw: unknown): Normalised => settle(readValues(raw));

// --------------------------------------------------------------------- editing

/** Sets one option and everything that goes with it, as a press in the menu does. Squares are rolled clear of the pieces `on` the board. */
export function change<K extends OptionId>(o: GameOptions, id: K, value: GameOptions[K], random: Random, on?: Start): GameOptions {
  let next = readValues({ ...o, [id]: value });
  if (id === 'splitMovement' && next.splitMovement) next = { ...next, splitThree: false };
  if (id === 'threeActions' && !next.threeActions) next = { ...next, splitThree: false };
  // With slides gone, a shove on slides only would never happen.
  if (id === 'slide' && !next.slide && next.shoving) next = { ...next, shoveOnRolls: true };
  if ((id === 'missingSquares' || id === 'missingPairs' || id === 'missingSpots') && next.missingSquares) next = fillRound(next, 'missing', random, on);
  if ((id === 'blackHoleSquares' || id === 'holeSets' || id === 'holeSpots') && next.blackHoleSquares) next = fillRound(next, 'hole', random, on);
  if ((id === 'rows' || id === 'cols') && next[id] !== o[id]) next = rerollAll(next, random, on);
  return settle(next).options;
}

/** With either of the two ways to split a turn, since only one can be on. */
export const allRulesOn = (o: GameOptions): boolean =>
  RULES.every((id) => o[id] || (id === 'splitMovement' && o.splitThree) || (id === 'splitThree' && o.splitMovement));

/** Every rule at once. The board's own features and the rules' settings are left as they are. */
export function setAllRules(o: GameOptions, on: boolean): GameOptions {
  const all = Object.fromEntries(RULES.map((id) => [id, on])) as Record<RuleId, boolean>;
  return settle({ ...o, ...all, splitThree: on && !o.splitMovement }).options;
}

// ------------------------------------------------------------------- comparing

/** Settings of anything switched off put back to their defaults, so that only differences that matter are left. */
export function effective(o: GameOptions): GameOptions {
  // Setting out by hand begins from the standard opening and is not a rule of the game.
  const played: GameOptions = o.opening === 'byHand' ? { ...o, opening: 'standard' } : o;
  return collect((info) => (applies(played, info) ? played[info.id] : info.default));
}

export interface Change { id: OptionId; value: OptionValue }

/** What makes this game different from the classic one, in menu order. */
export function summary(o: GameOptions): Change[] {
  const e = effective(o);
  return OPTIONS.filter((i) => i.kind !== 'squares' && e[i.id] !== CLASSIC_OPTIONS[i.id]).map(({ id }) => ({ id, value: e[id] }));
}

export const isClassic = (o: GameOptions): boolean => summary(normalise(o).options).length === 0;

/** Equal for two games with the same rules: rolled squares, and the order of marked ones, do not count. */
export function rulesKey(o: GameOptions): string {
  const e = effective(normalise(o).options);
  const marked = (spots: readonly Spot[]) => spots.filter((s) => !s.random).map((s) => {
    // Either square of a pair may have been the one that was marked.
    const twin = mirrorSquare(s, e.rows, e.cols);
    return Math.min(s.row * e.cols + s.col, twin.row * e.cols + twin.col);
  }).sort((a, b) => a - b);
  return JSON.stringify({ ...e, missingSpots: marked(e.missingSpots), holeSpots: marked(e.holeSpots) });
}

// ------------------------------------------------------------ do the pieces fit

const rosterOf = (o: GameOptions): Roster =>
  PIECES.filter((p) => o[p.id] > 0).map((p) => ({ type: p.id, count: o[p.id] }));

const classicArmy = (o: GameOptions): boolean => PIECES.every((p) => o[p.id] === p.default);

const specialSquares = (o: GameOptions): Square[] => [...squaresOf(o, 'missing'), ...squaresOf(o, 'hole')];

const blocksOpening = (o: GameOptions, squares: readonly Square[]): boolean => {
  const pieces = classicOpening(o.rows, o.cols);
  return squares.some((s) => under(pieces, s));
};
const openingBlocked = (o: GameOptions): boolean => blocksOpening(o, specialSquares(o));

/** Does chance say where the pieces stand? If not, they stand in the standard formation. */
export const isDealt = (o: GameOptions): boolean => o.opening === 'shuffled' || !classicArmy(o) || openingBlocked(o);

const halfOf = (o: GameOptions): number => Math.floor(o.rows / 2);

const HAND_ROWS = 3;

/** Rows from its own edge in which a side's pieces must find room. */
export function startRows(o: GameOptions): number {
  if (o.opening !== 'standard' && o.openingDepth === 'half') return halfOf(o);
  return Math.min(o.opening === 'byHand' ? HAND_ROWS : HOME_BAND, halfOf(o));
}

const packs = (o: GameOptions, depth: number, blocked: readonly Square[], cols = o.cols): boolean =>
  packHomeBand(rosterOf(o), cols, blocked.map((s) => s.row * cols + s.col), depth) !== null;

const markedSquares = (o: GameOptions): Square[] => specialSquares({
  ...o, missingSpots: o.missingSpots.filter((s) => !s.random), holeSpots: o.holeSpots.filter((s) => !s.random),
});

/** Rows the pieces are dealt into, or null if they do not fit. Rolled squares make way for pieces. */
function layoutRows(o: GameOptions): number | null {
  if (totalPieces(o) > MAX_ARMY) return null;
  const most = startRows(o), marked = markedSquares(o);
  // The standard formation stands three deep, so it can fit where a deal into the home rows does not.
  if (o.opening !== 'shuffled' && classicArmy(o) && !blocksOpening(o, marked)) return Math.min(HOME_BAND, most);
  if (o.opening === 'shuffled' && o.openingDepth === 'half') return packs(o, most, marked) ? most : null;
  // An army to be set out by hand is dealt no deeper than it needs.
  for (let depth = Math.min(HOME_BAND, most); depth <= most; depth++) if (packs(o, depth, marked)) return depth;
  return null;
}

export interface Fit {
  fits: boolean;
  /** More pieces than any board may hold (MAX_ARMY a side), whatever room there is. */
  tooMany: boolean;
  /** Rows each side has to start in. */
  rows: number;
  /** When they do not fit: the narrowest board that would do (marked squares aside), or null if none would. */
  narrowest: number | null;
  /** When they do not fit: they would, anywhere in each side's half. */
  fitsInHalf: boolean;
}

/** Will the pieces go on the board? Searches, so not for every frame. The game cannot start until they do. */
export function fit(o: GameOptions): Fit {
  const rows = startRows(o), tooMany = totalPieces(o) > MAX_ARMY, fits = layoutRows(o) !== null;
  if (fits || tooMany) return { fits, tooMany, rows, narrowest: null, fitsInHalf: false };
  let narrowest: number | null = null;
  for (let cols = MIN_BOARD; cols <= MAX_BOARD && narrowest === null; cols++) if (packs(o, rows, [], cols)) narrowest = cols;
  return { fits, tooMany, rows, narrowest, fitsInHalf: rows < halfOf(o) && packs(o, halfOf(o), markedSquares(o)) };
}

export interface Warning { id: OptionId; code: 'pivotNeedsPiece' | 'opaShoveNeedsThree' | 'bigArmy' }

/** Choices that are allowed but cannot do what the player may expect. */
export function warnings(o: GameOptions): Warning[] {
  const out: Warning[] = [];
  if (totalPieces(o) > BIG_ARMY) out.push({ id: 'cabeza', code: 'bigArmy' });
  if (o.shoving && o.shoveOnRolls && o.opa > 0 && !o.threeActions) out.push({ id: 'shoving', code: 'opaShoveNeedsThree' });
  if (o.cantileverPivot && !PIVOT_CAPABLE.some((p) => o[p] > 0)) out.push({ id: 'cantileverPivot', code: 'pivotNeedsPiece' });
  return out;
}

// -------------------------------------------------------------- starting a game

function lawsOf(o: GameOptions): Laws {
  const e = effective(o);
  const laws = Object.fromEntries(RULES.map((id) => [id, e[id]])) as Pick<Laws, RuleId>;
  const { shoveOnRolls, shoveOwn, shoveChain } = e.shoving ? e : NO_LAWS;
  return makeLaws({
    ...laws, shoveOnRolls, shoveOwn, shoveChain,
    blackHoleSquares: e.blackHoleSquares, holeAnyExit: e.holeAnyExit,
    pivotPastEdge: e.pivotEdge === 'swing', pivotStopPastEdge: e.pivotEdge === 'stop',
  });
}

const rulesOf = (o: GameOptions): Ruleset => ({
  rows: o.rows, cols: o.cols, laws: lawsOf(o), blackHoles: squaresOf(o, 'hole'), missing: squaresOf(o, 'missing'),
});

export interface Start { rules: Ruleset; pieces: Piece[] }

const fillAll = (o: GameOptions, random: Random, clear?: readonly Piece[]): GameOptions => {
  let out = o;
  for (const kind of ['hole', 'missing'] as const) if (spotsOn(out, kind)) out = fillSpots(out, kind, random, clear ? { clear } : {});
  return out;
};

const SAFE_ROLLS = 20;
/** How many different handfuls of pieces are asked to make way before a bigger one is. */
const WAYS = 40;

/**
 * The game these options describe, ready to play. For an opening set by hand it is
 * the layout to begin arranging from. Throws a RangeError if the pieces do not fit
 * (see `fit`), rather than quietly starting a game nobody asked for.
 */
export function resolve(options: GameOptions, random: Random): Start {
  const chosen = normalise(options).options, depth = layoutRows(chosen);
  if (depth === null) throw new RangeError('pieces do not fit');

  const o = fillAll(chosen, random), rules = rulesOf(o);
  if (!isDealt(o)) return { rules, pieces: classicOpening(o.rows, o.cols) };
  const blocked = specialSquares(o);
  if (packs(o, depth, blocked)) return { rules, pieces: shuffledOpening(rules, rosterOf(o), { blocked, depth, random }) };

  // The rolled squares left the army no room: deal it first and roll them round it.
  const bare = { ...o, missingSpots: chosen.missingSpots.filter((s) => !s.random), holeSpots: chosen.holeSpots.filter((s) => !s.random) };
  const pieces = shuffledOpening(rulesOf(bare), rosterOf(o), { blocked: specialSquares(bare), depth, random });
  let last = rulesOf(fillAll(bare, random, pieces));
  // A hole can open a short way to a Cabeza that was safe without it.
  for (let i = 0; i < SAFE_ROLLS && cabezaInDanger(last, pieces, 'light'); i++) last = rulesOf(fillAll(bare, random, pieces));
  return { rules: last, pieces };
}

/**
 * The pieces of a start that can stay where they are under these options: as many of each as there still are, those that
 * are on the board and in the rows their side starts in. The board grows and shrinks evenly at both sides.
 */
function standing(was: Start, o: GameOptions): Piece[] {
  // The standard formation stands three deep, and may go on standing there with others beside it.
  const by = Math.floor(o.cols / 2) - Math.floor(was.rules.cols / 2), rows = o.opening === 'shuffled' ? startRows(o) : Math.max(startRows(o), Math.min(HAND_ROWS, halfOf(o)));
  return bothSides(placesOf(was.pieces).map((p) => ({ ...p, col: p.col + by }))
    .filter((p) => p.index < o[p.type] && p.col >= 0 && p.col + p.w <= o.cols && p.row + p.h <= rows), o.rows, o.cols);
}

/**
 * The game after a change of its options, with no more of the last start changed than has to be: a rule moves nothing. A
 * piece finds a new place if it is new, if a square marked by hand is under it, or if the board has shrunk away from it;
 * the Cabezas, if one could now be lost on the first turn. In a crowd, others make way for it, as few as will do. Throws
 * as `resolve` does.
 */
export function adjust(options: GameOptions, was: Start, random: Random): Start {
  const chosen = normalise(options).options, depth = layoutRows(chosen);
  if (depth === null) throw new RangeError('pieces do not fit');

  const formation = chosen.opening !== 'shuffled' && classicArmy(chosen) && !blocksOpening(chosen, markedSquares(chosen));
  const there = formation ? classicOpening(chosen.rows, chosen.cols) : standing(was, chosen);
  const o = fillAll(fillAll(chosen, random, there), random, []), rules = rulesOf(o), blocked = specialSquares(o);
  const stay = placesOf(there).filter((p) => !blocked.some((s) => under([p], s))), all = stay.length === totalPieces(o);
  if (all && formation) return { rules, pieces: there };
  const key = (places: readonly Placement[]) => JSON.stringify([...places].sort((a, b) => (a.type === b.type ? a.index - b.index : a.type < b.type ? -1 : 1)));
  // Where no start is safe, one that wasn't before is as good as any.
  if (all && o.rows === was.rules.rows && key(stay) === key(placesOf(was.pieces)) && o.cols === was.rules.cols
    && (safeToOpen(rules, was.pieces, depth) || !safeToOpen(was.rules, was.pieces, depth))) return { rules, pieces: was.pieces };
  const round = (kept: readonly Placement[], tries?: number): Piece[] | null => dealRound(rules, rosterOf(o), kept, { blocked, depth, random }, tries);
  let pieces = round(stay) ?? round(stay.filter((p) => p.type !== 'cabeza'));
  for (let go = 1; !pieces && go < stay.length; go = Math.ceil(go * 1.4)) {
    for (let way = 0; !pieces && way < WAYS; way++) { const out = new Set(shuffledIndices(stay.length, random).slice(0, go)); pieces = round(stay.filter((_, i) => !out.has(i)), 4); }
  }
  return pieces ? { rules, pieces } : resolve(o, random);
}

/** The options with every rolled square where the board has it: some are rolled again to make room for the pieces. */
export function asDealt(o: GameOptions, rules: Ruleset): GameOptions {
  let out = o;
  for (const [kind, squares] of [['hole', rules.blackHoles], ['missing', rules.missing]] as const) {
    if (!spotsOn(o, kind)) continue;
    const spots = squares.filter((_, i) => i % 2 === 0).map((s): Spot => ({ ...s, random: !spotsOf(o, kind).some((m) => !m.random && same(m, s)) }));
    if (JSON.stringify(spots) !== JSON.stringify(spotsOf(o, kind))) out = withSpots(out, kind, spots);
  }
  return out;
}

// ------------------------------------------------------------------- the words

export interface OptionText {
  label: string;
  text: string;
  /** Names (and explanations) of a choice's values, or of a toggle's two states. */
  values?: Readonly<Record<string, { label: string; text?: string }>>;
}

export const OPTION_TEXT: Readonly<Record<OptionId, OptionText>> = {
  cabeza: { label: 'Cabeza', text: 'The one to protect. Steps one square any way.' },
  turrito: { label: 'Turrito', text: '1 cube. Rolls one square.' },
  flaco: { label: 'Flaco', text: '2 cubes long. Tips up to stand, and back down.' },
  chato: { label: 'Chato', text: 'A 1×2 slab, 2 tall.' },
  opa: { label: 'Opa', text: 'The big 2×2×2 cube. Rolls two squares; 2 actions.' },
  block1x3: { label: '1×3 Block', text: '3 cubes in a row.' },
  block1x4: { label: '1×4 Block', text: '4 cubes in a row.' },
  block2x3: { label: '2×3 Block', text: 'A 2×3 slab of 6 cubes.' },
  arcoChico: { label: 'Arco Chico', text: '5 cubes, 3 wide and 2 tall, with an opening 1 wide that shelters a Cabeza.' },
  arcoAlto: { label: 'Arco Alto', text: '7 cubes, 3 wide and 3 tall, with an opening 1 wide and 2 tall that shelters a Cabeza.' },
  arcoAncho: { label: 'Arco Ancho', text: '6 cubes, 4 wide and 2 tall, with an opening 2 wide that shelters a Cabeza.' },
  codo: { label: 'Codo', text: '3 cubes in an L. Its overhang can shelter a Cabeza.' },
  hombro: { label: 'Hombro', text: '4 cubes: a Codo with one standing on its corner.' },
  cruce: { label: 'Cruce', text: '4 cubes in a T.' },
  bota: { label: 'Bota', text: '4 cubes in an L: a Codo with one more on an arm.' },
  rayo: { label: 'Rayo', text: '4 cubes in an S.' },
  zeta: { label: 'Zeta', text: '5 cubes in a Z.' },
  zurdo: { label: 'Zurdo', text: '4 cubes twisting left, the Diestro in a mirror.' },
  diestro: { label: 'Diestro', text: '4 cubes twisting right, the Zurdo in a mirror.' },

  slide: { label: 'Orthogonal slide', text: 'Move a piece one open square along its row or column without tipping it, for 2 actions.' },
  diagonalSlide: { label: 'Diagonal slide', text: 'Move a piece one open square corner to corner without tipping it, for 2 actions. Never shoves.' },
  shoving: { label: 'Shoving', text: 'Moving into pieces with fewer cubes, all together, pushes them along, for 1 action more.' },
  shoveOnRolls: {
    label: 'Shoves on', text: 'Which moves shove: with slides only, a roll into a piece is just blocked.',
    values: { true: { label: 'Slides and rolls' }, false: { label: 'Slides only' } },
  },
  shoveOwn: {
    label: 'Shoves push', text: 'Whether a shove may push your own pieces, or one of them in the way blocks the move.',
    values: { true: { label: 'All pieces' }, false: { label: 'Only opponents' } },
  },
  shoveChain: {
    label: 'Pieces behind', text: 'Whether pieces behind the ones pushed are pushed along too, as long as all of it together has fewer cubes than the piece pushing.',
    values: { true: { label: 'Pushed too' }, false: { label: 'Block' } },
  },
  cantileverPivot: { label: 'Cantilever pivot', text: 'A piece standing on one cube turns a quarter turn round it, for 1 action.' },
  pivotEdge: {
    label: "The board's edge", text: "Whether a piece may swing, or stop, out past the board's edge.",
    values: {
      over: { label: 'Over the board', text: 'A piece turns only where its arm stays over the board.' },
      swing: { label: 'Swing past the edge', text: 'Where a quarter turn would leave its arm out past the edge, it can go on round, a half turn the long way (2 actions), as long as it stops over the board.' },
      stop: { label: 'Stop past the edge', text: 'Any part of a piece held up in the air may stay out past the edge, as long as every cube standing on the board is on a square of it.' },
    },
  },
  threeActions: { label: '3 actions per turn', text: '3 actions a turn instead of 2.' },
  splitMovement: { label: 'Split movement, 2 pieces', text: "Spend a turn's actions on up to two pieces." },
  splitThree: { label: 'Split movement, 3 pieces', text: "Spend a turn's 3 actions on up to three pieces, one action each. Brings 3 actions per turn." },
  punto: { label: 'Punto (komi)', text: "The side that opens has one action fewer on the game's first turn, to blunt the first strike." },
  closedCorners: {
    label: 'Closed corners', text: "On: a Cabeza can't pass diagonally between two pieces that touch at their corners. Off: it can slip between them.",
  },

  cols: { label: 'Width', text: 'Across a home row.' },
  rows: { label: 'Length', text: 'From one side to the other.' },
  missingSquares: { label: 'Missing squares', text: 'Pairs of squares cut out of the board.' },
  missingPairs: { label: 'Pairs', text: 'Random unless you mark them.' },
  missingSpots: { label: 'Mark them', text: 'Mark the squares to cut out; each has a partner on the other half.' },
  blackHoleSquares: { label: 'Singularity squares', text: 'Two linked squares: a one-square piece that goes in one comes out beside the other. Ends the turn.' },
  holeSets: {
    label: 'Sets', text: 'How many pairs, each with one singularity on each half of the board.',
    values: {
      1: { label: '1', text: 'A piece that goes into one comes out of the other, one square past it on the same side it went in from, and its turn ends.' },
      2: { label: '2', text: 'A piece that goes into a singularity may come out of either one on the other half: you choose which.' },
    },
  },
  holeSpots: { label: 'Place them', text: 'Place the singularities; each has a partner on the other half.' },
  holeAnyExit: {
    label: 'Exit from any other singularity', text: 'Where a piece may come out when there are two sets.',
    values: {
      true: { label: 'On', text: 'Can exit from any other singularity on the board.' },
      false: { label: 'Off', text: 'Can only exit from singularities on the other half of the board.' },
    },
  },

  opening: {
    label: 'Opening', text: 'How the pieces are set out before the first move.',
    values: {
      standard: { label: 'Standard', text: 'The classic formation, in the middle of each home row.' },
      shuffled: { label: 'Shuffled start', text: 'The pieces set out in a random order.' },
      byHand: { label: 'Place pieces manually', text: 'Place your pieces yourself before the game; the other side mirrors yours.' },
    },
  },
  openingDepth: {
    label: 'Pieces in', text: "How far from its own edge a side's pieces may start.",
    values: {
      home: { label: 'Home rows', text: 'The two home rows, or the back three when you place them yourself.' },
      half: { label: 'Anywhere in your half', text: "Anywhere in each side's own half, up to the middle line." },
    },
  },
};
