/**
 * What a crushed Cabeza sets off: bits thrown out from under the block that came down on it, and a mark on the board.
 * Each world says what the bits are and how they fly. Where every one of them is at any moment is worked out on the
 * graphics chip, so a hundred cost one draw, and nothing at all in between. The table starts it, runs it, and ends it
 * at once when the crush is taken back.
 */
import {
  Color, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NormalBlending, PlaneGeometry, ShaderMaterial, Vector2, Vector3,
  type Blending, type BufferGeometry, type IUniform, type Material, type Object3D,
} from 'three';
import type { Player } from '../core/types';
import type { Step } from '../game/match';
import { Q, type Layout } from './layout';

/** Where it happened, in the scene. */
export interface Blow {
  /** The middle of the crushed Cabeza, and the ground there. */
  x: number; y: number; z: number;
  /** How far the block over it reaches from there: to the left, right, back and front. */
  box: readonly [number, number, number, number];
  /** Whose Cabeza it was. */
  lost: Player;
  layout: Layout;
}
export function blowOf(step: Step, layout: Layout, ground?: (x: number, z: number) => number): Blow | null {
  const v = step.before.find((p) => p.id === step.crushes), p = step.to;
  if (!v) return null;
  const x = layout.x(v.col + v.w / 2), z = layout.z(v.row + v.h / 2);
  // Through a black hole the block stands somewhere else; then it is as if it covered the Cabeza's own square.
  const over = p.row <= v.row && p.col <= v.col && p.row + p.h > v.row && p.col + p.w > v.col ? p : v;
  return { x, y: ground?.(x, z) ?? 0, z, box: [x - layout.x(over.col), layout.x(over.col + over.w) - x, z - layout.z(over.row), layout.z(over.row + over.h) - z], lost: v.owner, layout };
}
/** From the middle of it to the edge of the block, in this direction. */
export const edgeOf = ({ box }: Blow, dx: number, dz: number): number =>
  Math.min((dx < 0 ? box[0] : box[1]) / Math.max(1e-3, Math.abs(dx)), (dz < 0 ? box[2] : box[3]) / Math.max(1e-3, Math.abs(dz)));

export interface Part { readonly root: Object3D; start(b: Blow): void; update(dt: number): boolean; clear(): void; dispose(): void }

/** All of it as one. With reduced motion nothing flies. */
export class Crush {
  readonly root = Object.assign(new Group(), { name: 'crush' });
  constructor(readonly still: boolean, readonly parts: readonly Part[]) { for (const p of parts) this.root.add(p.root); }
  start(step: Step, layout: Layout, ground?: (x: number, z: number) => number): void {
    const b = this.still ? null : blowOf(step, layout, ground);
    if (b) for (const p of this.parts) p.start(b);
  }
  update(dt: number): boolean { let on = false; for (const p of this.parts) if (p.update(dt)) on = true; return on; }
  clear(): void { for (const p of this.parts) p.clear(); }
  dispose(): void { this.root.removeFromParent(); for (const p of this.parts) p.dispose(); }
}

// ------------------------------------------------------------------ the bits

/** How they fly. Lengths in scene units, times in seconds. */
export interface Flight {
  fall: number;
  /** What the air takes of the way over the board. */
  drag: number;
  /** What a bounce leaves of the way up. */
  bounce?: number;
  /** Light as paper: it rises, then sinks no faster than this, rocking to and fro. */
  sinks?: number;
  /** How far the middle of a bit is off the ground, for its size, when it lies flat, and when it stands on its edge. */
  lies?: number;
  stands?: number;
}
/** One bit as it is thrown. */
export interface Throw {
  /** Speeds over the board and up. */
  out: number; up: number;
  lasts: number; size: number;
  after?: number;
  /** Radians it turns before it lies still. */
  spin?: number;
  /** Which way; otherwise all round, evenly. */
  bearing?: number;
  /** Where it starts: 0 the middle, 1 the edge of the block. */
  from?: number;
  /** A number from 0 to 1 that the shaders get, for its shape and its colour. */
  pick?: number;
}

