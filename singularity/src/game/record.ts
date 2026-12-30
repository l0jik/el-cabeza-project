/**
 * Games as text: the replay code (shared with the original game, which must be able
 * to read ours and we its), the plain move log, and the autosave of a game in progress.
 *
 * Nothing read here is trusted. A game comes back only by being played through Match,
 * so whatever a paste or a save claims, the result is a game the rules allow.
 */
import {
  EXIT, SLIDE, exitOf, isPivot, isSlide, keyName, plainKey, PIVOT_CCW, PIVOT_CW, PIVOT_HALF,
} from '../core/directions';
import { ORIENTATIONS, PIECE_NAMES } from '../core/pieces';
import { allTurns, parseVox, voxKey } from '../core/poses';
import type { Laws, Piece, PieceType, Player, Ruleset, Square } from '../core/types';
import { MAX_BOARD, MIN_BOARD, NO_LAWS, makeLaws, opponentOf } from '../core/types';
import type { MatchSetup, Status, Step, Turn } from './match';
import { Match } from './match';
import { MAX_ARMY, classicOpening } from './setup';

export const REPLAY_TAG = 'ECR1.';

export interface StepKey { id: string; key: number }

/** Optional facts about a game that its moves do not tell. The original ignores them. */
export interface RecordMeta {
  /** The side the person who copied it was playing. */
  you?: Player;
  /** Who they played: a level's id, say. */
  foe?: string;
  world?: string;
  /** When, in milliseconds since 1970. */
  at?: number;
}

export type ProblemCode =
  | 'after-turn' | 'after-end' | 'no-piece' | 'wrong-side' | 'second-piece' | 'illegal-move'
  | 'cannot-pass' | 'wrong-result';

/** Why a record stops making sense, and where (both 0-based). The turns before it still play. */
export interface Problem { code: ProblemCode; turn: number; step: number; id?: string; key?: number }

export interface Replay {
  setup: MatchSetup;
  /** The turns that hold up under the rules; an empty one is a pass. */
  turns: StepKey[][];
  /** How the game stands after them, as played, not as claimed. */
  result: Status;
  /** The game was stopped in the middle of its last turn. */
  unfinished: boolean;
  /** How many turns the text had, good or bad. */
  total: number;
  problem: Problem | null;
  /** `log`: read from the bare moves, on the standard start, with the laws they imply. */
  source: 'code' | 'log';
  /** There was a code as well, but it could not be read. */
  codeDamaged: boolean;
  meta: RecordMeta;
}

export type ReplayError = 'no-moves' | 'damaged' | 'bad-setup' | 'three-sides' | 'same-side' | 'bad-turn';
export interface Unreadable { error: ReplayError; problem?: Problem; turn?: number }

export interface SideNames { dark: string; light: string }

// ------------------------------------------------------------------ the code

/** In the original's order, so that the same game gives the same code in both. */
const LISTED_LAWS = [
  'splitMovement', 'splitThree', 'slide', 'diagonalSlide', 'blackHoleSquares', 'cantileverPivot', 'threeActions',
  'shoving', 'shoveChain', 'punto', 'holeAnyExit', 'pivotPastEdge', 'closedCorners', 'pivotStopPastEdge',
] as const satisfies readonly (keyof Laws)[];

const KEYS = new Map<string, number>();
for (let exit = 0; exit < 3; exit++) {
  for (let k = 0; k <= PIVOT_CCW + PIVOT_HALF; k++) KEYS.set(keyName(k + exit * EXIT), k + exit * EXIT);
}

const STOPPED = 1, STOPPED_MID_TURN = 2;

/** The fields after `r` are ours; the original skips fields it does not know. */
interface Packed {
  v: 1;
  b: [number, number];
  l: string[];
  s?: 0;
  o?: 0;
  h: [number, number][];
  m: [number, number][];
  p: (string | number)[][];
  f: 'd' | 'l';
  t: string[];
  r?: 'd' | 'l';
  /** How many turns had been played before each pass, as `t` cannot hold an empty turn. */
  x?: number[];
  /** Stopped by hand: between turns, or during the last one. */
  e?: typeof STOPPED | typeof STOPPED_MID_TURN;
  i?: RecordMeta;
}

