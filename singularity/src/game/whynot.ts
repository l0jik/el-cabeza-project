/**
 * Why a move the player tried is not on offer, as a code and the squares that show it.
 * The rules only say yes or no; this goes over a refused move again, in the same order
 * as the rules do, and stops at the first thing in its way.
 */
import { CARDINALS, DCOL, DROW, SLIDE, isPivot, isSlide, plainKey } from '../core/directions';
import { HOLE, MISSING, OFF, colOf, offset, rowOf } from '../core/grid';
import { CABEZA, OPA, PIECE_TYPES, TURRITO } from '../core/pieces';
import { POSES } from '../core/poses';
import { DARK, type Position } from '../core/position';
import type { PieceType, Player, Square } from '../core/types';
import type { Move } from './match';
import { movesOf } from './match';

export type MoveKind = 'slide' | 'step' | 'roll';
export interface Brief { id: string; type: PieceType; owner: Player; cubes: number }

/** The squares to point at, and how many levels high the tallest piece on them stands. */
interface Marked { cells: Square[]; top: number }
/** `dir` is a compass direction 0-7, or the key itself for a pivot (only ever under `cost`). */
interface Tried extends Marked { kind: MoveKind; dir: number }

/** What stops a pushed piece. `room`: it would not get clear of the landing or of another pushed piece. */
export type Behind = 'edge' | 'missing' | 'hole' | 'holeExit' | 'piece' | 'room';

/** Something about one move in one direction. */
export type Trouble = Tried & (
  /** `hangs`: raised parts may rest past the edge, so the part standing on nothing is the trouble. */
  | { code: 'edge'; hangs: boolean }
  | { code: 'missing' | 'holeTooBig' | 'holeExit' | 'sweep' | 'blocked' }
  | { code: 'diagonalPush' | 'noCrushBySlide'; blockers: Brief[] }
  | { code: 'closedCorner'; blockers: Brief[] }
  | { code: 'inTheWay'; why: 'cabeza' | 'noPushing' | 'slidesOnly'; blockers: Brief[] }
  /** `line`: pieces behind are pushed along too. */
  | { code: 'own'; line: boolean; blockers: Brief[] }
  | { code: 'heavy'; line: boolean; pushed: Brief[]; mass: number; cubes: number }
  | { code: 'noRoom'; line: boolean; pushed: Brief[]; behind: Behind; blocker: Brief | null }
);
export type Cost = Tried & {
  code: 'cost';
  opa: boolean;
  /** `cost` is `base` plus `push`, except for the long pivot, which counts as two moves. */
  cost: number; base: number; push: number;
  left: number;
  pushed: Brief[];
  firstTurnShort: boolean;
  /** No move of the piece fits, not just this one; the move told of is the cheapest. */
  whole: boolean;
};
export type Boxed = Marked & { code: 'boxed'; kind: 'step' | 'move'; reasons: Trouble[] };
export type Reason = Trouble | Cost | Boxed;
export type CornerReason = Extract<Trouble, { code: 'closedCorner' }>;

/** A piece (by slot) in a pose at a place, real or imagined. */
interface Body { slot: number; pose: number; cell: number }

const STEP = DROW.map((dr, i) => offset(dr, DCOL[i]!));
const DIAGONALS = [1, 3, 5, 7] as const;

// ------------------------------------------------------------------- questions

/** Why the piece cannot slide that way (0-7) with `left` points; null if it can, or no law allows slides. */
export function whyNotSlide(pos: Position, id: string, dir: number, left = Infinity, turnIndex = -1): Trouble | Cost | null {
  const i = pos.slotOf(id), diagonal = (dir & 1) === 1, { laws } = pos.rules;
  if (i < 0 || pos.type[i] === CABEZA || !(diagonal ? laws.diagonalSlide : laws.slide)) return null;
  const find = (points: number) => movesOf(pos, id, points).find((m) => plainKey(m.key) === SLIDE + dir);
  if (find(left)) return null;
  const free = find(Infinity);
  if (free) return costReason(pos, free, left, turnIndex);
  const from = bodyOf(pos, i), to = { ...from, cell: from.cell + STEP[dir]! };
  return slideTrouble(pos, i, dir) ?? { code: 'blocked', kind: 'slide', dir, ...marked(pos, entered(from, to)) };
}