/** `thrown()` works out `put`, `tumble` and `big`: a vertex then belongs at tumble * (q * big) + put. */
const flight = (f: Flight): string => `
  attribute vec4 way; attribute vec4 how; attribute vec4 turn;
  uniform vec3 from; uniform float age; uniform vec2 slab;
  varying float vLeft; varying float vPick;
  mat3 tumble; vec3 put; float big;
  const float FALL = ${f.fall.toFixed(4)}, DRAG = ${f.drag.toFixed(4)}, BOUNCE = ${(f.bounce ?? 0).toFixed(4)}, LIES = ${(f.lies ?? 0).toFixed(4)}, STANDS = ${(f.stands ?? 0.5).toFixed(4)};
  float past(vec2 p) { vec2 o = abs(p) - slab; return max(o.x, o.y); }
  vec2 over(float t) { return from.xz + way.xy * (way.z + how.x * (1. - exp(-DRAG * t)) / DRAG); }
  void thrown() {
    float t = age - way.w; vLeft = 1. - t / how.z; vPick = turn.w; tumble = mat3(1.); put = from; big = 0.;
    if (t <= 0. || vLeft <= 0.) return;
    vec2 p = over(t); float up = how.y, y, by;
    ${f.sinks === undefined ? `
    float first = 2. * up / FALL, all_ = first * (1. + BOUNCE + BOUNCE * BOUNCE), rest = 1. - t / all_;
    y = up * t - .5 * FALL * t * t;
    if (t > first && past(over(first)) < 0.) {
      float u = t - first, v = up * BOUNCE, second = 2. * v / FALL;
      if (u > second && past(over(first + second)) < 0.) { u -= second; v *= BOUNCE; if (u > 2. * v / FALL && past(p) < 0.) u = 0.; }
      y = v * u - .5 * FALL * u * u; rest = max(rest, 0.);
    }
    by = turn.y * rest;` : `
    const float SINKS = ${f.sinks.toFixed(4)}, HOLD = ${(f.fall / f.sinks).toFixed(4)};
    float high = (up + SINKS) / HOLD, down = high / SINKS, sway = turn.w * 40. + t * (3.2 + 2.2 * fract(turn.w * 7.3)), air = smoothstep(down, down - .3, t);
    y = high * (1. - exp(-HOLD * t)) - SINKS * t; if (past(p) < 0.) y = max(y, 0.); else air = 1.;
    p += vec2(-way.y, way.x) * sin(sway) * .22 * air * (1. - exp(-2. * t));
    by = (turn.y * exp(-2.6 * t) + .85 * sin(sway * 1.35 + 1.)) * air;`}
    float c = cos(by), s = sin(by), k = 1. - c, x = cos(turn.x), z = sin(turn.x), cy = cos(turn.z), sy = sin(turn.z);
    tumble = mat3(c + x * x * k, z * s, x * z * k, -z * s, c, x * s, x * z * k, -x * s, c + z * z * k) * mat3(cy, 0., -sy, 0., 1., 0., sy, 0., cy);
    big = how.w; put = vec3(p.x, from.y + y + mix(LIES, STANDS, abs(s)) * big, p.y);
  }`;

export interface BitsOptions {
  most: number;
  /** One bit, about 1 across, lying flat. It becomes the bits' own. */
  shape: BufferGeometry;
  flight: Flight;
  /** How the bit with this number is thrown. */
  each(i: number, random: () => number, b: Blow): Throw;
  /**
   * What it is made of. A material of three's is lit by the world's own lamps, as everything else in it; or the fragment
   * shader of a light, with `vLeft` running from 1 to 0, `vPick`, `vQ` (where on the shape), `vN`, `tint` and `eye`, the way
   * it is seen.
   */
  look: Material | string;
  /** Vertex GLSL that may reshape `q`, before it is turned and put in its place. */
  bend?: string;
  /** With a material of three's: fragment GLSL that may change `diffuseColor`. */
  dye?: string;
  /** Colours of a bit, by whose Cabeza it was: `tint` in the shaders. */
  tint?: Record<Player, number>;
  blending?: Blending;
  order?: number;
  /** It grows smaller at the end of its life; false: it only goes. */
  shrink?: boolean;
  uniforms?: Record<string, IUniform>;
  random?: () => number;
}

