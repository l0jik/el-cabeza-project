/**
 * The monolith: one block of shungite, its top polished and engraved with the grid.
 * The top is drawn in two layers with the pieces' mirror images between them: first what
 * the polish reflects of the room, then the images (steel.ts), then the stone's own light on top.
 */
import { breathe } from '../../scene/pace';
import {
  AdditiveBlending, BoxGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry, Vector2, Vector4,
  type Texture, type WebGLProgramParametersWithUniforms,
} from 'three';
import { Bin, noiseField, painted, pixels, seeded } from '../../scene/kit';
import { Q, type Layout } from '../../scene/layout';

export const RINGS = 3;
/** Seconds the light takes to run out and cool. */
export const PULSE = 2.8;
/** Shared by everything that shows the stone or reflects it. */
export interface StoneUniforms {
  [name: string]: { value: unknown };
  size: { value: Vector2 };
  time: { value: number };
  /** Landings: x, z, start, half size. */
  hits: { value: Vector4[] };
  /** The raking band of light: direction, position, strength. */
  sweep: { value: Vector4 };
  /** The end of a Cabeza, or of a game: where, when, and how hot (1) or cool (0) the light is that runs out through the cuts. */
  pulse: { value: Vector4 };
}
export const stoneUniforms = (): StoneUniforms => ({
  size: { value: new Vector2(10, 10) }, time: { value: 0 },
  hits: { value: Array.from({ length: RINGS }, () => new Vector4(0, 0, -99, 1)) }, sweep: { value: new Vector4(1, 0, 0, 0) }, pulse: { value: new Vector4(0, 0, -99, 0) },
});

/** Distances to the engraving, for the stone and for the metal that mirrors it. */
export const GRID_GLSL = `
  uniform vec2 size;
  const float Q = ${Q.toFixed(4)};
  /* Signed distance to the nearest line each way; beyond the grid's edge, to the edge. */
  vec2 toLines(vec2 p) {
    vec2 g = clamp(p / Q + size * .5, vec2(-.5), size + .5);
    return (fract(g + .5) - .5) * Q;
  }
  float beyond(vec2 p) { vec2 o = abs(p) - size * Q * .5; return max(o.x, o.y); }`;

const WORLD_VERTEX = (s: WebGLProgramParametersWithUniforms): void => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
};

/** The cut's walls lean towards its middle and the slab's rim is eased, so both catch the studio's lights. */
const ENGRAVE = `
  vec2 cut = toLines(vAt.xz); float px = length(fwidth(vAt.xz)) + 1e-5, inside = step(beyond(vAt.xz), .03);
  const float HALF = .015;
  vec2 wall = (1. - smoothstep(HALF - px * .3, HALF + px * .7, abs(cut))) * inside * min(1., 2.2 * HALF / px);
  float groove = max(wall.x, wall.y);
  vec2 rim = size * Q * .5 + .42 - abs(vAt.xz); vec2 eased = 1. - smoothstep(.02, .02 + max(px, .02), rim);
  vec3 tilt = vec3(-sign(cut.x) * wall.x * .75 + sign(vAt.x) * eased.x * .8, 0., -sign(cut.y) * wall.y * .75 + sign(vAt.z) * eased.y * .8);
  normal = normalize(normal + (viewMatrix * vec4(tilt, 0.)).xyz);`;

export class Stone {
  readonly root = new Group();
  readonly #bin = new Bin();
  readonly #gloss: MeshStandardMaterial;
  readonly #body: MeshStandardMaterial;
  readonly #sides: MeshStandardMaterial;
  readonly #depth = { value: 10 };
  /** Pattern widths per scene unit. */
  readonly #spread = { value: 0.083 };