/** Why the piece has no move at all with `left` points, or null if it has one. */
export function whyNoMove(pos: Position, id: string, left = Infinity, turnIndex = -1): Cost | Boxed | null {
  const i = pos.slotOf(id);
  if (i < 0 || movesOf(pos, id, left).length) return null;
  const free = movesOf(pos, id, Infinity);
  if (free.length) {
    const cheapest = free.reduce((a, b) => (b.cost < a.cost ? b : a));
    return { ...costReason(pos, cheapest, left, turnIndex), whole: true, cells: [], top: 0 };
  }
  const { laws } = pos.rules, cabeza = pos.type[i] === CABEZA;
  const reasons = cabeza ? STEP.map((_, dir) => stepTrouble(pos, i, dir)) : [
    ...CARDINALS.map((dir) => rollTrouble(pos, i, dir)),
    ...(laws.slide ? CARDINALS : []).map((dir) => slideTrouble(pos, i, dir)),
    ...(laws.diagonalSlide ? DIAGONALS : []).map((dir) => slideTrouble(pos, i, dir)),
  ];
  return { code: 'boxed', kind: cabeza ? 'step' : 'move', reasons: reasons.filter((r) => r !== null), cells: [], top: 0 };
}

/** The two pieces whose touching corner a Cabeza may not step across, if that is what stops it. */
export function whyNotCorner(pos: Position, id: string, dir: number, left = Infinity): CornerReason | null {
  const i = pos.slotOf(id);
  if (i < 0 || pos.type[i] !== CABEZA || left < 1) return null;
  const r = stepTrouble(pos, i, dir);
  return r?.code === 'closedCorner' ? r : null;
}

// -------------------------------------------------------------------- geometry

const bodyOf = (pos: Position, slot: number): Body => ({ slot, pose: pos.pose[slot]!, cell: pos.cell[slot]! });

const cubesOf = (b: Body): number => POSES[b.pose]!.cubes;

function levelsAt(b: Body, cell: number): number {
  const { w, h, masks } = POSES[b.pose]!, r = (cell >> 6) - (b.cell >> 6), c = (cell & 63) - (b.cell & 63);
  return r >= 0 && r < h && c >= 0 && c < w ? masks[r * w + c]! : 0;
}

/** Squares under the piece's cubes, raised ones included; empty corners of its box are not. */
const covered = (b: Body): number[] => Array.from(POSES[b.pose]!.at, (d) => b.cell + d);
const grounded = (b: Body): number[] => covered(b).filter((c) => levelsAt(b, c) & 1);

function boxed(b: Body): number[] {
  const { w, h } = POSES[b.pose]!;
  return Array.from({ length: w * h }, (_, k) => b.cell + offset((k / w) | 0, k % w));
}

/** Squares where two pieces would share a cube. */
const shared = (a: Body, b: Body): number[] => covered(a).filter((c) => levelsAt(a, c) & levelsAt(b, c));
const clash = (a: Body, b: Body): boolean => shared(a, b).length > 0;

const moved = (b: Body, dir: number, squares: number): Body => ({ ...b, cell: b.cell + STEP[dir]! * squares });

function entered(from: Body, to: Body): number[] {
  const fresh = covered(to).filter((c) => !levelsAt(from, c));
  return fresh.length ? fresh : boxed(to);
}

const others = (pos: Position, slot: number): Body[] =>
  Array.from({ length: pos.count }, (_, j) => j).filter((j) => j !== slot && pos.alive[j]).map((j) => bodyOf(pos, j));

const flagged = (pos: Position, cells: readonly number[], flag: number): number[] =>
  cells.filter((c) => pos.terrain[c]! & flag);

const brief = (pos: Position, { slot, pose }: Body): Brief => ({
  id: pos.ids[slot]!, type: PIECE_TYPES[pos.type[slot]!]!, owner: pos.owner[slot] === DARK ? 'dark' : 'light', cubes: POSES[pose]!.cubes,
});

const marked = (pos: Position, cells: readonly number[]): Marked => ({
  cells: cells.map((c) => ({ row: rowOf(c), col: colOf(c) })),
  top: cells.reduce((top, c) => Math.max(top, 32 - Math.clz32(pos.occ[c]!)), 0),
});

// ------------------------------------------------------------- one move refused

function costReason(pos: Position, move: Move, left: number, turnIndex: number): Cost {
  const i = pos.slotOf(move.id), from = bodyOf(pos, i), slide = isSlide(move.key), opa = pos.type[i] === OPA;
  const pushed = move.pushes.map((p) => bodyOf(pos, pos.slotOf(p.id)));
  const dir = isPivot(move.key) ? plainKey(move.key) : move.key & 7;
  // Only a slide shows its squares. It is refused for its price alone, so it lands where it aimed.
  const to = slide ? moved(from, dir, 1) : from;
  const hit = pushed.flatMap((q) => shared(to, q));
  return {
    code: 'cost', kind: slide ? 'slide' : pos.type[i] === CABEZA ? 'step' : 'roll', dir, opa,
    cost: move.cost, base: slide || opa ? 2 : 1, push: pushed.length ? 1 : 0,
    left: left === Infinity ? 0 : Math.max(0, left),
    pushed: pushed.map((q) => brief(pos, q)),
    firstTurnShort: pos.rules.laws.punto && turnIndex === 0, whole: false,
    ...marked(pos, hit.length ? hit : entered(from, to)),
  };
}

