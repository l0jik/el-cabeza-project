/**
 * The lines along a piece's edges. They lie a hair inside its corners: still clear of the rounded glass, and of the board
 * it stands on. Each knows the two faces it runs between. Where both are turned away it is on the far side of the piece,
 * and is drawn by itself, before the glass, to be seen through it: the owner had both ways side by side, and chose this.
 */
import { BufferAttribute, BufferGeometry, LineBasicMaterial } from 'three';
import type { Piece } from '../../core/types';
import { DISC } from '../../scene/layout';
import { cellsOf } from '../../scene/solids';

/** How far inside an outward corner (one rounded by 0.03 leaves room for 0.0088), inside the finer rim of the Cabeza, and out of an inward corner. */
const IN = 0.007, RIM = 0.002, OUT = 0.003;
/** Parts of a circle. */
const ROUND = 72;

export function edgesOf(p: Piece): BufferGeometry {
  const at: number[] = [], one: number[] = [], two: number[] = [];
  const line = (a: readonly number[], b: readonly number[], m: readonly number[], n: readonly number[]): void => { at.push(...a, ...b); one.push(...m, ...m); two.push(...n, ...n); };
  if (p.type === 'cabeza') {
    const r = DISC.radius - RIM, y = DISC.height / 2 - RIM, on = (k: number, far: number, h: number): number[] => { const a = (k / ROUND) * 2 * Math.PI; return [Math.cos(a) * far, h, Math.sin(a) * far]; };
    for (const s of [-1, 1]) for (let k = 0; k < ROUND; k++) line(on(k, r, s * y), on(k + 1, r, s * y), on(k + 0.5, 1, 0), [0, s, 0]);
  } else {
    const { size, list, has, bounds } = cellsOf(p), unit = (k: number, d: number): number[] => [0, 1, 2].map((i) => (i === k ? d : 0));
    for (const c of list) {
      /** Is there a cube so many steps from this one? */
      const cube = (...steps: (readonly [axis: number, way: number])[]): boolean => { const o = [...c] as [number, number, number]; for (const [k, d] of steps) o[k]! += d; return has(...o); };
      const side = (k: number, d: number): number => (c[k]! + (d > 0 ? 1 : 0)) * size[k]! - bounds[k]! / 2;
      // Between a face across the axis n and one across a, along b. Every edge has one such order, and comes up once.
      for (let n = 0; n < 2; n++) for (const s of [1, -1]) for (let a = n + 1; a < 3; a++) for (const d of [1, -1]) {
        const inward = cube([a, d], [n, s]), b = 3 - n - a;
        if (cube([n, s]) || (!inward && cube([a, d]))) continue;
        const ends = [-1, 1].map((e) => {
          const on = cube([b, e]), wall = inward ? cube([b, e], [a, d], [n, s]) : cube([b, e], [n, s]) || cube([b, e], [a, d]), to = [0, 0, 0];
          to[n] = side(n, s) + (inward ? OUT * s : -IN * s);
          to[a] = side(a, d) - (inward ? OUT * d : IN * d);
          // It meets the others where the piece ends, and goes to the line up the wall where one rises across it.
          to[b] = side(b, e) + e * (!on && !wall ? -IN : on && wall && !inward ? IN : 0);
          return to;
        });
        line(ends[0]!, ends[1]!, unit(n, s), unit(a, inward ? -d : d));
      }
    }
  }
  const g = new BufferGeometry();
  for (const [name, v] of [['position', at], ['one', one], ['two', two]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(v), 3));
  return g;
}

/** Draws only the edges on the far side. */
export function farLine(color: number): LineBasicMaterial {
  const m = new LineBasicMaterial({ color, transparent: true, depthWrite: false });
  m.customProgramCacheKey = () => 'futuris-far';
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 one; attribute vec3 two;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec3 way = position - (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
        if (dot(one, way) < 0. || dot(two, way) < 0.) gl_Position = vec4(2., 2., 2., 1.);`);
  };
  return m;
}
