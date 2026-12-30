/** Where a moving piece is at every instant. Pure functions of time, so a finger can drive them as well as a clock. */
import { Quaternion, Vector3 } from 'three';
import { DCOL, DROW, isPivot, plainKey, PIVOT_CW, PIVOT_HALF } from '../core/directions';
import { parseVox } from '../core/poses';
import type { Piece } from '../core/types';
import { quad, smooth } from './ease';
import { CUBE, Q, type Layout } from './layout';
import { turnOf } from './orient';

export const ROLL_MS = 500;
export const HALF_TURN_MS = 800;
export const durationOf = (key: number): number =>
  isPivot(key) && plainKey(key) >= PIVOT_CW + PIVOT_HALF ? HALF_TURN_MS : ROLL_MS;

export interface Motion {
  ms: number;
  /** Puts the piece where it is at `t` (0..1), its attitude relative to how it stood. */
  at(t: number, position: Vector3, turn: Quaternion): void;
}

const AXES = { x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0), z: new Vector3(0, 0, 1) };

export function motionOf(layout: Layout, from: Piece, to: Piece, key: number): Motion {
  const a = new Vector3(...layout.rest(from)), b = new Vector3(...layout.rest(to)), ms = durationOf(key);
  const { axis, angle } = turnOf(key);
  if (!angle || from.type === 'cabeza') {
    return { ms, at: (t, p, q) => { p.lerpVectors(a, b, quad(t)); q.identity(); } };
  }
  const hinge = a.clone();
  if (axis === 'y') {
    // About the middle of the one cube it stands on.
    const [x, y] = parseVox(from.vox!).find((c) => c[2] === 0)!;
    hinge.x += (x + 0.5 - from.w / 2) * CUBE; hinge.z += (y + 0.5 - from.h / 2) * CUBE;
  } else {
    // About the piece's own lower edge, not the grid line, or it would float.
    const k = plainKey(key);
    hinge.y = 0;
    hinge.x += (DCOL[k]! * from.w * CUBE) / 2; hinge.z += (DROW[k]! * from.h * CUBE) / 2;
  }
  const arm = a.clone().sub(hinge), end = new Vector3().copy(arm).applyAxisAngle(AXES[axis], angle).add(hinge);
  // Cubes are smaller than squares, so turning alone lands short. The rest is made up
  // late and arrives with no speed left, or the piece would snap as it lands.
  const rest = b.clone().sub(end);
  return {
    ms,
    at: (t, p, q) => {
      q.setFromAxisAngle(AXES[axis], angle * quad(t));
      p.copy(arm).applyQuaternion(q).add(hinge).addScaledVector(rest, axis === 'y' ? quad(t) : smooth(t) ** 2);
    },
  };
}

/** The square a move enters first; for a drop into a black hole, its mouth. */
export function mouthOf(from: Piece, key: number): Piece {
  const k = plainKey(key) & 7;
  return { ...from, row: from.row + DROW[k]!, col: from.col + DCOL[k]! };
}

/**
 * Interlocked odd shapes would overlap by a hair, as each is drawn about its own middle.
 * Returns how far to nudge each such piece apart.
 */
export function pressed(pieces: readonly Piece[], layout: Layout): Map<string, [number, number]> {
  const out = new Map<string, [number, number]>();
  if (!pieces.some((p) => p.vox)) return out;
  const solid = pieces.filter((p) => p.type !== 'cabeza').map((p) => {
    const [x, , z] = layout.rest(p);
    return { p, x, z, ox: 0, oz: 0, cells: (p.vox ? parseVox(p.vox) : boxCells(p)) };
  });
  for (let pass = 0; pass < 6; pass++) for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
    const a = solid[i]!, b = solid[j]!;
    if ((!a.p.vox && !b.p.vox) || Math.abs(a.x - b.x) > 6 * Q || Math.abs(a.z - b.z) > 6 * Q) continue;
    for (const [ax, ay, al] of a.cells) for (const [bx, by, bl] of b.cells) {
      if (al !== bl || Math.abs(a.p.col + ax - b.p.col - bx) + Math.abs(a.p.row + ay - b.p.row - by) !== 1) continue;
      const dx = a.x + a.ox + (ax + 0.5 - a.p.w / 2) * CUBE - (b.x + b.ox + (bx + 0.5 - b.p.w / 2) * CUBE);
      const dz = a.z + a.oz + (ay + 0.5 - a.p.h / 2) * CUBE - (b.z + b.oz + (by + 0.5 - b.p.h / 2) * CUBE);
      const lapX = CUBE - Math.abs(dx), lapZ = CUBE - Math.abs(dz);
      if (lapX <= 1e-4 || lapZ <= 1e-4) continue;
      if (lapX < lapZ) { const s = (Math.sign(dx) * lapX) / 2; a.ox += s; b.ox -= s; } else { const s = (Math.sign(dz) * lapZ) / 2; a.oz += s; b.oz -= s; }
    }
  }
  const cap = (v: number) => Math.max(-0.3, Math.min(0.3, v));
  for (const s of solid) if (s.ox || s.oz) out.set(s.p.id, [cap(s.ox), cap(s.oz)]);
  return out;
}

function boxCells(p: Piece): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let x = 0; x < p.w; x++) for (let y = 0; y < p.h; y++) for (let l = 0; l < p.z; l++) out.push([x, y, l]);
  return out;
}