const initial = (p: Player): 'd' | 'l' => (p === 'light' ? 'l' : 'd');
const pair = (s: Square): [number, number] => [s.row, s.col];

function packSteps(opening: readonly Piece[], steps: readonly StepKey[]): string {
  return steps.map((s) => `${opening.findIndex((p) => p.id === s.id)}${keyName(s.key)}`).join('.');
}

function pack(match: Match, meta: RecordMeta): Packed {
  const { rules: { rows, cols, laws, blackHoles, missing }, opening, turns, status } = match;
  const passes = turns.flatMap((t, i) => (t.steps.length ? [] : [i]));
  const known = cleanMeta(meta);
  return {
    v: 1,
    b: [rows, cols],
    l: LISTED_LAWS.filter((k) => laws[k]),
    ...(laws.shoveOnRolls ? {} : { s: 0 }),
    ...(laws.shoveOwn ? {} : { o: 0 }),
    h: blackHoles.map(pair),
    m: missing.map(pair),
    p: opening.map((p) => [p.id, p.type, p.owner, p.row, p.col, p.w, p.h, p.z, ...(p.vox ? [p.vox] : [])]),
    f: initial(match.first),
    t: turns.filter((t) => t.steps.length).map((t) => packSteps(opening, t.steps)),
    ...(status.kind === 'won' ? { r: initial(status.winner) } : {}),
    ...(passes.length ? { x: passes } : {}),
    ...(status.kind === 'ended' ? { e: turns.at(-1)?.end === 'abandoned' ? STOPPED_MID_TURN : STOPPED } : {}),
    ...(Object.keys(known).length ? { i: known } : {}),
  };
}

/** The game's finished turns as a code. A turn still in progress is left out. */
export function encodeMatch(match: Match, meta: RecordMeta = {}): string {
  return REPLAY_TAG + toBase64Url(JSON.stringify(pack(match, meta)));
}

function toBase64Url(s: string): string {
  let bytes = '';
  for (const b of new TextEncoder().encode(s)) bytes += String.fromCharCode(b);
  return btoa(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): string {
  const bytes = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bytes, (c) => c.charCodeAt(0)));
}

const parseJson = (s: string): unknown => { try { return JSON.parse(s); } catch { return undefined; } };

// ---------------------------------------------------- finding it in a paste

/** Things messengers slip into long words: soft hyphens, zero-width spaces and joiners. */
const INVISIBLE = /[\u00ad\u200b-\u200d\u2060\ufeff]/g;
const MAX_TRIES = 64;

/**
 * The JSON of the first code in the text that reads as JSON, undefined if none does,
 * or null if there is no code at all. A code may be wrapped over several lines, and
 * other words may follow it, so pieces are joined on one at a time until it parses.
 */
function findCode(text: string): unknown {
  let tries = 0;
  const [, ...after] = text.split(REPLAY_TAG);
  if (!after.length) return null;
  for (const rest of after) {
    let code = '';
    for (const word of rest.matchAll(/[\s>|]*([A-Za-z0-9_-]+)([^\s>|]?)/gy)) {
      code += word[1]!;
      if (closesObject(code) && tries++ < MAX_TRIES) {
        const json = parseJson(fromBase64Url(code));
        if (json !== undefined) return json;
      }
      if (word[2]) break;
    }
  }
  return undefined;
}

/** Is `}` the last byte? Cheap, and spares decoding every unfinished prefix. */
function closesObject(code: string): boolean {
  const spare = code.length % 4;
  return spare !== 1 && fromBase64Url(code.slice(-(spare || 4))).endsWith('}');
}

// ---------------------------------------------------------- reading the code

interface Unpacked { setup: MatchSetup; turns: StepKey[][]; stopped: number; claimed: Player | null; meta: RecordMeta }

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isInt = (x: unknown): x is number => Number.isInteger(x);
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const player = (x: unknown): Player | null => (x === 'l' ? 'light' : x === 'd' ? 'dark' : null);

