/** The pieces: blocks of coloured glass framed in neon tube, lit from their edges inwards. */
import { CylinderGeometry, Matrix4, Quaternion, SphereGeometry, Vector3, type BufferGeometry } from 'three';
import type { Piece } from '../../core/types';
import { CUBE, DISC } from '../../scene/layout';
import { solidEdges } from '../../scene/solids';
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
    // Drawn in a hair at outer edges, to sit inside the tubes.
    const trim = (a: V3, k: number) => (beside(a, k) ? 0 : SHY), at = (i: number) => (c[i]! + 0.5) * CUBE - half[i]! + n[i]! * (CUBE / 2 - SHY);
    const lo = -CUBE / 2 + trim(u, -1), hi = CUBE / 2 - trim(u, 1), bo = -CUBE / 2 + trim(v, -1), to = CUBE / 2 - trim(v, 1);
    m.quad([0, 1, 2].map((i) => at(i) + u[i]! * lo + v[i]! * bo) as unknown as V3, u.map((x) => x * (hi - lo)) as unknown as V3, v.map((x) => x * (to - bo)) as unknown as V3, 1, G.face, [0, 0, 1, 1], flags);
  }
  tubes(m, solidEdges(p));
  return m.build();
}

function add(m: Mason, g: BufferGeometry): void {
  const f = g.index ? g.toNonIndexed() : g, p = f.attributes['position']!, n = f.attributes['normal']!;
  for (let i = 0; i < p.count; i++) m.vertex([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)], 1, 0, 0, G.tube, 0);
  f.dispose(); g.dispose();
}

function tubes(m: Mason, lines: Float32Array): void {
  const a = new Vector3(), b = new Vector3(), up = new Vector3(0, 1, 0), turn = new Quaternion(), one = new Vector3(1, 1, 1), joints = new Map<string, Vector3>();
  // Pulled in by half a tube, so the outer face of the glass and of the tube are flush.
  const draw = (v: Vector3) => v.set(v.x - Math.sign(v.x) * SHY, v.y - Math.sign(v.y) * SHY, v.z - Math.sign(v.z) * SHY);
  for (let i = 0; i < lines.length; i += 6) {
    draw(a.fromArray(lines, i)); draw(b.fromArray(lines, i + 3));
    const long = a.distanceTo(b);
    turn.setFromUnitVectors(up, b.clone().sub(a).normalize());
    add(m, new CylinderGeometry(TUBE, TUBE, long, 7, 1, true).applyMatrix4(new Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), turn, one)));
    for (const v of [a, b]) joints.set(v.toArray().map((x) => x.toFixed(2)).join(), v.clone());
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
