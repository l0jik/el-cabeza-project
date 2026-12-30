/**
 * Setting the pieces out by hand before a game. One side arranges its own army and
 * the other is always its mirror image. A SetOut is a plain value: every action
 * returns a new one, or null when it changes nothing, so undo is a list of them.
 */
import { Reach } from '../ai/reach';
import { CABEZA, ORIENTATIONS } from '../core/pieces';
import type { Orientation } from '../core/pieces';
import { POSES, allTurns, parseVox, poseId, voxKey } from '../core/poses';
import { DARK, LIGHT, Position } from '../core/position';
import type { Piece, PieceType, Player, Ruleset, Square } from '../core/types';
import { cabezaInDanger, mirrorPiece, pairId, winningMovers } from './setup';

export interface SetOut {
  /** Who is arranging. */
  readonly side: Player;
  /** Pieces may go up to the middle of the board, not just the back rows. */
  readonly half: boolean;
  /** Both armies as they stand: the arranging side's first, then their mirror images. */
  readonly pieces: readonly Piece[];
  /** The arranging side's pieces waiting beside the board, where they last stood. */
  readonly bench: readonly Piece[];
}

/** The back rows a side sets out in. */
export const HOME_ROWS = 3;

// ------------------------------------------------------------------- the zone

/** The rows open to `side`: from the first up to, not including, the second. */
export function zoneRows(side: Player, half: boolean, rows: number): readonly [number, number] {
  // The middle row of an odd board is nobody's.
  const most = Math.floor(rows / 2), n = Math.max(1, half ? most : Math.min(HOME_ROWS, most));
  return side === 'dark' ? [0, n] : [rows - n, rows];
}

const geometry = (p: Piece) => POSES[poseId(p.w, p.h, p.z, p.vox)]!;

/** The squares below any cube of the piece, or only those it touches. */
function squaresOf(p: Piece, grounded = false): Square[] {
  const out: Square[] = [];
  geometry(p).masks.forEach((m, i) => {
    if (grounded ? m & 1 : m) out.push({ row: p.row + Math.floor(i / p.w), col: p.col + (i % p.w) });
  });
  return out;
}

const same = (a: Square, b: Square): boolean => a.row === b.row && a.col === b.col;

function clash(a: Piece, b: Piece): boolean {
  if (a.row >= b.row + b.h || b.row >= a.row + a.h || a.col >= b.col + b.w || b.col >= a.col + a.w) return false;
  const ma = geometry(a).masks, mb = geometry(b).masks;
  for (let r = Math.max(a.row, b.row); r < Math.min(a.row + a.h, b.row + b.h); r++) {
    for (let c = Math.max(a.col, b.col); c < Math.min(a.col + a.w, b.col + b.w); c++) {
      if (ma[(r - a.row) * a.w + c - a.col]! & mb[(r - b.row) * b.w + c - b.col]!) return true;
    }
  }
  return false;
}

/** May the piece stand here, its mirror image included? (Special squares marked by hand need not be in pairs.) */
export function fitsZone(rules: Ruleset, p: Piece, half: boolean): boolean {
  const { rows, cols, missing, blackHoles } = rules, [r0, r1] = zoneRows(p.owner, half, rows);
  if (p.row < r0 || p.row + p.h > r1 || p.col < 0 || p.col + p.w > cols) return false;
  const special = [...missing, ...blackHoles];
  if (!special.length) return true;
  return ![...squaresOf(p, true), ...squaresOf(mirrorPiece(p, rows, cols), true)].some((s) => special.some((q) => same(s, q)));
}

/** Everywhere the piece may stand in its present pose, whoever else stands there. */
function anchors(rules: Ruleset, p: Piece, half: boolean): Square[] {
  const [r0, r1] = zoneRows(p.owner, half, rules.rows), out: Square[] = [];
  for (let row = r0; row + p.h <= r1; row++) {
    for (let col = 0; col + p.w <= rules.cols; col++) if (fitsZone(rules, { ...p, row, col }, half)) out.push({ row, col });
  }
  return out;
}

// ---------------------------------------------------------------- arrangements

const own = (so: SetOut): Piece[] => so.pieces.filter((p) => p.owner === so.side);

const arranged = (rules: Ruleset, so: Omit<SetOut, 'pieces'>, mine: readonly Piece[]): SetOut =>
  ({ side: so.side, half: so.half, bench: so.bench, pieces: [...mine, ...mine.map((p) => mirrorPiece(p, rules.rows, rules.cols))] });