function unpack(json: unknown): Unpacked | 'damaged' | 'bad-setup' {
  if (!isObject(json) || json.v !== 1 || !Array.isArray(json.p) || !Array.isArray(json.t)) return 'damaged';
  const [rows, cols] = list(json.b), first = player(json.f);
  if (!isInt(rows) || !isInt(cols) || !first) return 'damaged';

  const pieces: Piece[] = [];
  for (const row of json.p) {
    const piece = unpackPiece(row);
    if (typeof piece === 'string') return piece;
    pieces.push(piece);
  }
  const turns: StepKey[][] = [];
  for (const t of json.t) {
    const steps = unpackSteps(pieces, t);
    if (!steps?.length) return 'damaged';
    turns.push(steps);
  }
  for (const at of list(json.x)) {
    if (!isInt(at) || at < 0 || at > turns.length) return 'damaged';
    turns.splice(at, 0, []);
  }

  const on: Partial<Laws> = { shoveOnRolls: json.s !== 0, shoveOwn: json.o !== 0 };
  for (const k of LISTED_LAWS) on[k] = list(json.l).includes(k);
  const rules: Ruleset = { rows, cols, laws: makeLaws(on), blackHoles: squares(json.h), missing: squares(json.m) };
  if (!canBegin(rules, pieces)) return 'bad-setup';
  const stopped = json.e === STOPPED || json.e === STOPPED_MID_TURN ? json.e : 0;
  return { setup: { rules, pieces, first }, turns, stopped, claimed: player(json.r), meta: cleanMeta(json.i) };
}

const squares = (x: unknown): Square[] =>
  list(x).flatMap((s) => (Array.isArray(s) && s.length === 2 && isInt(s[0]) && isInt(s[1]) ? [{ row: s[0], col: s[1] }] : []));

function unpackPiece(row: unknown): Piece | 'damaged' | 'bad-setup' {
  const [id, type, owner, r, c, w, h, z, vox] = list(row);
  if (typeof id !== 'string' || typeof type !== 'string' || !Object.hasOwn(PIECE_NAMES, type)) return 'damaged';
  if ((owner !== 'dark' && owner !== 'light') || !isInt(r) || !isInt(c) || !isInt(w) || !isInt(h) || !isInt(z)) return 'damaged';
  const base = { id, type: type as PieceType, owner, row: r, col: c, w, h, z } as const;
  const shape = vox === undefined || vox === '' ? '' : typeof vox === 'string' ? tidyVox(vox) : null;
  if (shape === null || !standings(base.type).has(standing(w, h, z, shape))) return 'bad-setup';
  return shape ? { ...base, vox: shape } : base;
}

/** Cubes in our order: the original's setups have them in any, and equal poses must look equal. */
const tidyVox = (vox: string): string | null =>
  (vox.length < 100 && /^\d,\d,\d(;\d,\d,\d)*$/.test(vox) ? voxKey(parseVox(vox)) : null);

const standing = (w: number, h: number, z: number, vox: string): string => `${w},${h},${z}|${vox}`;
const standingsOf = new Map<PieceType, ReadonlySet<string>>();

/** Every way a piece of this type can stand, however it got there. */
function standings(type: PieceType): ReadonlySet<string> {
  const known = standingsOf.get(type);
  if (known) return known;
  const { w, h, z, vox } = ORIENTATIONS[type][0]!;
  const all = new Set(vox
    ? allTurns(vox).map((t) => standing(t.w, t.h, t.z, t.vox))
    : [[w, h, z], [w, z, h], [h, w, z], [h, z, w], [z, w, h], [z, h, w]].map(([a, b, c]) => standing(a!, b!, c!, '')));
  standingsOf.set(type, all);
  return all;
}

function unpackSteps(pieces: readonly Piece[], text: unknown): StepKey[] | null {
  if (typeof text !== 'string') return null;
  const out: StepKey[] = [];
  for (const part of text ? text.split('.') : []) {
    const m = /^(\d+)([A-Za-z][\w-]*)$/.exec(part), piece = m && pieces[+m[1]!], key = m && KEYS.get(m[2]!);
    if (!piece || key == null) return null;
    out.push({ id: piece.id, key });
  }
  return out;
}

