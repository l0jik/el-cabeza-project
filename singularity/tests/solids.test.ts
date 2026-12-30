import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { ORIENTATIONS } from '../src/core/pieces';
import { CARDINALS } from '../src/core/directions';
import { POSES, poseId } from '../src/core/poses';
import { CUBE } from '../src/scene/layout';
import { solidGeometry, solidEdges } from '../src/scene/solids';
import { attitude, turnOf } from '../src/scene/orient';

const shapes = Object.values(ORIENTATIONS).flat();

describe('rounded solids', () => {
  it('are watertight, face outward and hold the right volume', () => {
    for (const s of shapes) for (const edge of [0.05, 0.03]) {
      const g = solidGeometry(s, { edge }), p = g.getAttribute('position'), n = g.getAttribute('normal'), ix = g.index!.array;
      const id = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].map((x) => Math.round(x * 1e4)).join();
      const edges = new Map<string, number>();
      let volume = 0;
      const a = new Vector3(), b = new Vector3(), c = new Vector3(), m = new Vector3();
      for (let t = 0; t < ix.length; t += 3) {
        const [i, j, k] = [ix[t]!, ix[t + 1]!, ix[t + 2]!];
        const ids = [id(i), id(j), id(k)];
        if (new Set(ids).size < 3) continue;
        a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, j); c.fromBufferAttribute(p, k);
        volume += a.dot(m.crossVectors(b, c)) / 6;
        const face = m.crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
        const mean = new Vector3().fromBufferAttribute(n, i).add(new Vector3().fromBufferAttribute(n, j)).add(new Vector3().fromBufferAttribute(n, k)).normalize();
        expect(face.dot(mean), JSON.stringify(s)).toBeGreaterThan(0.7);
        for (const [x, y] of [[0, 1], [1, 2], [2, 0]]) {
          const e = `${ids[x!]}>${ids[y!]}`, back = `${ids[y!]}>${ids[x!]}`;
          if (edges.get(back)) edges.set(back, edges.get(back)! - 1); else edges.set(e, (edges.get(e) ?? 0) + 1);
        }
      }
      expect([...edges.values()].filter(Boolean).length, `open edges of ${JSON.stringify(s)}`).toBe(0);
      const cubes = s.vox ? s.vox.split(';').length : s.w * s.h * s.z;
      expect(volume / (cubes * CUBE ** 3)).toBeGreaterThan(0.95);
      expect(volume / (cubes * CUBE ** 3)).toBeLessThan(1);
    }
  });
  it('trace each hard edge of a box once', () => { expect(solidEdges({ w: 1, h: 2, z: 1 }).length).toBe(12 * 6); });
});

describe('attitudes', () => {
  it('rolling a mesh lands it in exactly the pose the rules give', () => {
    for (const s of shapes) {
      const pose = POSES[poseId(s.w, s.h, s.z, s.vox)]!;
      for (const dir of CARDINALS) {
        const next = POSES[pose.rolls[dir]!.pose]!, { axis, angle } = turnOf(dir);
        const q = new Quaternion().setFromAxisAngle(new Vector3(+(axis === 'x'), +(axis === 'y'), +(axis === 'z')), angle);
        expect(Math.abs(attitude(pose, next, q).dot(q)), `${JSON.stringify(s)} ${dir}`).toBeCloseTo(1, 5);
      }
    }
  });
});