/** Begins from the pieces as they stand; an army too deep for the back rows opens in half mode. */
export function startSetOut(rules: Ruleset, pieces: readonly Piece[], side: Player, half = false): SetOut {
  const mine = pieces.filter((p) => p.owner === side);
  return arranged(rules, { side, half: half || mine.some((p) => !fitsZone(rules, p, false)), bench: [] }, mine);
}

/** Where piece `id`, on the board or the bench, may be put. Pieces already there make way. */
export function targets(rules: Ruleset, so: SetOut, id: string): Square[] {
  const p = own(so).find((q) => q.id === id) ?? so.bench.find((q) => q.id === id);
  return p ? anchors(rules, p, so.half) : [];
}

const vacated = (before: Piece, after: Piece): Square[] => {
  const now = squaresOf(after);
  return squaresOf(before).filter((s) => !now.some((q) => same(s, q)));
};

/** The spot nearest to where `q` stands that lies wholly within the squares just vacated. */
function swapSpot(rules: Ruleset, q: Piece, left: readonly Square[], others: readonly Piece[], half: boolean): Piece | null {
  const rows = left.map((s) => s.row), cols = left.map((s) => s.col);
  let best: Piece | null = null, bestD = Infinity;
  for (let row = Math.min(...rows); row + q.h - 1 <= Math.max(...rows); row++) {
    for (let col = Math.min(...cols); col + q.w - 1 <= Math.max(...cols); col++) {
      const at = { ...q, row, col }, d = Math.abs(row - q.row) + Math.abs(col - q.col);
      if (d >= bestD || !squaresOf(at).every((s) => left.some((v) => same(s, v)))) continue;
      if (!fitsZone(rules, at, half) || others.some((o) => clash(at, o))) continue;
      best = at;
      bestD = d;
    }
  }
  return best;
}

/** Stands `p` among the rest: whatever it lands on swaps into the vacated squares, or is benched. */
function settle(rules: Ruleset, so: SetOut, rest: readonly Piece[], p: Piece, left: readonly Square[], waiting: readonly Piece[]): SetOut {
  const hit = rest.filter((q) => clash(p, q)), placed = [...rest.filter((q) => !hit.includes(q)), p], bench = [...waiting];
  for (const q of hit) {
    const spot = swapSpot(rules, q, left, placed, so.half);
    if (spot) placed.push(spot);
    else bench.push(q);
  }
  return arranged(rules, { ...so, bench }, placed);
}

/** Puts a piece, from the board or the bench, with its corner on (row, col). */
export function place(rules: Ruleset, so: SetOut, id: string, row: number, col: number): SetOut | null {
  const mine = own(so), standing = mine.find((q) => q.id === id), from = standing ?? so.bench.find((q) => q.id === id);
  if (!from) return null;
  const moved = { ...from, row, col };
  if (!fitsZone(rules, moved, so.half)) return null;
  return settle(rules, so, mine.filter((q) => q.id !== id), moved, standing ? vacated(from, moved) : [], so.bench.filter((q) => q.id !== id));
}

/** Returns a benched piece to where it last stood, if that is still free. */
export function putBack(rules: Ruleset, so: SetOut, id: string): SetOut | null {
  const p = so.bench.find((q) => q.id === id), mine = own(so);
  if (!p || !fitsZone(rules, p, so.half) || mine.some((q) => clash(p, q))) return null;
  return arranged(rules, { ...so, bench: so.bench.filter((q) => q !== p) }, [...mine, p]);
}

/** Opens or closes the rows up to the middle; pieces left outside go to the bench. */
export function setHalf(rules: Ruleset, so: SetOut, half: boolean): SetOut {
  const mine = own(so), fits = mine.map((p) => fitsZone(rules, p, half));
  return arranged(rules, { ...so, half, bench: [...so.bench, ...mine.filter((_, i) => !fits[i])] }, mine.filter((_, i) => fits[i]));
}

// --------------------------------------------------------------------- turning

const canonical = (vox: string | undefined): string => (vox ? voxKey(parseVox(vox)) : '');
const samePose = (a: Orientation, b: Orientation): boolean =>
  a.w === b.w && a.h === b.h && a.z === b.z && canonical(a.vox) === canonical(b.vox);