function cleanMeta(x: unknown): RecordMeta {
  if (!isObject(x)) return {};
  const word = (v: unknown): v is string => typeof v === 'string' && v !== '' && v.length <= 60;
  return {
    ...(x.you === 'dark' || x.you === 'light' ? { you: x.you } : {}),
    ...(word(x.foe) ? { foe: x.foe } : {}),
    ...(word(x.world) ? { world: x.world } : {}),
    ...(isInt(x.at) && x.at > 0 ? { at: x.at } : {}),
  };
}

/** The original never checked this: a code could put two pieces on one square. */
function canBegin(rules: Ruleset, pieces: readonly Piece[]): boolean {
  const { rows, cols, blackHoles, missing, laws } = rules;
  if ([rows, cols].some((n) => n < MIN_BOARD || n > MAX_BOARD)) return false;
  if (pieces.length > 2 * MAX_ARMY || new Set(pieces.map((p) => p.id)).size !== pieces.length) return false;
  if (!(['dark', 'light'] as const).every((o) => pieces.some((p) => p.type === 'cabeza' && p.owner === o))) return false;

  const inside = (r: number, c: number) => r >= 0 && c >= 0 && r < rows && c < cols;
  const special = [...blackHoles, ...missing], taken = new Set(special.map((s) => `${s.row},${s.col},0`));
  if (blackHoles.length > 4 || blackHoles.length % 2 || taken.size !== special.length) return false;
  if (!special.every((s) => inside(s.row, s.col))) return false;

  const mayHang = laws.cantileverPivot && laws.pivotStopPastEdge;
  for (const p of pieces) for (const [x, y, level] of cubesOf(p)) {
    const r = p.row + y, c = p.col + x, at = `${r},${c},${level}`;
    if (taken.has(at) || !(inside(r, c) || (mayHang && level > 0))) return false;
    taken.add(at);
  }
  return true;
}

function cubesOf(p: Piece): (readonly [number, number, number])[] {
  if (p.vox) return parseVox(p.vox);
  return Array.from({ length: p.w * p.h * p.z }, (_, i) => [i % p.w, Math.floor(i / p.w) % p.h, Math.floor(i / (p.w * p.h))] as const);
}

// ------------------------------------------------------------ playing it back

interface PlayedBack { match: Match; problem: Problem | null }
interface Endings { stopped?: number; ends?: string }

/**
 * Plays the turns from the start, up to the first the rules refuse. A turn that ends
 * where it began is let by: the original missed some, and codes of those games exist.
 */
function playBack(setup: MatchSetup, turns: readonly (readonly StepKey[])[], { stopped = 0, ends = '' }: Endings = {}): PlayedBack {
  const match = new Match(setup);
  for (let i = 0; i < turns.length; i++) {
    const steps = turns[i]!, fail = (code: ProblemCode) => ({ match, problem: { code, turn: i, step: 0 } });
    if (!match.playing) return fail('after-end');
    if (!steps.length) {
      if (!match.pass()) return fail('cannot-pass');
      continue;
    }
    const played = playSteps(match, steps, i);
    if (played.problem) {
      if (match.steps.length || match.turns.length > i) match.undoTurn();
      return { match, problem: played.problem };
    }
    if (stopped === STOPPED_MID_TURN && i === turns.length - 1) break;
    match.endTurn(ends[i] === 's' || (ends[i] !== 'c' && played.over) ? 'spent' : 'chosen');
  }
  if (stopped) match.abandon();
  return { match, problem: null };
}

function playSteps(match: Match, steps: readonly StepKey[], turn: number): { problem: Problem | null; over: boolean } {
  let over = false;
  for (const [step, { id, key }] of steps.entries()) {
    const code = over ? 'after-turn' : refusal(match, id, key);
    if (code) return { problem: { code, turn, step, id, key }, over };
    // The record holds what the turn really cost: nothing in it is to be given back.
    over = match.play(id, key, { refund: false })!.turnOver;
  }
  return { problem: null, over };
}