export class Bits implements Part {
  readonly root: Mesh<InstancedBufferGeometry, Material>;
  readonly #o: BitsOptions;
  readonly #u: Record<string, IUniform> & { from: IUniform<Vector3>; age: IUniform<number>; slab: IUniform<Vector2>; tint: IUniform<Color> };
  readonly #at: Record<'way' | 'how' | 'turn', InstancedBufferAttribute>;
  #long = 0;

  constructor(o: BitsOptions) {
    this.#o = o;
    this.#u = { from: { value: new Vector3() }, age: { value: 0 }, slab: { value: new Vector2() }, tint: { value: new Color(1, 1, 1) }, ...o.uniforms };
    const g = new InstancedBufferGeometry(), at = () => new InstancedBufferAttribute(new Float32Array(o.most * 4), 4);
    g.index = o.shape.index;
    for (const [name, a] of Object.entries(o.shape.attributes)) g.setAttribute(name, a);
    this.#at = { way: at(), how: at(), turn: at() };
    for (const [name, a] of Object.entries(this.#at)) g.setAttribute(name, a);
    g.instanceCount = o.most;
    const place = `thrown(); vec3 q = position; ${o.bend ?? ''} ${o.shrink === false ? '' : 'big *= smoothstep(0., .22, vLeft);'}`;
    const m = typeof o.look === 'string' ? new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, blending: o.blending ?? NormalBlending, uniforms: this.#u,
      vertexShader: `${flight(o.flight)}
        varying vec3 vQ; varying vec3 vN; varying vec3 eye;
        void main() { ${place} vQ = position; vN = tumble * normal; vec4 w = modelMatrix * vec4(tumble * (q * big) + put, 1.); eye = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying float vLeft; varying float vPick; varying vec3 vQ; varying vec3 vN; varying vec3 eye; uniform vec3 tint; uniform float age;
        void main() { ${o.look}
          #include <colorspace_fragment>
        }`,
    }) : o.look;
    if (typeof o.look !== 'string') {
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, this.#u);
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${flight(o.flight)}\nvarying vec3 vQ; vec3 q;`)
          .replace('void main() {', `void main() { ${place.replace('vec3 q = position', 'q = position')} vQ = position;`)
          .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = tumble * objectNormal;')
          .replace('#include <begin_vertex>', 'vec3 transformed = tumble * (q * big) + put;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLeft; varying float vPick; varying vec3 vQ; uniform vec3 tint; uniform float age;')
          .replace('#include <color_fragment>', `#include <color_fragment>\n${o.dye ?? 'diffuseColor.rgb *= tint;'}`);
      };
      m.customProgramCacheKey = () => `bits|${JSON.stringify(o.flight)}|${o.bend ?? ''}|${o.dye ?? ''}|${o.shrink ?? true}`;
    }
    this.root = new Mesh(g, m);
    this.root.frustumCulled = this.root.visible = false;
    this.root.receiveShadow = typeof o.look !== 'string';
    if (o.order !== undefined) this.root.renderOrder = o.order;
  }