const quarterTurn = (o: Orientation): string => voxKey(parseVox(o.vox!).map(([x, y, l]) => [o.h - 1 - y, x, l]));

function posesOf(type: PieceType): readonly Orientation[] {
  const start = ORIENTATIONS[type];
  if (!start[0]!.vox) return start;
  const all = allTurns(start[0]!.vox), byKey = new Map(all.map((o) => [o.vox, o]));
  const ordered = new Map<string, (typeof all)[number]>();
  // Each pose is followed by its quarter turns, so turning a piece first spins it where it stands.
  const addSpins = (key: string) => {
    for (let k = key; !ordered.has(k); k = quarterTurn(byKey.get(k)!)) ordered.set(k, byKey.get(k)!);
  };
  for (const o of start) addSpins(canonical(o.vox));
  const usual = new Set(ordered.keys());
  all.filter((o) => !usual.has(o.vox) && o.ground >= 2)
    .sort((a, b) => b.ground - a.ground || a.h - b.h || (a.vox < b.vox ? -1 : 1))
    .forEach((o) => addSpins(o.vox));
  return [...ordered.values()].map(({ w, h, z, vox }) => ({ w, h, z, vox }));
}

const poses = new Map<PieceType, readonly Orientation[]>();

/** Every pose a piece may be set out in, in the order turning goes through them: the shuffle's own first. */
export function setOutPoses(type: PieceType): readonly Orientation[] {
  const known = poses.get(type) ?? posesOf(type);
  poses.set(type, known);
  return known;
}

export const canTurn = (type: PieceType): boolean => setOutPoses(type).length > 1;

const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(n, hi));

/** Turns a piece on the board to its next pose that fits, moving it no further than it must. */
export function turn(rules: Ruleset, so: SetOut, id: string): SetOut | null {
  const mine = own(so), p = mine.find((q) => q.id === id);
  if (!p || !canTurn(p.type)) return null;
  const list = setOutPoses(p.type), now = list.findIndex((o) => samePose(o, p));
  const others = mine.filter((q) => q.id !== id);
  for (let step = 1; step <= list.length - (now < 0 ? 0 : 1); step++) {
    const turned = turnedTo(rules, so, p, list[(now + step) % list.length]!, others);
    if (turned) return settle(rules, so, others, turned, vacated(p, turned), so.bench);
  }
  return null;
}

function turnedTo(rules: Ruleset, so: SetOut, p: Piece, pose: Orientation, others: readonly Piece[]): Piece | null {
  const [r0, r1] = zoneRows(so.side, so.half, rules.rows), { w, h } = pose;
  if (h > r1 - r0 || w > rules.cols) return null;
  const { vox: _, ...rest } = p;
  const turned: Piece = { ...rest, ...pose, row: clamp(p.row, r0, r1 - h), col: clamp(p.col, 0, rules.cols - w) };
  if (fitsZone(rules, turned, so.half)) return turned;
  // Something is missing underneath: the nearest spot will do, a free one if it is as near.
  let best: Piece | null = null, bestD = Infinity;
  for (const s of anchors(rules, turned, so.half)) {
    const q = { ...turned, ...s };
    const d = Math.hypot(s.row + h / 2 - (p.row + p.h / 2), s.col + w / 2 - (p.col + p.w / 2)) + (others.some((o) => clash(q, o)) ? 0.5 : 0);
    if (d < bestD) { best = q; bestD = d; }
  }
  return best;
}

// ------------------------------------------------------------- ready to begin?

export type Readiness =
  | { readonly ok: true }
  /** `ids` are the pieces to point at. */
  | { readonly ok: false; readonly reason: 'bench'; readonly ids: readonly string[] }
  /** A Cabeza could be crushed, or could walk home, on the first turn. */
  | { readonly ok: false; readonly reason: 'danger' | 'walk'; readonly ids: readonly string[] };

const PLAYERS: readonly Player[] = ['dark', 'light'];

