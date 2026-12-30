/** Steel brought down on steel: sparks from under the block, that fly, bounce on the stone and cool, and show in its polish. Where each is at any moment is worked out on the card. */
import { AdditiveBlending, BufferAttribute, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector2, Vector3 } from 'three';
import { Q, type Layout } from '../../scene/layout';

const LASTS = 1.9;
const VERTEX = `
  attribute vec4 way; /* direction x, z; where it starts, from the middle; when */
  attribute vec4 how; /* out, up, for how long, how thick */
  uniform vec3 from; uniform float age, flip; uniform vec2 slab, view;
  varying float vHeat; varying vec2 vUv;
  const float G = ${(15 * Q).toFixed(3)};
  float off(vec2 p) { vec2 o = abs(p) - slab; return max(o.x, o.y); }
  /* The air slows it. */
  vec2 over(float t) { return from.xz + way.xy * (way.z + how.x * (1. - exp(-1.5 * t)) / 1.5); }
  vec3 at(float t) {
    vec2 p = over(t);
    float up = how.y, first = 2. * up / G;
    float y = up * t - .5 * G * t * t;
    if (t > first && off(over(first)) < 0.) {
      float u = t - first, v = up * .42, second = 2. * v / G;
      if (u > second && off(over(first + second)) < 0.) { u -= second; v *= .4; if (u > 2. * v / G && off(p) < 0.) u = 0.; }
      y = v * u - .5 * G * u * u;
    }
    return vec3(p.x, from.y + y, p.y);
  }
  void main() {
    float t = age - way.w, k = t / how.z; vUv = uv;
    if (t <= 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
    vec3 a = at(max(0., t - .045)), b = at(t);
    if (flip < 0. && (off(b.xz) > 0. || off(a.xz) > 0.)) { gl_Position = vec4(2., 2., 2., 1.); return; }
    a.y *= flip; b.y *= flip;
    vec4 A = projectionMatrix * viewMatrix * vec4(a, 1.), B = projectionMatrix * viewMatrix * vec4(b, 1.);
    vec2 d = (B.xy / B.w - A.xy / A.w) * view, n = length(d) > .01 ? normalize(d) : vec2(1., 0.);
    vec4 c = mix(A, B, uv.x);
    float wide = max(1.1, how.w * projectionMatrix[1][1] * view.y / c.w) * (1. - .5 * k);
    c.xy += (vec2(-n.y, n.x) * (uv.y - .5) * 2. + n * (uv.x - .5) * 2.) * wide / view * c.w;
    gl_Position = c; vHeat = 1. - k;
  }`;
const FRAGMENT = `
  uniform float level; varying float vHeat; varying vec2 vUv;
  void main() {
    float across = 1. - abs(vUv.y - .5) * 2., along = vUv.x * vUv.x;
    vec3 c = mix(vec3(.55, .05, .01), vec3(1., .36, .07), smoothstep(0., .45, vHeat)); c = mix(c, vec3(1., .86, .62), smoothstep(.45, .95, vHeat));
    gl_FragColor = vec4(c * across * along * smoothstep(0., .25, vHeat) * level, 1.);
    #include <colorspace_fragment>
  }`;

export class Sparks {
  readonly root = Object.assign(new Group(), { name: 'sparks' });
  readonly #way: InstancedBufferAttribute;
  readonly #how: InstancedBufferAttribute;
  readonly #geometry = new InstancedBufferGeometry();
  readonly #shared = { from: { value: new Vector3() }, age: { value: LASTS }, slab: { value: new Vector2() }, view: { value: new Vector2(1, 1) } };
  readonly #materials: ShaderMaterial[];

  constructor(readonly most: number, readonly random: () => number) {
    const g = this.#geometry;
    g.setIndex([0, 1, 2, 2, 1, 3]);
    g.setAttribute('position', new BufferAttribute(new Float32Array(12), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2));
    g.instanceCount = most;
    g.setAttribute('way', (this.#way = new InstancedBufferAttribute(new Float32Array(most * 4), 4)));
    g.setAttribute('how', (this.#how = new InstancedBufferAttribute(new Float32Array(most * 4), 4)));
    this.#materials = [[1, 1, 5], [-1, 0.3, -17]].map(([flip, level, order]) => {
      const m = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { ...this.#shared, flip: { value: flip }, level: { value: level } } });
      const mesh = new Mesh(g, m);
      mesh.frustumCulled = false; mesh.renderOrder = order!;
      mesh.onBeforeRender = (r) => { r.getDrawingBufferSize(this.#shared.view.value).multiplyScalar(0.5); };
      this.root.add(mesh);
      return m;
    });
    this.root.visible = false;
  }

  get alive(): boolean { return this.root.visible; }

  /** From `x`, `z`, out from under a block that covers `box` round it: as far to the left, right, back and front. */
  fly(x: number, z: number, box: readonly [number, number, number, number], l: Layout): void {
    const { random } = this;
    for (let i = 0; i < this.most; i++) {
      const a = random() * 2 * Math.PI, dx = Math.cos(a), dz = Math.sin(a), late = i % 4 === 0;
      const out = Math.min((dx < 0 ? box[0] : box[1]) / Math.max(1e-3, Math.abs(dx)), (dz < 0 ? box[2] : box[3]) / Math.max(1e-3, Math.abs(dz)));
      const force = 0.35 + 0.65 * random() ** 1.6;
      this.#way.setXYZW(i, dx, dz, out, late ? 0.05 + 0.22 * random() : 0.02 * random());
      this.#how.setXYZW(i, Q * (2 + 8 * force * (late ? 0.6 : 1)), Q * (1.2 + 5.6 * random() * force), (late ? 0.35 : 0.5) + 1.05 * random() * force, Q * (0.012 + 0.016 * random()));
    }
    this.#way.needsUpdate = this.#how.needsUpdate = true;
    this.#shared.from.value.set(x, 0.02, z); this.#shared.slab.value.set(l.slabX / 2, l.slabZ / 2); this.#shared.age.value = 0;
    this.root.visible = true;
  }
  update(dt: number): void { if (this.alive && (this.#shared.age.value += dt) > LASTS) this.root.visible = false; }
  dispose(): void { this.#geometry.dispose(); for (const m of this.#materials) m.dispose(); }
}
