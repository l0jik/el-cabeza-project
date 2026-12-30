/**
 * How a piece is turned. Each piece keeps one mesh for the whole game, so its
 * surface (grain, scratches, print) stays put on it as it tumbles; its attitude is
 * one of 24 quarter-turn rotations.
 */
import { Matrix4, Quaternion } from 'three';
import { E, N, S, isPivot, isSlide, plainKey, PIVOT_CW, PIVOT_HALF } from '../core/directions';
import { parseVox } from '../core/poses';
import type { Piece } from '../core/types';

type Shape = Pick<Piece, 'w' | 'h' | 'z' | 'vox'>;

/** Every rotation that takes axes to axes, as rows of a matrix. */
const TURNS: number[][] = [];
for (const [a, b, c] of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]] as const) {
  for (let s = 0; s < 8; s++) {
    const m = new Array<number>(9).fill(0);
    m[a] = s & 1 ? -1 : 1; m[3 + b] = s & 2 ? -1 : 1; m[6 + c] = s & 4 ? -1 : 1;
    const det = m[0]! * (m[4]! * m[8]! - m[5]! * m[7]!) - m[1]! * (m[3]! * m[8]! - m[5]! * m[6]!) + m[2]! * (m[3]! * m[7]! - m[4]! * m[6]!);
    if (det > 0) TURNS.push(m);
  }
}

const points = (s: Shape): number[][] =>
  (s.vox ? parseVox(s.vox) : corners(s)).map(([x, y, l]) => [x + 0.5 - s.w / 2, l + 0.5 - s.z / 2, y + 0.5 - s.h / 2]);

const corners = (s: Shape): [number, number, number][] => {
  const out: [number, number, number][] = [];
  for (const x of [0, s.w - 1]) for (const y of [0, s.h - 1]) for (const l of [0, s.z - 1]) out.push([x, y, l]);
  return out;
};

const key = (ps: number[][]) => [...new Set(ps.map((p) => p.map((x) => Math.round(x * 2)).join()))].sort().join(' ');

const quaternion = (m: readonly number[]): Quaternion =>
  new Quaternion().setFromRotationMatrix(new Matrix4().set(m[0]!, m[1]!, m[2]!, 0, m[3]!, m[4]!, m[5]!, 0, m[6]!, m[7]!, m[8]!, 0, 0, 0, 0, 1));

/** A rotation that turns a piece built as `from` into the pose `to`, as near as possible to `like`. */
export function attitude(from: Shape, to: Shape, like?: Quaternion): Quaternion {
  const ps = points(from), want = key(points(to));
  let best: Quaternion | null = null, nearest = -1;
  for (const m of TURNS) {
    const turned = ps.map(([x, y, z]) => [0, 3, 6].map((r) => m[r]! * x! + m[r + 1]! * y! + m[r + 2]! * z!));
    if (key(turned) !== want) continue;
    const q = quaternion(m), d = like ? Math.abs(q.dot(like)) : m[4]!;
    if (d > nearest) { nearest = d; best = q; }
  }
  return best ?? new Quaternion();
}

/** Axis and angle of a move, in the scene's axes; angle 0 for a slide or a step. */
export function turnOf(move: number): { axis: 'x' | 'y' | 'z'; angle: number } {
  const k = plainKey(move);
  if (isPivot(move)) return { axis: 'y', angle: ((k & 1) === (PIVOT_CW & 1) ? -1 : 1) * (Math.PI / 2) * (k >= PIVOT_CW + PIVOT_HALF ? 2 : 1) };
  if (isSlide(move)) return { axis: 'x', angle: 0 };
  if (k === N || k === S) return { axis: 'x', angle: k === S ? Math.PI / 2 : -Math.PI / 2 };
  return { axis: 'z', angle: k === E ? -Math.PI / 2 : Math.PI / 2 };
}