  start(b: Blow): void {
    const { most, each, random = Math.random, tint } = this.#o, { way, how, turn } = this.#at;
    this.#long = 0;
    for (let i = 0; i < most; i++) {
      const t = each(i, random, b), a = t.bearing ?? ((i + random()) / most) * 2 * Math.PI, dx = Math.cos(a), dz = Math.sin(a), after = t.after ?? 0;
      way.setXYZW(i, dx, dz, edgeOf(b, dx, dz) * (t.from ?? 1), after);
      how.setXYZW(i, t.out, t.up, t.lasts, t.size);
      turn.setXYZW(i, random() * 2 * Math.PI, (random() < 0.5 ? -1 : 1) * (t.spin ?? 0), random() * 2 * Math.PI, t.pick ?? random());
      this.#long = Math.max(this.#long, after + t.lasts);
    }
    for (const a of [way, how, turn]) a.needsUpdate = true;
    this.#u.from.value.set(b.x, b.y, b.z);
    this.#u.slab.value.set(b.layout.slabX / 2, b.layout.slabZ / 2);
    if (tint) this.#u.tint.value.set(tint[b.lost]);
    this.#u.age.value = 0;
    this.root.visible = true;
  }
  update(dt: number): boolean {
    if (!this.root.visible) return false;
    return (this.root.visible = (this.#u.age.value += dt) < this.#long);
  }
  clear(): void { this.root.visible = false; }
  dispose(): void { this.root.geometry.dispose(); this.root.material.dispose(); }
}

// ------------------------------------------------------------------ the mark

/**
 * Something flat on the board where it happened. The look gives the body of `vec4 stain(vec2 p, float t)`: `p` in scene
 * units from the middle of the crushed Cabeza, `t` in seconds. It has `sdBox`, `line`, `fill`, `h1`, `h2`, `n1`, and
 * `tint`, `seed` (0 to 1), `box` (the block round it: half its size and its middle), `mid` (where it is on the board),
 * `slab` (half the board) and `cells` (columns and rows).
 */
export interface StainOptions {
  glsl: string;
  /** How far it reaches from the middle; everything past the slab is left out. */
  reach: number;
  seconds: number;
  tint?: Record<Player, number>;
  blending?: Blending;
  high?: number;
  order?: number;
  /** GLSL before the look: functions of its own. */
  head?: string;
  uniforms?: Record<string, IUniform>;
  random?: () => number;
}

export class Stain implements Part {
  readonly root: Mesh<PlaneGeometry, ShaderMaterial>;
  readonly #o: StainOptions;
  constructor(o: StainOptions) {
    this.#o = o;
    this.root = new Mesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -5, blending: o.blending ?? NormalBlending,
      uniforms: {
        t: { value: 0 }, seed: { value: 0 }, reach: { value: o.reach }, tint: { value: new Color(1, 1, 1) }, box: { value: [0, 0, 0, 0] }, mid: { value: new Vector2() }, slab: { value: new Vector2() }, cells: { value: new Vector2() }, ...o.uniforms,
      },
      vertexShader: 'uniform float reach; varying vec2 vP; void main() { vP = position.xz * reach; gl_Position = projectionMatrix * modelViewMatrix * vec4(vP.x, 0., vP.y, 1.); }',
      fragmentShader: `uniform float t, seed; uniform vec3 tint; uniform vec4 box; uniform vec2 mid, slab, cells; varying vec2 vP;
        const float Q = ${Q.toFixed(4)};
        float sdBox(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }
        float line(float d, float w) { float a = fwidth(d) + 1e-5; return 1. - smoothstep(w * .5 - a * .5, w * .5 + a, abs(d)); }
        float fill(float d) { float a = fwidth(d) + 1e-5; return smoothstep(a, -a, d); }
        float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        vec2 h2(vec2 p) { return vec2(h1(p), h1(p + 37.7)); }
        float n1(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.), f.x), f.y); }
        ${o.head ?? ''}
        vec4 stain(vec2 p, float t) { ${o.glsl} }
        void main() {
          vec2 past = abs(vP + mid) - slab; if (max(past.x, past.y) > 0.) discard;
          gl_FragColor = stain(vP, t); if (gl_FragColor.a <= 0.) discard;
          #include <colorspace_fragment>
        }`,
    }));
    this.root.frustumCulled = this.root.visible = false;
    this.root.renderOrder = o.order ?? 4;
  }
  start(b: Blow): void {
    const u = this.root.material.uniforms, [l, r, back, front] = b.box, { layout } = b;
    u['t']!.value = 0; u['seed']!.value = (this.#o.random ?? Math.random)();
    if (this.#o.tint) (u['tint']!.value as Color).set(this.#o.tint[b.lost]);
    u['box']!.value = [(l + r) / 2, (back + front) / 2, (r - l) / 2, (front - back) / 2];
    (u['mid']!.value as Vector2).set(b.x, b.z); (u['slab']!.value as Vector2).set(layout.slabX / 2, layout.slabZ / 2); (u['cells']!.value as Vector2).set(layout.cols, layout.rows);
    this.root.position.set(b.x, b.y + (this.#o.high ?? 0.012), b.z);
    this.root.visible = true;
  }
  update(dt: number): boolean {
    if (!this.root.visible) return false;
    return (this.root.visible = (this.root.material.uniforms['t']!.value += dt) < this.#o.seconds);
  }
  clear(): void { this.root.visible = false; }
  dispose(): void { this.root.geometry.dispose(); this.root.material.dispose(); }
}