function refusal(match: Match, id: string, key: number): ProblemCode | null {
  const piece = match.piece(id);
  if (!piece) return 'no-piece';
  if (piece.owner !== match.player) return 'wrong-side';
  if (!match.mayUse(id)) return 'second-piece';
  return match.find(id, key) ? null : 'illegal-move';
}

/** A fresh game with the replay's turns played on it, to step back through or to play on from. */
export function replayMatch(replay: Pick<Replay, 'setup' | 'turns' | 'result' | 'unfinished'>): Match {
  const stopped = replay.unfinished ? STOPPED_MID_TURN : replay.result.kind === 'ended' ? STOPPED : 0;
  return playBack(replay.setup, replay.turns, { stopped }).match;
}

function readCode(json: unknown): Replay | Unreadable {
  const game = unpack(json);
  if (typeof game === 'string') return { error: game };
  const { setup, turns, stopped, claimed, meta } = game, { match, problem } = playBack(setup, turns, { stopped });
  if (problem && !match.turns.length) return { error: 'bad-turn', problem };
  const { status } = match, won = status.kind === 'won' ? status.winner : null;
  const lie: Problem | null = claimed && claimed !== won ? { code: 'wrong-result', turn: turns.length, step: 0 } : null;
  return {
    setup, turns: turns.slice(0, match.turns.length), result: status, unfinished: match.turns.at(-1)?.end === 'abandoned',
    total: turns.length, problem: problem ?? lie, source: 'code', codeDamaged: false, meta,
  };
}

// ----------------------------------------------------------- bare move lists

const STANDARD_SIZE = 10;

interface Group { label: string; dirs: string[] }
/** No groups at all: a dash, for a side that did not move. */
interface Entry { name: string; groups: Group[] }

/** The numbered lines of a log, `3. Photon: T: N.E | Plasma: O: N  ·  Ch: E`, or null if one is garbled. */
function readLines(text: string): Entry[] | null {
  const out: Entry[] = [];
  for (const raw of text.split('\n')) {
    const line = /^\d+\.\s+(\S.*)$/.exec(raw.trim());
    if (!line) continue;
    for (const half of line[1]!.split('|')) {
      const [name, rest] = cut(half);
      if (rest === null) return null;
      const moves = rest.replace(/[×✦]$/, '').trim(), groups: Group[] = [];
      for (const g of moves === '' || moves === '—' || moves === '-' ? [] : moves.split('·')) {
        const [label, keys] = cut(g), dirs = (keys ?? '').split('.').filter(Boolean);
        if (!label || !dirs.length) return null;
        groups.push({ label, dirs });
      }
      out.push({ name, groups });
    }
  }
  // A dash at either end only fills its column up; one in between is a pass.
  while (out.length && !out[0]!.groups.length) out.shift();
  while (out.length && !out.at(-1)!.groups.length) out.pop();
  return out;
}

function cut(s: string): [string, string | null] {
  const k = s.indexOf(': ');
  return k < 0 ? [s.trim(), null] : [s.slice(0, k).trim(), s.slice(k + 2).trim()];
}

/** The fewest laws under which these moves could have been made. */
function lawsSeen(entries: readonly Entry[]): Laws {
  const laws: Laws = { ...NO_LAWS };
  for (const { groups } of entries) {
    let points = 0;
    for (const d of groups.flatMap((g) => g.dirs)) {
      const key = KEYS.get(d) ?? 0, k = plainKey(key);
      if (isSlide(key)) {
        laws[k & 1 ? 'diagonalSlide' : 'slide'] = true;
        points += 2;
      } else if (isPivot(key)) {
        const half = k >= PIVOT_CW + PIVOT_HALF;
        laws.cantileverPivot = true;
        if (half) laws.pivotPastEdge = true;
        points += half ? 2 : 1;
      } else points += 1;
    }
    if (groups.length > 1) laws.splitMovement = true;
    if (new Set(groups.map((g) => g.label)).size > 2) laws.splitThree = laws.threeActions = true;
    if (points > 2) laws.threeActions = true;
  }
  return laws;
}