function slideTrouble(pos: Position, i: number, dir: number): Trouble | null {
  const from = bodyOf(pos, i), to = moved(from, dir, 1), { shoving } = pos.rules.laws;
  const where = groundTrouble(pos, to, 'slide', dir, entered(from, to));
  if (where) return where;
  const hits = others(pos, i).filter((q) => clash(to, q));
  if (!hits.length) return null;
  if (dir & 1 && shoving) {
    return { code: 'diagonalPush', kind: 'slide', dir, blockers: hits.map((q) => brief(pos, q)), ...marked(pos, hits.flatMap((q) => shared(to, q))) };
  }
  return shoving ? pushTrouble(pos, to, hits, 'slide', dir) : inTheWay(pos, to, hits, 'slide', dir, 'noPushing');
}

function stepTrouble(pos: Position, i: number, dir: number): Trouble | null {
  const from = bodyOf(pos, i), to = moved(from, dir, 1), cells = entered(from, to);
  const where = groundTrouble(pos, to, 'step', dir, cells), rest = others(pos, i);
  if (where && where.code !== 'holeExit') return where;
  const hits = where ? [] : rest.filter((q) => clash(to, q));
  if (hits.length) return inTheWay(pos, to, hits, 'step', dir, 'cabeza');
  if (pos.rules.laws.closedCorners && dir & 1) {
    // Up or down first, then across: the order they are named in.
    const upright = DROW[dir]! < 0 ? 0 : 4, across = DCOL[dir]! > 0 ? 2 : 6;
    const [a, b] = [upright, across].map((d) => rest.find((q) => clash(moved(from, d, 1), q)));
    if (a && b) return { code: 'closedCorner', kind: 'step', dir, blockers: (a === b ? [a] : [a, b]).map((q) => brief(pos, q)), ...marked(pos, cells) };
  }
  return where;
}

/** Asked only of a piece that cannot move, so a roll with nothing wrong at its end is stopped on its way over. */
function rollTrouble(pos: Position, i: number, dir: number): Trouble {
  const from = bodyOf(pos, i), t = POSES[from.pose]!.rolls[dir]!, to = { slot: i, pose: t.pose, cell: from.cell + t.by };
  const cells = entered(from, to), rest = others(pos, i), { laws } = pos.rules;
  const sweep: Trouble = { code: 'sweep', kind: 'roll', dir, ...marked(pos, cells) };
  const where = groundTrouble(pos, to, 'roll', dir, cells);
  const end = where?.code === 'holeExit' ? leaving(pos, to, dir) : to;
  if (where && (where.code !== 'holeExit' || pos.terrain[end.cell])) return where;
  const hits = rest.filter((q) => clash(end, q));
  if (!hits.length || (hits.length === 1 && isFoeCabeza(pos, i, hits[0]!))) return sweep;
  if (where) return where;
  if (!laws.shoving || !laws.shoveOnRolls) return inTheWay(pos, to, hits, 'roll', dir, laws.shoving ? 'slidesOnly' : 'noPushing');
  return pushTrouble(pos, to, hits, 'roll', dir) ?? sweep;
}

const isFoeCabeza = (pos: Position, i: number, q: Body): boolean =>
  pos.type[q.slot] === CABEZA && pos.owner[q.slot] !== pos.owner[i];

/** One square past the partner of the hole it dropped into, still travelling. */
const leaving = (pos: Position, b: Body, dir: number): Body =>
  ({ ...b, cell: pos.holeExitsAt(b.cell)[0]! - STEP[dir]! });

/** Off the board: only what stands there, if raised parts may hang out past the edge. */
function overEdge(pos: Position, b: Body): number[] {
  const { cantileverPivot, pivotStopPastEdge } = pos.rules.laws;
  return flagged(pos, cantileverPivot && pivotStopPastEdge ? grounded(b) : covered(b), OFF);
}

type Ground = 'edge' | 'missing' | 'holeTooBig' | 'hole' | null;

