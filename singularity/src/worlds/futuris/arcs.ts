/** Discharges: a few ribbons of light that jump between pieces. One draw, and only while one of them burns. */
import { AdditiveBlending, BufferAttribute, BufferGeometry, Mesh, ShaderMaterial, Vector3, Vector4 } from 'three';
import type { Piece } from '../../core/types';
import { CUBE, DISC, type Layout } from '../../scene/layout';

const MOST = 5, PARTS = 44;
const many = <T>(make: () => T): T[] => Array.from({ length: MOST }, make);
/** How each kind of arc moves: broken, bowed, wound. */
export type Style = 0 | 1 | 2;

export class Arcs {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  readonly #a = many(() => new Vector3());
  readonly #b = many(() => new Vector3());
  /** Start, length in seconds, style, seed. */
  readonly #life = many(() => new Vector4(-99, 1, 0, 0));
  readonly #time: { value: number };
  #next = 0;
  #until = -1;

  constructor(time: { value: number }) {
    this.#time = time;
    const v: number[] = [], index: number[] = [], n = PARTS + 1;
    for (let k = 0; k < MOST; k++) for (let i = 0; i < n; i++) {
      v.push(i / PARTS, -1, k, i / PARTS, 1, k);
      if (i) { const o = (k * n + i) * 2; index.push(o - 2, o - 1, o, o, o - 1, o + 1); }
    }
    const g = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(v), 3));
    g.setIndex(index);
    this.mesh = new Mesh(g, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, side: 2,
      uniforms: { time, a: { value: this.#a }, b: { value: this.#b }, life: { value: this.#life } },
      vertexShader: `
        uniform float time; uniform vec3 a[${MOST}]; uniform vec3 b[${MOST}]; uniform vec4 life[${MOST}]; varying float vSide; varying float vLit; varying float vT;
        float die(float n) { return fract(sin(n * 91.7) * 43758.5453) - .5; }
        vec3 way(float t, vec3 from, vec3 to, vec4 l) {
          vec3 d = to - from; float span = length(d), hold = sin(3.1416 * clamp(t, 0., 1.)); vec3 side = normalize(vec3(-d.z, 0., d.x) + 1e-5), p = from + d * t;
          if (l.z < .5) {
            // Broken: a new shape several times a second.
            float n = t * 9., i = floor(n), s = l.w * 17. + floor((time - l.x) * 18.) * 31., f = fract(n);
            p += (side * mix(die(i + s), die(i + 1. + s), f) * .5 + vec3(0., 1., 0.) * (mix(die(i + s + 50.), die(i + 51. + s), f) * .34 + .1)) * min(1., hold * 2.);
          } else if (l.z < 1.5) p += (side * l.w * .4 + vec3(0., .34, 0.)) * span * hold * (.8 + .5 * (time - l.x) / l.y);
          else { float w = t * 15.7 + (time - l.x) * 14.; p += (side * cos(w) + vec3(0., 1., 0.) * sin(w)) * .14 * hold + vec3(0., .1, 0.) * hold; }
          return p;
        }
        void main() {
          int k = int(position.z + .5); vec4 l = life[k]; float u = (time - l.x) / l.y;
          vSide = position.y; vT = position.x; vLit = u < 0. || u > 1. ? 0. : sin(3.1416 * u) * (l.z < .5 ? .7 + .6 * fract(floor((time - l.x) * 18.) * .618) : 1.);
          vec4 p = modelViewMatrix * vec4(way(position.x, a[k], b[k], l), 1.), q = modelViewMatrix * vec4(way(position.x + .012, a[k], b[k], l), 1.);
          vec2 d = normalize(q.xy - p.xy + 1e-6); p.xy += vec2(-d.y, d.x) * position.y * .05;
          gl_Position = vLit > 0. ? projectionMatrix * p : vec4(2., 2., 2., 1.);
        }`,
      fragmentShader: `
        varying float vSide; varying float vLit; varying float vT;
        void main() {
          float d = abs(vSide), core = 1. - smoothstep(.07, .07 + fwidth(vSide) * 1.2, d), halo = pow(1. - d, 3.) * .28, ends = smoothstep(0., .05, vT) * smoothstep(1., .95, vT) * .4 + .6;
          gl_FragColor = vec4((vec3(.74, .92, 1.) * core + vec3(.25, .75, 1.) * halo) * vLit * ends * .7, 1.);
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 6;
  }

  /** Burns from one point to another; returns how long until it is out. */
  strike(a: Vector3, b: Vector3, style: Style, wait = 0): number {
    const i = this.#next, long = style ? 0.42 : 0.34, start = this.#time.value + wait;
    this.#next = (i + 1) % MOST;
    this.#a[i]!.copy(a); this.#b[i]!.copy(b);
    this.#life[i]!.set(start, long, style, Math.random() - 0.5);
    this.#until = Math.max(this.#until, start + long);
    this.mesh.visible = true;
    return wait + long;
  }

  tick(): void { if (this.mesh.visible && this.#time.value > this.#until) this.mesh.visible = false; }
  quench(): void { for (const l of this.#life) l.x = -99; this.mesh.visible = false; }
  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** The places on two pieces where a spark would jump, and how far that is. */
export function gapBetween(p: Piece, q: Piece, layout: Layout, a: Vector3, b: Vector3): number {
  const [px, , pz] = layout.rest(p), [qx, , qz] = layout.rest(q), tall = (r: Piece) => (r.type === 'cabeza' ? DISC.height : r.z * CUBE);
  const half = (n: number, r: Piece) => (r.type === 'cabeza' ? DISC.radius * 0.7 : (n * CUBE) / 2), near = (from: number, to: number, reach: number) => from + Math.max(-reach, Math.min(reach, to - from));
  const y = 0.12 + Math.random() * 0.8 * (Math.min(tall(p), tall(q)) - 0.12);
  a.set(near(px, qx, half(p.w, p)), y, near(pz, qz, half(p.h, p)));
  b.set(near(qx, a.x, half(q.w, q)), y, near(qz, a.z, half(q.h, q)));
  return a.distanceTo(b);
}