/** May the game begin from here? Judged with a full turn, whoever opens. */
export function readiness(rules: Ruleset, so: SetOut): Readiness {
  const { pieces, bench } = so;
  if (bench.length) return { ok: false, reason: 'bench', ids: bench.map((p) => p.id) };
  const exposed = PLAYERS.some((side) =>
    pieces.some((p) => p.type === 'cabeza' && p.owner === side) && cabezaInDanger(rules, pieces, side));
  if (exposed) return { ok: false, reason: 'danger', ids: offenders(rules, pieces) };
  for (const side of PLAYERS) {
    const movers = winningMovers(rules, pieces, side);
    if (!movers) continue;
    const last = movers.at(-1)!;
    return pieces.some((p) => p.id === last && p.type === 'cabeza')
      ? { ok: false, reason: 'walk', ids: [last, pairId(last)] }
      // It takes several pieces together, so no single one shows up as the threat.
      : { ok: false, reason: 'danger', ids: [...new Set(movers.flatMap((id) => [id, pairId(id)]))] };
  }
  return { ok: true };
}

/** Every Cabeza some block could crush with a full turn, and those blocks. */
function offenders(rules: Ruleset, pieces: readonly Piece[]): string[] {
  const pos = new Position(rules, pieces), out = new Set<string>();
  for (const owner of [DARK, LIGHT]) {
    const reach = new Reach(pos);
    if (!reach.aimAt(owner)) continue;
    for (let i = 0; i < pos.count; i++) {
      if (pos.owner[i] !== owner && pos.type[i] !== CABEZA && reach.crushes(i)) { out.add(pos.ids[i]!); reach.survey(i); }
    }
    reach.threatened.forEach((hit, i) => { if (hit) out.add(pos.ids[i]!); });
  }
  return [...out];
}

// ----------------------------------------------------------- same as last time

export interface SavedPiece extends Orientation { key: string; type: PieceType; row: number; col: number }
/** An arrangement as Dark would see it, so that either side can take it up again. */
export interface SavedSetOut { rows: number; cols: number; half: boolean; pieces: SavedPiece[] }

/** A piece's name without its side: "flaco", "codo-1". */
export const keyOf = (id: string): string => id.replace(/^(dark|light)-/, '');

export function keep(rules: Ruleset, so: SetOut): SavedSetOut {
  const { rows, cols } = rules;
  const pieces = own(so).map((q): SavedPiece => {
    const p = so.side === 'dark' ? q : mirrorPiece(q, rows, cols), { type, row, col, w, h, z, vox } = p;
    return { key: keyOf(p.id), type, row, col, w, h, z, ...(vox ? { vox } : {}) };
  });
  return { rows, cols, half: so.half, pieces: pieces.sort((a, b) => (a.key < b.key ? -1 : 1)) };
}

const rosterKey = (list: readonly { key: string; type: PieceType }[]): string =>
  list.map((p) => `${p.key}:${p.type}`).sort().join(',');

const isPlaced = (p: unknown): p is SavedPiece => {
  if (typeof p !== 'object' || p === null) return false;
  const { key, type, row, col, vox } = p as Partial<SavedPiece>;
  return typeof key === 'string' && typeof type === 'string' && Object.hasOwn(ORIENTATIONS, type)
    && Number.isInteger(row) && Number.isInteger(col) && (vox === undefined || typeof vox === 'string')
    // Storage is not to be trusted: a pose the piece cannot have would play on as a shape of its own.
    && setOutPoses(type).some((o) => samePose(o, p as SavedPiece));
};

/** Is it sound, and made for this board size and this army? */
export function canRestore(rules: Ruleset, so: SetOut, saved: SavedSetOut | null | undefined): saved is SavedSetOut {
  if (!saved || !Array.isArray(saved.pieces) || saved.rows !== rules.rows || saved.cols !== rules.cols) return false;
  if (!saved.pieces.every(isPlaced)) return false;
  return rosterKey(saved.pieces) === rosterKey([...own(so), ...so.bench].map((p) => ({ key: keyOf(p.id), type: p.type })));
}

export function restore(rules: Ruleset, so: SetOut, saved: SavedSetOut | null | undefined): SetOut | null {
  if (!canRestore(rules, so, saved)) return null;
  const half = !!saved.half;
  const mine = saved.pieces.map(({ key, type, row, col, w, h, z, vox }): Piece => {
    const dark: Piece = { id: `dark-${key}`, type, owner: 'dark', row, col, w, h, z, ...(vox ? { vox } : {}) };
    return so.side === 'dark' ? dark : mirrorPiece(dark, rules.rows, rules.cols);
  });
  // The special squares may have moved since.
  if (mine.some((p) => !fitsZone(rules, p, half))) return null;
  if (mine.some((p, i) => mine.some((q, j) => j > i && clash(p, q)))) return null;
  return arranged(rules, { side: so.side, half, bench: [] }, mine);
}
