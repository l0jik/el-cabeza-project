/** Machined metal that mirrors the studio and, below the horizon, the engraved stone it stands on. */
import { Matrix4, Mesh, MeshStandardMaterial, type BufferGeometry, type Object3D } from 'three';
import type { Player } from '../../core/types';
import { GRID_GLSL, type StoneUniforms } from './stone';

/** Steel, and brushed aluminum: chrome gave back too much (the owner). `brush` is how far a brushed face smears what it mirrors across its grain; none is polished. */
const METAL: Record<Player, { color: number; roughness: number; gain: number; brush: number }> = {
  light: { color: 0xa4a8ae, roughness: 0.36, gain: 1, brush: 0.3 },
  dark: { color: 0x6a6157, roughness: 0.23, gain: 1, brush: 0 },
};

/**
 * Three's reflection lookup, extended: a ray that goes down meets the board, so it brings back the
 * grid's lines and, by way of the polish, the lights above. `IMAGE` is the same metal seen in the stone.
 */
const REFLECT = `
  /* The lights stand near, so each block, and each part of a face, sees them from its own place. */
  vec3 room(vec3 d, vec3 p, float r) { d = normalize(d * 9. + p); return textureLod(envMap, envMapRotation * d, roughnessToMip(r)).rgb * envMapIntensity; }
  #ifdef BRUSHED
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    /* Scratches: long along the grain, a hair wide across it. Gone where they would be finer than the picture. */
    float hairs(vec2 p, float n) {
      p *= vec2(n * .035, n); float w = 1. - smoothstep(.35, 1.1, fwidth(p.y)), row = floor(p.y), s = p.x + hash(vec2(row, 3.)) * 9.;
      return (mix(hash(vec2(row, floor(s))), hash(vec2(row, floor(s) + 1.)), smoothstep(0., 1., fract(s))) - .5) * w;
    }
  #endif
  vec3 mirrored(const in vec3 viewDir, const in vec3 normal, const in float roughness) {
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
  }
  vec3 getIBLRadiance(const in vec3 viewDir, const in vec3 normal, const in float roughness) {
    #if defined(BRUSHED) && !defined(IMAGE)
      /* The grain goes along the piece's own faces, and turns over with it. */
      bool lid = abs(vFace.y) > .7; vec3 across = normalize(lid ? vAcrossZ : vAcrossY);
      vec2 p = lid ? vec2(vOwn.x, vOwn.z) : vec2(abs(vFace.x) > abs(vFace.z) ? vOwn.z : vOwn.x, vOwn.y);
      float hair = hairs(p / Q, 34.) + .8 * hairs(p / Q + 7., 80.);
      // Not round the edges, where it would ripple.
      hair *= .75 * smoothstep(.9, .995, max(max(abs(vFace.x), abs(vFace.y)), length(vFace.xz) * step(abs(vFace.y), .1)) / length(vFace));
      vec3 c = vec3(0.);
      #ifdef PLAIN
        c = mirrored(viewDir, normalize(normal + across * hair * .5 * brush), min(1., roughness + .1));
      #else
      for (int i = -1; i <= 1; i++) c += mirrored(viewDir, normalize(normal + across * (float(i) * .8 + hair * .5) * brush), roughness) * (i == 0 ? .4 : .3);
      #endif
      return c * (1. + hair * .16);
    #else
      return mirrored(viewDir, normal, roughness);
    #endif
  }`;

const OWN = '\n#ifdef BRUSHED\nvarying vec3 vOwn; varying vec3 vFace; varying vec3 vAcrossY; varying vec3 vAcrossZ; uniform float brush;\n#endif\n';

function steel(side: Player, image: boolean, u: StoneUniforms, plain: boolean): MeshStandardMaterial {
  const m = METAL[side], mat = new MeshStandardMaterial({ color: m.color, metalness: 1, roughness: m.roughness });
  if (image) mat.defines = { ...mat.defines, IMAGE: '' };
  if (m.brush) mat.defines = { ...mat.defines, BRUSHED: '', ...(plain ? { PLAIN: '' } : {}) };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { size: u.size, gain: { value: m.gain }, brush: { value: m.brush } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt; ${OWN}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.)).xyz;\n#ifdef BRUSHED\nvOwn = position; vFace = normal; vAcrossY = normalMatrix * vec3(0., 1., 0.); vAcrossZ = normalMatrix * vec3(0., 0., 1.);\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt; uniform float gain; ${OWN} ${GRID_GLSL}`)
      .replace('#include <envmap_physical_pars_fragment>', `vec3 getIBLIrradiance(const in vec3 n) { return vec3(0.); }\n${REFLECT}`);
    // In the stone: as much as the polish gives back at this angle, dimmer with depth.
    if (image) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float graze = 1. - abs(normalize(cameraPosition - vAt).y);
      outgoingLight *= (.055 + .25 * pow(graze, 5.)) * exp(vAt.y * .42);
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `cromo-steel-${image}-${m.brush > 0}`;
  return mat;
}

const FLIP = new Matrix4().makeScale(1, -1, 1);

/** Both sides' metal, and the images of their pieces in the board. */
export class Steel {
  readonly metal: Record<Player, MeshStandardMaterial>;
  readonly #image: Record<Player, MeshStandardMaterial>;
  readonly #images = new Map<Object3D, Mesh>();

  /** `plain`: one look into the room for each point, not three. */
  constructor(readonly root: Object3D, u: StoneUniforms, plain = false) {
    this.metal = { dark: steel('dark', false, u, plain), light: steel('light', false, u, plain) };
    this.#image = { dark: steel('dark', true, u, plain), light: steel('light', true, u, plain) };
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