function readLog(text: string, names: readonly SideNames[]): Replay | Unreadable {
  const entries = readLines(text);
  if (!entries?.length) return { error: 'no-moves' };
  const used = [...new Set(entries.map((e) => e.name))];
  if (used.length > 2) return { error: 'three-sides' };
  const twice = entries.findIndex((e, i) => i > 0 && e.name === entries[i - 1]!.name);
  if (twice > 0) return { error: 'same-side', turn: twice };

  // Which side is which: as the names say, or else whichever way round the moves work.
  const pairUsed = names.find((n) => used.every((u) => u === n.dark || u === n.light));
  const openers: Player[] = pairUsed ? [used[0] === pairUsed.dark ? 'dark' : 'light'] : ['dark', 'light'];
  const seen = lawsSeen(entries), pieces = classicOpening(STANDARD_SIZE, STANDARD_SIZE);
  const typeOf = new Map(pieces.map(({ type }) => [PIECE_NAMES[type].abbr, type]));

  let best: (PlayedBack & { setup: MatchSetup; turns: StepKey[][] }) | null = null;
  // An Opa's or a shove's extra point does not show in the moves, so a third may be needed after all.
  for (const threeActions of new Set([seen.threeActions, true])) for (const first of openers) for (const shoving of [false, true]) {
    if (best && !best.problem) break;
    const rules: Ruleset = {
      rows: STANDARD_SIZE, cols: STANDARD_SIZE, laws: { ...seen, threeActions, shoving }, blackHoles: [], missing: [],
    };
    const setup = { rules, pieces, first };
    const turns = entries.map(({ groups }, i) => {
      const owner = i % 2 ? opponentOf(first) : first;
      return groups.flatMap((g) => g.dirs.map((d) => ({ id: `${owner}-${typeOf.get(g.label) ?? '?'}`, key: KEYS.get(d) ?? -1 })));
    });
    const back = playBack(setup, turns);
    if (!best || back.match.turns.length > best.match.turns.length || (best.problem && !back.problem)) best = { ...back, setup, turns };
  }
  const { match, problem, setup, turns } = best!;
  if (!match.turns.length) return { error: 'bad-turn', problem: problem! };
  return {
    setup, turns: turns.slice(0, match.turns.length), result: match.status, unfinished: false,
    total: turns.length, problem, source: 'log', codeDamaged: false, meta: {},
  };
}

/**
 * Reads whatever was pasted: a code, a whole log with a code in it, or the older logs
 * that are moves alone. `names` are the pairs of side names logs may use, likeliest first.
 */
export function decodeReplay(text: string, names: readonly SideNames[] = []): Replay | Unreadable {
  const clean = String(text ?? '').replace(INVISIBLE, ''), json = findCode(clean);
  const coded = json === null ? null : readCode(json);
  if (coded && (!('error' in coded) || coded.error === 'bad-turn')) return coded;
  const read = readLog(clean, names);
  if (!coded) return read;
  return 'error' in read ? coded : { ...read, codeDamaged: true };
}

// --------------------------------------------------------------- for reading

export interface NotedMove {
  kind: 'step' | 'roll' | 'slide' | 'pivot';
  /** Compass direction, 0-7 clockwise from north; null for a pivot. */
  dir: number | null;
  /** Drawn with north at the top. */
  arrow: string;
  /** A pivot's sense, seen from above. */
  turn: 'cw' | 'ccw' | null;
  /** A pivot the long way round, out past the edge. */
  half: boolean;
  /** With two sets of holes: which of the ways out, 0 being the usual. */
  exit: number;
  teleports: boolean;
  /** Type of the crushed piece. */
  crushes: PieceType | null;
  pushes: PieceType[];
}
/** Moves in a row by one piece. */
export interface NotedPiece { id: string; type: PieceType; moves: NotedMove[] }
export interface NotedTurn {
  player: Player;
  passed: boolean;
  unfinished: boolean;
  won: 'crush' | 'goal' | null;
  pieces: NotedPiece[];
}

const ARROWS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'] as const;

