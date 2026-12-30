/** Machined metal that mirrors the studio and, below the horizon, the engraved stone it stands on. */
import { Matrix4, Mesh, MeshStandardMaterial, type BufferGeometry, type Object3D } from 'three';
import type { Player } from '../../core/types';
import { GRID_GLSL, type StoneUniforms } from './stone';

const METAL: Record<Player, { color: number; roughness: number; gain: number }> = {
  light: { color: 0xf4f5f7, roughness: 0.06, gain: 1.15 },
  dark: { color: 0x6a6157, roughness: 0.23, gain: 1 },
};

/**
 * Three's reflection lookup, extended: a ray that goes down meets the board, so it brings back the
 * grid's lines and, by way of the polish, the lights above. `IMAGE` is the same metal seen in the stone.
 */
const REFLECT = `
  /* The lights stand near, so each block, and each part of a face, sees them from its own place. */
  vec3 room(vec3 d, vec3 p, float r) { d = normalize(d * 9. + p); return textureLod(envMap, envMapRotation * d, roughnessToMip(r)).rgb * envMapIntensity; }
  vec3 getIBLRadiance(const in vec3 viewDir, const in vec3 normal, const in float roughness) {
    vec3 r = transformDirectionByInverseViewMatrix(normalize(mix(reflect(-viewDir, normal), normal, pow4(roughness))), viewMatrix), p = vAt;
    #ifdef IMAGE
      r.y = -r.y; p.y = -p.y;
    #endif
    vec3 c = room(r, p, roughness);
    if (r.y < 0.) {
      float t = max(p.y, 0.) / max(-r.y, .02); vec2 q = p.xz + r.xz * t;
      float blur = .012 + t * (.012 + roughness * .55), off = beyond(q) - .42;
      vec2 l = abs(toLines(q)); float line = (1. - smoothstep(.0, blur, min(l.x, l.y))) * min(1., .03 / blur) * step(beyond(q), .02);
      vec3 stone = vec3(.016, .017, .020) + room(vec3(r.x, -r.y, r.z), vec3(q.x, 0., q.y), max(roughness, .16)) * .16 + line * vec3(.30, .31, .34);
      // Close under the block there is no light left between it and the stone.
      stone *= mix(.25, 1., smoothstep(0., .32, p.y));
      c = mix(stone, c, smoothstep(-.02, .02 + blur, off) * .9);
    }
    return c * gain;
  }`;

function steel(side: Player, image: boolean, u: StoneUniforms): MeshStandardMaterial {
  const m = METAL[side], mat = new MeshStandardMaterial({ color: m.color, metalness: 1, roughness: m.roughness });
  if (image) mat.defines = { ...mat.defines, IMAGE: '' };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { size: u.size, gain: { value: m.gain } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt; uniform float gain; ${GRID_GLSL}`)
      .replace('#include <envmap_physical_pars_fragment>', `vec3 getIBLIrradiance(const in vec3 n) { return vec3(0.); }\n${REFLECT}`);
    // In the stone: as much as the polish gives back at this angle, dimmer with depth.
    if (image) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float graze = 1. - abs(normalize(cameraPosition - vAt).y);
      outgoingLight *= (.055 + .25 * pow(graze, 5.)) * exp(vAt.y * .42);
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `cromo-steel-${image}`;
  return mat;
}

const FLIP = new Matrix4().makeScale(1, -1, 1);

/** Both sides' metal, and the images of their pieces in the board. */
export class Steel {
  readonly metal: Record<Player, MeshStandardMaterial>;
  readonly #image: Record<Player, MeshStandardMaterial>;
  readonly #images = new Map<Object3D, Mesh>();

  constructor(readonly root: Object3D, u: StoneUniforms) {
    this.metal = { dark: steel('dark', false, u), light: steel('light', false, u) };
    this.#image = { dark: steel('dark', true, u), light: steel('light', true, u) };
  }

  reflect(of: Object3D, geometry: BufferGeometry, side: Player): void {
    const m = new Mesh(geometry, this.#image[side]);
    m.matrixAutoUpdate = false;
    m.frustumCulled = false;
    m.renderOrder = -18;
    this.#images.set(of, m);
    this.root.add(m);
  }
  forget(of: Object3D): void { this.#images.get(of)?.removeFromParent(); this.#images.delete(of); }

  /** Each image where its piece is now, upside down. */
  follow(): void {
    for (const [of, image] of this.#images) {
      of.updateWorldMatrix(true, false);
      image.matrix.multiplyMatrices(FLIP, of.matrixWorld);
      image.matrixWorldNeedsUpdate = true;
    }
  }

  dispose(): void { for (const m of [...Object.values(this.metal), ...Object.values(this.#image)]) m.dispose(); }
}