  constructor(readonly uniforms: StoneUniforms, texture: Texture) {
    const { uniforms: u } = this;
    this.#bin.add(texture);
    const shared = (s: WebGLProgramParametersWithUniforms) => { Object.assign(s.uniforms, u, { grain: { value: texture }, spread: this.#spread }); WORLD_VERTEX(s); };

    this.#gloss = this.#bin.add(new MeshStandardMaterial({ color: 0x141517, metalness: 1, roughness: 0.24, depthWrite: false }));
    this.#gloss.onBeforeCompile = (s) => {
      shared(s);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt; uniform sampler2D grain; uniform float spread; ${GRID_GLSL}`)
        .replace('#include <roughnessmap_fragment>', `vec4 cloud = texture2D(grain, vAt.xz * spread + .5); float roughnessFactor = roughness + .06 * (1. - cloud.r) + .10 * cloud.b;`)
        .replace('#include <normal_fragment_maps>', ENGRAVE)
        // Lamps would burn a spot into the polish; only soft boxes may show in it.
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= .08;')
        // A satin polish: what is bright in the room shows as a sheen, never as a white patch.
        .replace('#include <opaque_fragment>', 'outgoingLight /= 1. + 4. * max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));\n#include <opaque_fragment>');
    };

    this.#body = this.#bin.add(new MeshStandardMaterial({ color: 0xffffff, metalness: 0, roughness: 0.62, transparent: true, depthWrite: false, blending: AdditiveBlending }));
    this.#body.onBeforeCompile = (s) => {
      shared(s);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt; uniform sampler2D grain; uniform float spread; uniform float time; uniform vec4 hits[${RINGS}]; uniform vec4 sweep; uniform vec4 pulse; ${GRID_GLSL}`)
        .replace('#include <normal_fragment_maps>', ENGRAVE)
        // The room is the lower layer's business; this one has only the lamps.
        .replace('#include <envmap_physical_pars_fragment>', 'vec3 getIBLIrradiance(vec3 n) { return vec3(.10); } vec3 getIBLRadiance(vec3 v, vec3 n, float r) { return vec3(0.); }')
        .replace('#include <map_fragment>', `
          // One block, one pattern: the cloud and the hairlines span the slab whatever its size and never repeat on it.
          vec4 a = texture2D(grain, vAt.xz * spread + .5); float close = texture2D(grain, vAt.zx * .17 + .37).r;
          float vein = .72 * a.r + .28 * close, fleck = texture2D(grain, vAt.xz * .42).g, crack = a.b * (.35 + .65 * close);
          diffuseColor.rgb = vec3(.0195, .020, .0218) * (.62 + .85 * vein * vein) + vec3(.16, .165, .18) * fleck + vec3(.058, .060, .065) * crack;`)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= .25;')
        .replace('#include <emissivemap_fragment>', `
          // The far edge of each cut holds a hairline of light, whichever way it is seen; the frame a firmer one.
          float edge = 1. - smoothstep(.014, .014 + px, abs(beyond(vAt.xz)));
          float goal = step(size.y * .5 - 1., abs(vAt.z) / Q) * step(beyond(vAt.xz), 0.);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33, .34, .37), groove * .30) + .16 * edge + .006 * goal;
          totalEmissiveRadiance += vec3(.93, .96, 1.) * (groove * .012 + edge * .03);
          for (int i = 0; i < ${RINGS}; i++) {
            float life = 1.1 + .25 * hits[i].w, u = (time - hits[i].z) / life;
            if (u > 1.) continue;
            float half_ = hits[i].w * 1.1 + .9, R = mix(.08, .96, 1. - pow(1. - u, 3.)), r = length(vAt.xz - hits[i].xy) / half_, w = .035 + .05 * R;
            float ring = exp(-pow((r - R) / w, 2.)) + .25 * smoothstep(R, R * .4, r);
            totalEmissiveRadiance += ring * .16 * (1. - u) * min(1., 8. * u) * (1. + 2.5 * groove);
          }
          float since = time - pulse.z;
          if (since < ${PULSE.toFixed(1)}) {
            float r = length(vAt.xz - pulse.xy) / Q, front = 7.5 * since * (1. - .12 * since), lead = r - front, fade = 1. - smoothstep(${(PULSE * 0.45).toFixed(2)}, ${PULSE.toFixed(1)}, since);
            // Quick at its front, and slow to cool behind it.
            float lit = (lead > 0. ? exp(-lead * lead * 5.) : exp(lead * .55)) * fade * exp(-r * mix(.03, .10, pulse.w));
            vec3 hot = mix(vec3(1., .22, .03), vec3(1., .74, .42), exp(-abs(lead) * .9));
            totalEmissiveRadiance += mix(vec3(.80, .90, 1.), hot, pulse.w) * lit * (groove * mix(1.9, .85, pulse.w) + mix(.075, .012, pulse.w));
            // The flash itself, on the polish round about.
            totalEmissiveRadiance += mix(vec3(.70, .85, 1.) * .8, vec3(1., .50, .20) * .5, pulse.w) * exp(-r * r * .55) * exp(-since * 6.);
          }
          if (sweep.w > 0.) {
            float d = dot(vAt.xz / (size * Q * .5), sweep.xy) - sweep.z, band = .65 * exp(-d * d / .06) + .35 * exp(-d * d / .0036);
            totalEmissiveRadiance += vec3(1., .99, .97) * band * sweep.w * (.75 + .5 * vein + 3. * groove);
          }`);
    };

    this.#sides = this.#bin.add(new MeshStandardMaterial({ color: 0x3a3c42, metalness: 0.9, roughness: 0.2, transparent: true }));
    this.#sides.onBeforeCompile = (s) => {
      shared(s);
      s.uniforms['depth'] = this.#depth;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform sampler2D grain; uniform float depth;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness + .2 * (1. - texture2D(grain, vec2(vAt.x + vAt.z, vAt.y) * .083).r);')
        // It runs down out of sight: no foot, no floor, one piece.
        .replace('#include <opaque_fragment>', `float down = clamp(-vAt.y / depth, 0., 1.);
          outgoingLight *= 1. - .55 * down;
          outgoingLight += vec3(.021, .022, .0245) * (1. - .5 * down) + vec3(.10, .105, .115) * (1. - smoothstep(.0, .03, -vAt.y));
          diffuseColor.a = 1. - smoothstep(.62, 1., down);
          #include <opaque_fragment>`);
    };
  }

