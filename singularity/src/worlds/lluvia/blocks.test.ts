import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ORIENTATIONS } from '../../core/pieces';
import { CUBE } from '../../scene/layout';
import { seeded } from '../../scene/kit';
import { cubesOf } from '../noir/mason';
import { glassBlock } from './blocks';

describe('a block of glass in its tubes', () => {
  it('is closed in every nook: from nowhere does one look in between the glass and a tube', () => {
    const random = seeded(5), some = (a: number, b: number): number => a + (b - a) * random(), ray = new Raycaster();
    let looks = 0;
    for (const [type, list] of Object.entries(ORIENTATIONS)) for (const [i, o] of list.entries()) {
      if (!o.vox) continue;
      const p = { id: 'light-x', type, owner: 'light', row: 0, col: 0, ...o } as unknown as Parameters<typeof glassBlock>[0], { list: cubes, has } = cubesOf(p), half = [p.w, p.z, p.h], mesh = new Mesh(glassBlock(p), new MeshBasicMaterial({ side: DoubleSide }));
      const behind: string[] = [];
      // An edge along b with a cube on each side of it but one is a nook; looked into from that one.
      for (const cube of cubes) for (let b = 0; b < 3; b++) for (const x of [-1, 1]) for (const y of [-1, 1]) {
        const a = (b + 1) % 3, n = (b + 2) % 3, by = (u: number, v: number): [number, number, number] => { const q = [...cube] as [number, number, number]; q[a]! += u; q[n]! += v; return q; };
        if (!has(...by(x, 0)) || !has(...by(x, y)) || has(...by(0, y))) continue;
        for (let k = 0; k < 150; k++) {
          const at = new Vector3().fromArray(cube.map((c, axis) => c - half[axis]! / 2)), to = new Vector3();
          at.setComponent(b, at.getComponent(b) + some(0.03, 0.97)); at.setComponent(a, at.getComponent(a) + (x > 0 ? 1 : 0) + some(-0.035, 0.035)); at.setComponent(n, at.getComponent(n) + (y > 0 ? 1 : 0) + some(-0.035, 0.035));
          at.multiplyScalar(CUBE);
          to.setComponent(a, -x * some(0.02, 1)); to.setComponent(n, y * some(0.02, 1)); to.setComponent(b, some(-1, 1)); to.normalize();
          // From the open corner of the nook towards its edge, from close by, so that nothing else is in the way.
          ray.set(at.clone().addScaledVector(to, 0.3), to.clone().negate());
          const out = (axis: number, way: number): number => (ray.ray.origin.getComponent(axis) - (cube[axis]! - half[axis]! / 2 + (way > 0 ? 1 : 0)) * CUBE) * way;
          if (-out(a, x) < 0.05 || out(n, y) < 0.05) continue;
          looks++;
          const first = ray.intersectObject(mesh)[0];
          if (first && first.face!.normal.dot(ray.ray.direction) > 0) behind.push(`${ray.ray.origin.toArray().map((v) => v.toFixed(3))} towards ${ray.ray.direction.toArray().map((v) => v.toFixed(2))}`);
        }
      }
      expect(behind.slice(0, 2), `${type} ${i}: ${behind.length} looks in`).toEqual([]);
      mesh.geometry.dispose();
    }
    expect(looks).toBeGreaterThan(5000);
  });
});
