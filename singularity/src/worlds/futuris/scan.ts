/** A plane of light drawn through the glass: where it passes, the fine structure inside each piece shows. */
import { Color, Vector4, type MeshPhysicalMaterial } from 'three';

const LENGTH = 1.7;

export class Scan {
  /** Where the plane is, how bright, how thick. */
  readonly #plane = { value: new Vector4(0, 0, 0.5, 0) };
  readonly #mine: MeshPhysicalMaterial[] = [];
  #from = -99;
  #half = 6;
  #dir = 1;

  through(m: MeshPhysicalMaterial, line: number): MeshPhysicalMaterial {
    this.#mine.push(m);
    m.customProgramCacheKey = () => 'futuris-scan';
    m.onBeforeCompile = (s) => {
      s.uniforms['plane'] = this.#plane;
      s.uniforms['wire'] = { value: new Color(line) };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform vec4 plane; uniform vec3 wire;')
        .replace('#include <emissivemap_fragment>', `
          if (plane.y > 0.) {
            float band = exp(-pow((vAt.z - plane.x) / plane.z, 2.)), front = exp(-pow((vAt.z - plane.x) / .035, 2.));
            vec3 n = abs(normalize(cross(dFdx(vAt), dFdy(vAt)))), g = abs(fract(vAt / .174 + .5) - .5) * .174, a = fwidth(vAt) + 1e-4;
            vec3 l = (1. - smoothstep(vec3(.003), .003 + a, g)) * step(n, vec3(.6));
            totalEmissiveRadiance += wire * (max(l.x, max(l.y, l.z)) * band * .55 + front * .7) * plane.y;
          }`);
    };
    return m;
  }

  /** From one player's side to the other's; returns how long it takes. */
  run(now: number, depth: number, dir: 1 | -1): number { this.#from = now; this.#half = depth / 2 + 0.6; this.#dir = dir; return LENGTH; }
  tick(now: number): void {
    const u = (now - this.#from) / LENGTH, p = this.#plane.value;
    p.y = u > 0 && u < 1 ? Math.min(1, 8 * u, 8 * (1 - u)) : 0;
    p.x = this.#dir * this.#half * (2 * u - 1);
  }
  dispose(): void { for (const m of this.#mine) m.dispose(); }
}
