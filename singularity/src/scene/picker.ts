/** What is under a finger, worked out from the state of the game rather than from meshes. */
import type { Ray } from 'three';
import { DCOL, DROW, isSlide } from '../core/directions';
import { parseVox } from '../core/poses';
import type { Piece } from '../core/types';
import type { Move } from '../game/match';
import { isWalk } from '../game/walks';
import { CUBE, DISC, Q, type Layout } from './layout';
import type { Markers } from './markers';

export type Hit =
  | { kind: 'piece'; piece: Piece; at: number; /** Which of its cubes, in its own box. */ cube: readonly [number, number, number] }
  | { kind: 'move'; move: Move }
  | { kind: 'square'; row: number; col: number }
  | null;

export function pieceAt(ray: Ray, pieces: readonly Piece[], layout: Layout): Extract<Hit, { kind: 'piece' }> | null {
  let best: Extract<Hit, { kind: 'piece' }> | null = null;
  for (const p of pieces) {
    const [cx, , cz] = layout.rest(p);
    if (p.type === 'cabeza') {
      // A little taller than it looks: it is the smallest thing on the board and the most wanted.
      const t = box(ray, cx, 0.17, cz, DISC.radius, 0.17, DISC.radius);
      if (t !== null && (!best || t < best.at)) best = { kind: 'piece', piece: p, at: t, cube: [0, 0, 0] };
      continue;
    }
    if (box(ray, cx, (p.z * CUBE) / 2, cz, (p.w * CUBE) / 2, (p.z * CUBE) / 2, (p.h * CUBE) / 2) === null) continue;
    for (const c of p.vox ? parseVox(p.vox) : solid(p)) {
      const t = box(ray, cx + (c[0] + 0.5 - p.w / 2) * CUBE, (c[2] + 0.5) * CUBE, cz + (c[1] + 0.5 - p.h / 2) * CUBE, CUBE / 2, CUBE / 2, CUBE / 2);
      if (t !== null && (!best || t < best.at)) best = { kind: 'piece', piece: p, at: t, cube: c };
    }
  }
  return best;
}

/** How near an arrow a tap must come: over a piece or a place it could go, and over anything else. */
const CLOSE = 0.12 * Q, BESIDE = 0.3 * Q;

/** What a click means: a piece on a marked square is that move; otherwise the piece in front wins. */
export function pick(ray: Ray, pieces: readonly Piece[], layout: Layout, markers: Markers, selected: string | null): Hit {
  const piece = pieceAt(ray, pieces, layout), moves = markers.moves, turn = markers.arrowAt(ray);
  // An arrow hangs over the piece it turns and over the squares beside it: on the piece itself it has to be hit more nearly.
  const at = squareAt(ray, layout), on = at && moveOn(moves, at.row, at.col), turns = turn !== null && turn.off < (piece || on ? CLOSE : BESIDE);
  if (piece) {
    if (piece.piece.id === (selected ?? moves[0]?.id)) return turns ? { kind: 'move', move: turn.move } : piece;
    const met = moves.find((m) => m.crushes === piece.piece.id || m.pushes.some((x) => x.id === piece.piece.id) || overlaps(m.to, piece.piece));
    if (met) return { kind: 'move', move: met };
    if (turns && turn.at < piece.at) return { kind: 'move', move: turn.move };
    // A place hidden behind one of the other side's pieces can be pressed through it.
    return on && on.from.owner !== piece.piece.owner ? { kind: 'move', move: on } : piece;
  }
  if (turns) return { kind: 'move', move: turn.move };
  if (!at) return null;
  if (on) return { kind: 'move', move: on };
  const row = Math.floor(at.row), col = Math.floor(at.col);
  return row >= 0 && col >= 0 && row < layout.rows && col < layout.cols ? { kind: 'square', row, col } : null;
}

export function squareAt(ray: Ray, layout: Layout): { row: number; col: number } | null {
  if (ray.direction.y > -1e-4) return null;
  const t = -ray.origin.y / ray.direction.y;
  return layout.square(ray.origin.x + ray.direction.x * t, ray.origin.z + ray.direction.z * t);
}

/** Landings may overlap (a roll of a long piece covers three squares); the nearest middle wins. What is outlined there comes first, then a slide, then a walk. */
export function moveOn(moves: readonly Move[], row: number, col: number): Move | null {
  let best: Move | null = null, least = Infinity;
  const rank = (m: Move): number => (isWalk(m) ? 2 : isSlide(m.key) ? 1 : 0);
  for (const m of moves) {
    if (best && rank(m) > rank(best)) continue;
    // The way in counts as well as the way out.
    if (m.teleports) { const last = isWalk(m) ? m.by.at(-1)! : m, d = last.key & 7; if (Math.floor(row) === last.from.row + DROW[d]! && Math.floor(col) === last.from.col + DCOL[d]!) return m; }
    const p = m.to;
    if (!isWalk(m) && m.key >> 5 === 0 && (m.key & 31) >= 16) continue;
    if (row < p.row || row > p.row + p.h || col < p.col || col > p.col + p.w) continue;
    const d = Math.hypot(row - p.row - p.h / 2, col - p.col - p.w / 2) / Math.max(p.w, p.h);
    if (d < least || rank(m) < rank(best!)) { least = d; best = m; }
  }
  return best;
}

const ground = (p: Piece): [number, number][] => (p.vox ? parseVox(p.vox).filter((c) => c[2] === 0) : solid(p).filter((c) => c[2] === 0)).map(([x, y]) => [p.col + x, p.row + y]);
const overlaps = (a: Piece, b: Piece): boolean => { const s = new Set(ground(a).map((c) => c.join())); return ground(b).some((c) => s.has(c.join())); };

function solid(p: Piece): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let x = 0; x < p.w; x++) for (let y = 0; y < p.h; y++) for (let l = 0; l < p.z; l++) out.push([x, y, l]);
  return out;
}

function box(r: Ray, x: number, y: number, z: number, hx: number, hy: number, hz: number): number | null {
  let lo = 0, hi = Infinity;
  for (const [o, d, c, h] of [[r.origin.x, r.direction.x, x, hx], [r.origin.y, r.direction.y, y, hy], [r.origin.z, r.direction.z, z, hz]] as const) {
    // Straight along a face, which is just where the middle of the screen looks.
    if (Math.abs(d) < 1e-9) { if (Math.abs(o - c) > h) return null; continue; }
    const a = (c - h - o) / d, b = (c + h - o) / d;
    lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b));
  }
  return hi >= lo ? lo : null;
}

export { Q };
