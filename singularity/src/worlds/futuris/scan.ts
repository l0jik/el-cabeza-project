/** Planes of light drawn through the glass: where one passes, the fine structure inside a piece shows. */
import { Color, Vector4, type MeshPhysicalMaterial } from 'three';
import { WAVE, WHOLE, type Crack } from './crack';

const LENGTH = 1.7;
/** Where a plane is, how bright, how thick, and 1 if it lies flat and climbs instead of crossing the board. */
export type Plane = { value: Vector4 };

/** Teaches a glass to show its structure where `plane` is, and to open where the wave of a crack is. All of them share one program. */
export function structured(m: MeshPhysicalMaterial, line: number, plane: Plane, crack: Crack = WHOLE): MeshPhysicalMaterial {
  m.customProgramCacheKey = () => 'futuris-scan';
  m.onBeforeCompile = (s) => {
    s.uniforms['plane'] = plane;
    s.uniforms['wire'] = { value: new Color(line) };
    Object.assign(s.uniforms, crack);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vIn;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.)).xyz; vIn = position - normal * .02;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt; varying vec3 vIn; uniform vec4 plane; uniform vec3 wire;\n${WAVE}`)
      .replace('#include <emissivemap_fragment>', `
        float shown = 0.;
        if (wave.w > -1.) {
          vec3 at = (vIn + hull.xyz) / fine, a = fwidth(at) + 1e-4, n = abs(normalize(cross(dFdx(vIn), dFdy(vIn)))), g = abs(fract(at) - .5); float gone = through(floor(at));
          if (gone > 0. && gone < 1.) discard;
          vec3 l = smoothstep(vec3(.5) - a * 1.4, vec3(.5) - a * .4, g) * step(n, vec3(.6));
          shown = max(l.x, max(l.y, l.z)) * (gone <= 0. ? smoothstep(-.55, 0., gone) : smoothstep(1.6, 1., gone));
          totalEmissiveRadiance += wire * shown * .8;
        }
        if (plane.y > 0.) {
          float off = mix(vAt.z, vAt.y, plane.w) - plane.x, band = exp(-off * off / (plane.z * plane.z)), front = exp(-off * off / .001225);
          vec3 n = abs(normalize(cross(dFdx(vAt), dFdy(vAt)))), g = abs(fract(vAt / .174 + .5) - .5) * .174, a = fwidth(vAt) + 1e-4;
          vec3 l = (1. - smoothstep(vec3(.003), .003 + a, g)) * step(n, vec3(.6));
          shown = (max(l.x, max(l.y, l.z)) * band * .55 + front * .7) * plane.y;
          totalEmissiveRadiance += wire * shown;
        }`)
      // The structure stays plain when the glass round it thins.
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = max(gl_FragColor.a, min(1., shown));');
  };
  return m;
}

export class Scan {
  readonly #plane: Plane = { value: new Vector4(0, 0, 0.5, 0) };
  readonly #mine: MeshPhysicalMaterial[] = [];
  #from = -99;
  #half = 6;
  #dir = 1;

  through(m: MeshPhysicalMaterial, line: number): MeshPhysicalMaterial { this.#mine.push(m); return structured(m, line, this.#plane); }

  /** From one player's side to the other's; returns how long it takes. */
  run(now: number, depth: number, dir: 1 | -1): number { this.#from = now; this.#half = depth / 2 + 0.6; this.#dir = dir; return LENGTH; }
  tick(now: number): void {
    const u = (now - this.#from) / LENGTH, p = this.#plane.value;
    p.y = u > 0 && u < 1 ? Math.min(1, 8 * u, 8 * (1 - u)) : 0;
    p.x = this.#dir * this.#half * (2 * u - 1);
  }
  dispose(): void { for (const m of this.#mine) m.dispose(); }
}