function runs(steps: readonly Step[]): Step[][] {
  const out: Step[][] = [];
  for (const s of steps) {
    const last = out.at(-1);
    if (last?.[0]!.id === s.id) last.push(s);
    else out.push([s]);
  }
  return out;
}

function noteMove(s: Step): NotedMove {
  const k = plainKey(s.key), pivot = isPivot(s.key), cw = (k & 1) === 0;
  const typeOf = (id: string) => s.before.find((p) => p.id === id)!.type;
  return {
    kind: pivot ? 'pivot' : k >= SLIDE ? 'slide' : s.from.type === 'cabeza' ? 'step' : 'roll',
    dir: pivot ? null : k & 7,
    arrow: pivot ? (cw ? '↻' : '↺') : ARROWS[k & 7]!,
    turn: pivot ? (cw ? 'cw' : 'ccw') : null,
    half: pivot && k >= PIVOT_CW + PIVOT_HALF,
    exit: exitOf(s.key),
    teleports: s.teleports,
    crushes: s.crushes ? typeOf(s.crushes) : null,
    pushes: s.pushes.map((p) => typeOf(p.id)),
  };
}

const winOf = (turn: Turn): NotedTurn['won'] => (turn.end !== 'won' ? null : turn.steps.at(-1)?.crushes ? 'crush' : 'goal');

/** A turn as the move list shows it; the words are up to whoever draws it. */
export function turnNotation(turn: Turn): NotedTurn {
  return {
    player: turn.player,
    passed: turn.end === 'passed',
    unfinished: turn.end === 'abandoned',
    won: winOf(turn),
    pieces: runs(turn.steps).map((run) => ({ id: run[0]!.id, type: run[0]!.from.type, moves: run.map(noteMove) })),
  };
}

export interface LogLabels extends SideNames {
  /** The first line: how it went. May be empty. */
  result: string;
  /** Goes before the code, e.g. "Replay code:". */
  code: string;
}

const MARKS = { crush: ' ×', goal: ' ✦' } as const;

/** The log in plain text, a round to a line, whoever opened first; the code comes last. */
export function toLogText(match: Match, labels: LogLabels, meta: RecordMeta = {}): string {
  const cells = match.turns.map((turn) => {
    const won = winOf(turn);
    const moves = runs(turn.steps).map((run) => `${PIECE_NAMES[run[0]!.from.type].abbr}: ${run.map((s) => keyName(s.key)).join('.')}`);
    return `${labels[turn.player]}: ${moves.join('  ·  ') || '—'}${won ? MARKS[won] : ''}`;
  });
  const lines: string[] = [];
  for (let i = 0; i < cells.length; i += 2) lines.push(`${i / 2 + 1}. ${cells.slice(i, i + 2).join(' | ')}`);
  return [labels.result, '', ...lines, '', `${labels.code} ${encodeMatch(match, meta)}`].join('\n');
}

// ------------------------------------------------------------------ autosave

const SAVE_VERSION = 1;

/** The whole game, the turn in progress included (but not what an undo could redo). */
export function saveMatch(match: Match): string {
  return JSON.stringify({
    save: SAVE_VERSION,
    game: pack(match, {}),
    // Whether each turn ran out by itself or was ended by hand, which the moves do not show.
    ends: match.turns.map((t) => t.end[0]).join(''),
    now: packSteps(match.opening, match.steps),
  });
}

/** The saved game, move for move, or null if any of it does not add up. */
export function loadMatch(text: string | null | undefined): Match | null {
  const json = typeof text === 'string' ? parseJson(text) : null;
  if (!isObject(json) || json.save !== SAVE_VERSION || typeof json.ends !== 'string') return null;
  const game = unpack(json.game);
  if (typeof game === 'string') return null;
  const now = unpackSteps(game.setup.pieces, json.now);
  if (!now || json.ends.length !== game.turns.length) return null;
  const { match, problem } = playBack(game.setup, game.turns, { stopped: game.stopped, ends: json.ends });
  if (problem || (now.length && (!match.playing || playSteps(match, now, game.turns.length).problem || !match.playing))) return null;
  const won = match.status.kind === 'won' ? match.status.winner : null;
  return won === game.claimed ? match : null;
}