/** What the squares themselves say about standing there; `hole`: it would drop in. */
function groundOf(pos: Position, b: Body): Ground {
  if (overEdge(pos, b).length) return 'edge';
  const feet = grounded(b), { w, h } = POSES[b.pose]!;
  if (flagged(pos, feet, MISSING).length) return 'missing';
  if (!flagged(pos, feet, HOLE).length) return null;
  return w === 1 && h === 1 && pos.holeExitsAt(b.cell).length ? 'hole' : 'holeTooBig';
}

function groundTrouble(pos: Position, to: Body, kind: MoveKind, dir: number, cells: readonly number[]): Trouble | null {
  const { cantileverPivot, pivotStopPastEdge } = pos.rules.laws, hangs = cantileverPivot && pivotStopPastEdge;
  const ground = groundOf(pos, to), feet = grounded(to);
  switch (ground) {
    case null: return null;
    case 'edge': return { code: 'edge', kind, dir, hangs, ...marked(pos, flagged(pos, hangs && POSES[to.pose]!.vox ? feet : cells, OFF)) };
    case 'missing': return { code: 'missing', kind, dir, ...marked(pos, flagged(pos, feet, MISSING)) };
    default: return { code: ground === 'hole' ? 'holeExit' : 'holeTooBig', kind, dir, ...marked(pos, flagged(pos, feet, HOLE)) };
  }
}

function inTheWay(pos: Position, to: Body, hits: readonly Body[], kind: MoveKind, dir: number, why: 'cabeza' | 'noPushing' | 'slidesOnly'): Trouble {
  const told = { kind, dir, blockers: hits.map((q) => brief(pos, q)), ...marked(pos, hits.flatMap((q) => shared(to, q))) };
  return kind === 'slide' && hits.length === 1 && isFoeCabeza(pos, to.slot, hits[0]!)
    ? { code: 'noCrushBySlide', ...told } : { code: 'inTheWay', why, ...told };
}

// --------------------------------------------------------------------- pushing

/** Where a pushed piece comes to rest, and the squares on the way where it was not yet clear. */
interface Pushed { from: Body; end: Body; path: Body[] }

/** Tells of a push that failed for want of room. */
type NoRoom = (pushed: readonly Body[], behind: Behind, cells: readonly number[], blocker?: Body) => Trouble;

const isTrouble = (r: Trouble | Pushed | Body | null): r is Trouble => r !== null && 'code' in r;

function pushTrouble(pos: Position, to: Body, hits: readonly Body[], kind: MoveKind, dir: number): Trouble | null {
  const { shoveOwn, shoveChain: line } = pos.rules.laws, land = POSES[to.pose]!;
  if (!shoveOwn) {
    const own = hits.filter((q) => pos.owner[q.slot] === pos.owner[to.slot]);
    if (own.length) return { code: 'own', kind, dir, line: false, blockers: own.map((q) => brief(pos, q)), ...marked(pos, own.flatMap((q) => shared(to, q))) };
  }
  // A slide pushes one square; a roll pushes just clear of where it lands.
  const reach = kind === 'roll' ? (DCOL[dir] ? land.w : land.h) : 1;
  const noRoom: NoRoom = (pushed, behind, cells, blocker) => ({
    code: 'noRoom', kind, dir, line, pushed: pushed.map((q) => brief(pos, q)), behind, blocker: blocker ? brief(pos, blocker) : null, ...marked(pos, cells),
  });
  return line ? lineTrouble(pos, to, hits, kind, dir, reach, noRoom) : singleTrouble(pos, to, hits, kind, dir, reach, noRoom);
}

/** One square further along a push: trouble, where it comes out of a hole, or null if the ground is fine. */
function groundAhead(pos: Position, q: Body, at: Body, dir: number, noRoom: NoRoom): Trouble | Body | null {
  const ground = groundOf(pos, at), holes = () => flagged(pos, grounded(at), HOLE);
  if (ground === null) return null;
  if (ground === 'edge') {
    const { cantileverPivot, pivotStopPastEdge } = pos.rules.laws;
    const hangs = cantileverPivot && pivotStopPastEdge && POSES[at.pose]!.vox;
    return noRoom([q], 'edge', flagged(pos, hangs ? grounded(at) : boxed(at), OFF));
  }
  if (ground === 'missing') return noRoom([q], 'missing', flagged(pos, grounded(at), MISSING));
  // Only a Turrito or a Cabeza can be pushed down a hole.
  if (ground === 'holeTooBig' || (pos.type[q.slot] !== TURRITO && pos.type[q.slot] !== CABEZA)) return noRoom([q], 'hole', holes());
  const out = leaving(pos, at, dir);
  return pos.terrain[out.cell] ? noRoom([q], 'holeExit', holes()) : out;
}

