/** The pieces: blocks of coloured glass framed in neon tube, lit from their edges inwards. */
import { CylinderGeometry, Matrix4, Quaternion, SphereGeometry, Vector3, type BufferGeometry } from 'three';
import type { Piece } from '../../core/types';
import { CUBE, DISC } from '../../scene/layout';
import { cubesOf, Mason, type V3 } from '../noir/mason';

/** Surfaces: a cube's face, the disc, the tube, the tube's inner ring on the disc. */
export const G = { face: 0, disc: 1, tube: 2 } as const;
const TUBE = 0.02, SHY = 0.012;

const AXES = [
  { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] }, { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] }, { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] }, { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] }, { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
] as const;

/** Each face knows which of its four sides are edges of the whole, so light can fall off from them. */
export function glassBlock(p: Piece): BufferGeometry {
  const m = new Mason(), { list, has } = cubesOf(p), half = [(p.w * CUBE) / 2, (p.z * CUBE) / 2, (p.h * CUBE) / 2] as const;
  for (const c of list) for (const { n, u, v } of AXES) {
    const beside = (a: V3, k: number, b: V3 = [0, 0, 0]) => has(c[0] + a[0] * k + b[0], c[1] + a[1] * k + b[1], c[2] + a[2] * k + b[2]);
    if (beside(n, 1)) continue;
    // 1, 2, 4, 8: this side is an edge, outward or inward.
    let flags = 0;
    [[u, -1], [u, 1], [v, -1], [v, 1]].forEach(([a, k], i) => { if (!beside(a as V3, k as number) || beside(a as V3, k as number, n)) flags |= 1 << i; });
    // Drawn in a hair at outer edges, to sit inside the tubes; in a nook on to the other wall, which is drawn back by as much.
    const trim = (a: V3, k: number) => (!beside(a, k) ? SHY : beside(a, k, n) ? -SHY : 0), at = (i: number) => (c[i]! + 0.5) * CUBE - half[i]! + n[i]! * (CUBE / 2 - SHY);
    const lo = -CUBE / 2 + trim(u, -1), hi = CUBE / 2 - trim(u, 1), bo = -CUBE / 2 + trim(v, -1), to = CUBE / 2 - trim(v, 1);
    m.quad([0, 1, 2].map((i) => at(i) + u[i]! * lo + v[i]! * bo) as unknown as V3, u.map((x) => x * (hi - lo)) as unknown as V3, v.map((x) => x * (to - bo)) as unknown as V3, 1, G.face, [0, 0, 1, 1], flags);
  }
  tubes(m, p);
  return m.build();
}

function add(m: Mason, g: BufferGeometry): void {
  const f = g.index ? g.toNonIndexed() : g, p = f.attributes['position']!, n = f.attributes['normal']!;
  for (let i = 0; i < p.count; i++) m.vertex([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)], 1, 0, 0, G.tube, 0);
  f.dispose(); g.dispose();
}

/**
 * A tube along every edge, as far inside the shape as the glass is, so that its outer side and the glass's are flush. Inside is where the cubes are, not where the middle is: pulled towards
 * that, the tubes in the nook of an odd shape stood off the glass, and one looked in behind them.
 */
function tubes(m: Mason, p: Piece): void {
  const { list, has } = cubesOf(p), half = [(p.w * CUBE) / 2, (p.z * CUBE) / 2, (p.h * CUBE) / 2] as const, done = new Set<string>(), joints = new Map<string, Vector3>();
  const up = new Vector3(0, 1, 0), turn = new Quaternion(), one = new Vector3(1, 1, 1);
  for (const cell of list) for (let b = 0; b < 3; b++) for (const i of [0, 1]) for (const j of [0, 1]) {
    const a = (b + 1) % 3, n = (b + 2) % 3, at = [...cell] as [number, number, number];
    at[a]! += i; at[n]! += j;
    const key = `${at.join()}|${b}`;
    if (done.has(key)) continue;
    done.add(key);
    /** The four cubes round the edge, or round the line before or after it (`l`): -a-n, +a-n, -a+n, +a+n. */
    const round = (l: number) => [[-1, -1], [0, -1], [-1, 0], [0, 0]].map(([x, y]) => { const q = [...at] as [number, number, number]; q[b]! += l; q[a]! += x!; q[n]! += y!; return has(...q) ? 1 : 0; }) as [number, number, number, number];
    const [q0, q1, q2, q3] = round(0), filled = q0 + q1 + q2 + q3, sum = (l: number) => round(l).reduce((s: number, x) => s + x, 0);
    // In the middle of it all, or where two cubes side by side make one wall: no edge.
    if (filled === 4 || (filled === 2 && q0 !== q3)) continue;
    const ends = [sum(-1), sum(1)].map((past, e) => {
      const v = new Vector3(), into = (axis: number, way: number): void => { v.setComponent(axis, at[axis]! * CUBE - half[axis]! + Math.sign(way) * SHY); };
      into(a, q1 + q3 - q0 - q2); into(n, q2 + q3 - q0 - q1);
      at[b]! += e; into(b, (filled - past) * (e ? -1 : 1)); at[b]! -= e;
      return v;
    }) as [Vector3, Vector3], long = ends[0].distanceTo(ends[1]);
    turn.setFromUnitVectors(up, ends[1].clone().sub(ends[0]).normalize());
    add(m, new CylinderGeometry(TUBE, TUBE, long, 7, 1, true).applyMatrix4(new Matrix4().compose(ends[0].clone().add(ends[1]).multiplyScalar(0.5), turn, one)));
    for (const v of ends) joints.set(v.toArray().map((x) => x.toFixed(3)).join(), v);
  }
  for (const v of joints.values()) add(m, new SphereGeometry(TUBE, 7, 4).translate(v.x, v.y, v.z));
}

/** The Cabeza: a low lens with a tube round its rim and another on its crown. */
export function glassDisc(): BufferGeometry {
  const m = new Mason(), r = DISC.radius - 0.012, y = DISC.height / 2, n = 48;
  m.turned(0, 0, [[0, -y], [r, -y], [r, y - 0.02]], n, 1, G.disc);
  m.turned(0, 0, [[r, y - 0.02], [r * 0.62, y - 0.004], [0, y]], n, 1, G.disc);
  const ring = (at: number, h: number, t: number) => m.turned(0, 0, Array.from({ length: 9 }, (_, i): [number, number] => [at + Math.cos((i / 8) * 2 * Math.PI - Math.PI / 2) * t, h + Math.sin((i / 8) * 2 * Math.PI - Math.PI / 2) * t]), n, 1, G.tube);
  ring(r, y - 0.018, TUBE * 1.05);
  ring(r, -y + 0.02, TUBE * 0.9);
  ring(r * 0.46, y, TUBE * 0.85);
  return m.build();
}
