/** How the newcomers get from the black holes to their places: up, over everybody's heads and down flat, clear of one another. */
import { Quaternion, Vector3 } from 'three';
import type { Piece, Square } from '../core/types';
import { classicOpening } from '../game/setup';
import { clamp, smooth } from '../scene/ease';
import { CUBE, Q, type Layout } from '../scene/layout';
import { inward, slid } from './growth';

/** Seconds after the board has burst: the first one's start, from one to the next, and in the air. */
export const FIRST = 0.42, NEXT = 0.12, HOP = 0.62;
export interface Hop { piece: Piece; from: number; hole: Vector3; to: Vector3; axis: Vector3; high: number }
export interface Pose { p: Vector3; q: Quaternion; size: number }

/** Where it is, `t` seconds after the board burst. False while it is still in the hole. */
export function hopAt(h: Hop, t: number, out: Pose): boolean {
  const u = clamp((t - h.from) / HOP), on = smooth(clamp((u - 0.12) / 0.8));
  out.size = 0.1 + 0.9 * smooth(clamp((u - 0.06) / 0.5));
  out.p.set(h.hole.x + (h.to.x - h.hole.x) * on, -0.3 + (h.to.y + 0.3) * u + 4 * h.high * u * (1 - u), h.hole.z + (h.to.z - h.hole.z) * on);
  out.q.setFromAxisAngle(h.axis, -2 * Math.PI * (1 - smooth(u)));
  return u > 0;
}

/** The middles of a piece's cubes, seen from its own. */
const cubes = (p: Piece): Vector3[] => (p.vox ? p.vox.split(';').map((c) => c.split(',').map(Number)) : Array.from({ length: p.w * p.h * p.z }, (_, i) => [i % p.w, Math.floor(i / p.w) % p.h, Math.floor(i / (p.w * p.h))]))
  .map(([x, y, z]) => new Vector3((x! + 0.5 - p.w / 2) * Q, (z! + 0.5 - p.z / 2) * CUBE, (y! + 0.5 - p.h / 2) * Q));

type Body = (t: number) => { at: Vector3[]; size: number } | null;
const moving = (h: Hop): Body => {
  const own = cubes(h.piece), pose: Pose = { p: new Vector3(), q: new Quaternion(), size: 1 };
  return (t) => (hopAt(h, t, pose) ? { size: pose.size, at: own.map((c) => c.clone().multiplyScalar(pose.size).applyQuaternion(pose.q).add(pose.p)) } : null);
};
const STEP = 1 / 40;
/** How much two bodies are in each other's way, from the first one's start until it is down. */
function clash(a: Body, b: Body, from: number, enough: number): number {
  let sum = 0;
  for (let t = from; t <= from + HOP && sum < enough; t += STEP) {
    const x = a(t), y = b(t);
    if (x && y) for (const p of x.at) for (const q of y.at) sum += Math.max(0, 0.46 * CUBE * (x.size + y.size) - p.distanceTo(q));
  }
  return sum;
}

export function hops(guests: readonly Piece[], holes: readonly Square[], layout: Layout): Hop[] {
  const still = (p: Piece): Body => { const rest = new Vector3(...layout.rest(p)), at = cubes(p).map((c) => c.add(rest)); return (t) => { const off = slid(p, t) * Q * inward(p); return { at: off ? at.map((c) => c.clone().setZ(c.z + off)) : at, size: 1 }; }; };
  const there: Body[] = classicOpening(layout.rows, layout.cols).map(still), mouths = holes.map((s) => { const [x, z] = layout.centre(s); return new Vector3(x, 0, z); });
  return guests.map((piece, i) => {
    const to = new Vector3(...layout.rest(piece)), from = FIRST + i * NEXT;
    // Each comes out on its own side of the board, by whichever hole and as high as leaves the others alone.
    let best: Hop | null = null, least = Infinity;
    const near = mouths.filter((m) => m.z > 0 === (piece.owner === 'light')), first = (i >> 1) % near.length;
    for (const high of [2.9, 3.6, 2.3, 4.3, 5]) for (let k = 0; k < near.length; k++) {
      const hole = near[(first + k) % near.length]!;
      const h: Hop = { piece, from, hole, to, high, axis: new Vector3(to.z - hole.z, 0, hole.x - to.x).normalize() }, body = moving(h);
      let sum = 0;
      for (const o of there) { if (sum >= least) break; sum += clash(body, o, from, least - sum); }
      if (sum < least) { least = sum; best = h; }
      if (!least) break;
    }
    there.push(moving(best!));
    return best!;
  });
}