function singleTrouble(pos: Position, to: Body, hits: readonly Body[], kind: MoveKind, dir: number, reach: number, noRoom: NoRoom): Trouble | null {
  const mass = hits.reduce((n, q) => n + cubesOf(q), 0), cubes = cubesOf(to), rest = others(pos, to.slot);
  if (cubes <= mass) {
    return { code: 'heavy', kind, dir, line: false, pushed: hits.map((q) => brief(pos, q)), mass, cubes, ...marked(pos, hits.flatMap((q) => shared(to, q))) };
  }
  const push = (q: Body): Pushed | Trouble => {
    for (let k = 1; k <= reach; k++) {
      const at = moved(q, dir, k), ground = groundAhead(pos, q, at, dir, noRoom);
      if (isTrouble(ground)) return ground;
      if (ground) return { from: q, end: ground, path: [] };
      const blocker = rest.find((p) => p.slot !== q.slot && clash(at, p));
      if (blocker) return noRoom([q], 'piece', shared(at, blocker), blocker);
      if (kind !== 'roll' || !clash(at, to)) return { from: q, end: at, path: [] };
    }
    return noRoom([q], 'room', covered(q));
  };
  const out: Pushed[] = [];
  for (const q of hits) {
    const r = push(q);
    if (isTrouble(r)) return r;
    out.push(r);
  }
  const hit = new Set(hits.map((q) => q.slot));
  return settleTrouble(to, out, rest.filter((p) => !hit.has(p.slot)), noRoom);
}

/** Pieces behind a pushed one go along too, nearest first, as long as all together are lighter. */
function lineTrouble(pos: Position, to: Body, hits: readonly Body[], kind: MoveKind, dir: number, reach: number, noRoom: NoRoom): Trouble | null {
  const near = ({ cell, pose }: Body): number => {
    const { w, h } = POSES[pose]!, r = cell >> 6, c = cell & 63;
    return DCOL[dir]! > 0 ? c : DCOL[dir]! < 0 ? -(c + w) : DROW[dir]! > 0 ? r : -(r + h);
  };
  const rest = others(pos, to.slot).sort((a, b) => near(a) - near(b)), hit = new Set(hits.map((q) => q.slot));
  const placed = [to], out: Pushed[] = [], line: Body[] = [], cubes = cubesOf(to);
  const push = (q: Body): Pushed | Trouble => {
    const path: Body[] = [];
    for (let k = 1; k <= reach; k++) {
      const at = moved(q, dir, k), ground = groundAhead(pos, q, at, dir, noRoom);
      if (isTrouble(ground)) return ground;
      if (ground) return { from: q, end: ground, path };
      if (!placed.some((s) => clash(at, s))) { placed.push(at); return { from: q, end: at, path }; }
      path.push(at);
    }
    return noRoom([q], 'room', covered(q));
  };
  let mass = 0;
  for (let more = true; more;) {
    more = false;
    for (const q of rest) {
      if (line.includes(q) || (!hit.has(q.slot) && !placed.some((s) => clash(q, s)))) continue;
      if (!pos.rules.laws.shoveOwn && pos.owner[q.slot] === pos.owner[to.slot]) {
        return { code: 'own', kind, dir, line: true, blockers: [brief(pos, q)], ...marked(pos, covered(q)) };
      }
      line.push(q);
      mass += cubesOf(q);
      if (mass >= cubes) {
        return { code: 'heavy', kind, dir, line: line.length > hits.length, pushed: line.map((p) => brief(pos, p)), mass, cubes, ...marked(pos, line.flatMap(covered)) };
      }
      const r = push(q);
      if (isTrouble(r)) return r;
      out.push(r);
      more = true;
    }
  }
  return settleTrouble(to, out, rest.filter((p) => !line.includes(p)), noRoom);
}

/** Everything pushed must end clear of the landing, of what stays put, and of each other. */
function settleTrouble(to: Body, out: readonly Pushed[], still: readonly Body[], noRoom: NoRoom): Trouble | null {
  for (const [k, { from, end, path }] of out.entries()) {
    if (clash(end, to)) return noRoom([from], 'room', covered(from));
    // Nothing that stays put may be passed over on the way either.
    for (const at of [end, ...path]) {
      const p = still.find((q) => clash(at, q));
      if (p) return noRoom([from], 'piece', shared(at, p), p);
    }
    const other = out.slice(k + 1).find((o) => clash(end, o.end));
    if (other) return noRoom([from, other.from], 'room', [...covered(from), ...covered(other.from)]);
  }
  return null;
}