  setBoard(l: Layout): void {
    this.root.traverse((o) => (o as Mesh).geometry?.dispose());
    this.root.clear();
    this.uniforms.size.value.set(l.cols, l.rows);
    this.#spread.value = 0.96 / l.span;
    const depth = (this.#depth.value = l.span), top = () => new PlaneGeometry(l.slabX, l.slabZ).rotateX(-Math.PI / 2);
    const gloss = new Mesh(top(), this.#gloss), body = new Mesh(top(), this.#body);
    gloss.renderOrder = -20;
    body.renderOrder = -10;
    body.receiveShadow = true;
    // Only the four walls: the top is the two layers.
    const box = new BoxGeometry(l.slabX, depth, l.slabZ);
    box.groups = box.groups.filter((g) => g.materialIndex !== 2 && g.materialIndex !== 3);
    const sides = new Mesh(box, Array<MeshStandardMaterial>(6).fill(this.#sides));
    sides.position.y = -depth / 2;
    sides.renderOrder = -15;
    this.root.add(gloss, sides, body);
  }

  dispose(): void { this.root.traverse((o) => (o as Mesh).geometry?.dispose()); this.#bin.dispose(); }
}

/** Shungite: softly cloudy near-black, a scatter of silver, a few hairlines where it once cracked and healed. Red, green, blue. */
export async function shungite(): Promise<Texture> {
  const random = seeded(29), n = 1024, half = n / 2;
  const cloud = noiseField(half, 3, 5, random);
  await breathe();
  const bend = noiseField(half, 2, 6, random);
  await breathe();
  const t = painted(n, n, (g) => {
    const small = document.createElement('canvas'), at = (v: number) => Math.min(255, Math.max(0, v * 255));
    small.width = small.height = half;
    pixels(small.getContext('2d')!, half, half, (_x, _y, i) => [at((cloud[i]! - 0.5) * 1.7 + 0.5), 0, at((1 - Math.min(Math.abs(bend[i]! - 0.51), Math.abs(bend[i]! - 0.42)) * 170) * Math.max(0, cloud[i]! * 3 - 0.9))]);
    g.imageSmoothingQuality = 'high';
    g.drawImage(small, 0, 0, n, n);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 620; i++) {
      g.fillStyle = `rgb(0,${Math.round(40 + 215 * random() ** 3)},0)`;
      g.fillRect(Math.floor(random() * n), Math.floor(random() * n), random() < 0.2 ? 2 : 1, random() < 0.2 ? 2 : 1);
    }
  }, { data: true, repeat: true });
  await breathe();
  return t;
}
