/** What stone throws up when it lands or breaks: one draw of tumbling chips and one low cloud, moved by the graphics chip. */
import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, TetrahedronGeometry, Vector2, Color, type Object3D } from 'three';
import type { Player } from '../../core/types';

const CHIPS = 40, CLOUD_S = 0.95;

/** What the chips of each side's stone are made of, and the colour of the cloud (linear). */
export interface Tones { dark: number; light: number; ground: number; cloud: Color }

export class Dust {
  readonly #chips: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  readonly #cloud: Mesh<PlaneGeometry, ShaderMaterial>;
  #age = 99;

  constructor(root: Object3D, readonly tones: Tones = { dark: 0x3c4250, light: 0xd9b27e, ground: 0x8f7d70, cloud: new Color(0.62, 0.5, 0.42) }) {
    const g = new InstancedBufferGeometry(), t = new TetrahedronGeometry(1), seeds = new Float32Array(CHIPS * 4).map(() => Math.random());
    g.index = t.index; g.setAttribute('position', t.getAttribute('position')); g.setAttribute('normal', t.getAttribute('normal'));
    g.setAttribute('seed', new InstancedBufferAttribute(seeds, 4));
    g.instanceCount = 0;
    this.#chips = new Mesh(g, new ShaderMaterial({
      uniforms: { age: { value: 99 }, reach: { value: new Vector2() }, force: { value: 1 }, tint: { value: new Color() } },
      vertexShader: `attribute vec4 seed; uniform float age, force; uniform vec2 reach; varying vec3 vN; varying float vS;
        void main() {
          float a = seed.x * 6.2832, up = (1.1 + 2.1 * seed.y) * sqrt(force), out1 = (.7 + 1.5 * seed.z) * force, s = (.018 + .05 * seed.w * seed.w) * sqrt(force);
          vec2 d = vec2(cos(a), sin(a)); vec2 e = d / max(abs(d.x) / reach.x, abs(d.y) / reach.y);
          float land = 2. * up / 9.8, t = min(age, land * 1.25);
          float y = max(s * .4, t < land ? up * t - 4.9 * t * t : .3 * up * (t - land) * (1. - (t - land) / (land * .25)));
          float c = cos(t * 14. * (seed.y - .5) + a), n = sin(t * 14. * (seed.y - .5) + a); mat3 r = mat3(c, n, 0., -n, c, 0., 0., 0., 1.);
          vN = r * normal; vS = seed.z;
          vec3 p = r * position * s * (1. - smoothstep(.7, 1.05, age / (.5 + seed.w * .5 + force * .15))) + vec3(e.x + d.x * out1 * t, y, e.y + d.y * out1 * t);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: `uniform vec3 tint; varying vec3 vN; varying float vS;
        void main() { gl_FragColor = vec4(tint * (.35 + .65 * vS) * (.35 + .75 * max(0., dot(normalize(vN), normalize(vec3(.5, .7, -.6))))), 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.#cloud = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { age: { value: 99 }, reach: { value: new Vector2() }, force: { value: 1 }, hot: { value: 0 }, cloud: { value: tones.cloud } },
      vertexShader: 'uniform vec2 reach; varying vec2 vP; void main() { vP = position.xz * 2. * (reach + 1.1); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP.x, 0., vP.y, 1.); }',
      fragmentShader: `uniform float age, force, hot; uniform vec2 reach; uniform vec3 cloud; varying vec2 vP;
        float h(vec2 p) { return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
        void main() {
          float t = clamp(age / ${CLOUD_S}, 0., 1.), go = 1. - pow(1. - t, 3.); vec2 q = abs(vP) - reach + .08; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .08;
          float front = go * (.42 + .3 * force), smoke = n(vP * 4. - normalize(vP + 1e-4) * go * 2.) * .6 + n(vP * 9.) * .4;
          float a = smoothstep(-.12, .03, d) * (1. - smoothstep(front * .3, front + .02, d)) * smoothstep(.25, .75, smoke) * pow(1. - t, 1.6) * min(.62, .4 * force);
          float ring = exp(-abs(d - go * .55) * 16.) * pow(1. - t, 2.) * hot;
          gl_FragColor = vec4(mix(cloud, vec3(1., .45, .16), min(1., ring * 2.)), max(a, ring * .85));
          #include <colorspace_fragment>
        }`,
    }));
    this.#chips.frustumCulled = false;
    this.#cloud.renderOrder = 6;
    this.#chips.visible = this.#cloud.visible = false;
    root.add(this.#chips, this.#cloud);
  }

  puff(x: number, z: number, halfX: number, halfZ: number, force: number, kind: 'dust' | 'crush', stone: Player | null = null): void {
    const c = this.#chips.material.uniforms, d = this.#cloud.material.uniforms, crush = kind === 'crush';
    // A crush is not cut short by the landing that caused it.
    if (!crush && this.#age < 0.1 && this.#chips.geometry.instanceCount === CHIPS) return;
    this.#age = 0;
    this.#chips.geometry.instanceCount = crush ? CHIPS : 14;
    c['reach']!.value.set(halfX, halfZ); d['reach']!.value.set(halfX, halfZ);
    c['force']!.value = crush ? 1.5 : Math.min(1.1, force); d['force']!.value = Math.min(1.5, force);
    d['hot']!.value = crush ? 1 : 0;
    (c['tint']!.value as Color).set(this.tones[stone ?? 'ground']);
    this.#chips.position.set(x, 0, z);
    this.#cloud.position.set(x, 0.02, z);
    this.#chips.visible = this.#cloud.visible = true;
    this.update(0);
  }

  update(dt: number): boolean {
    if (!this.#chips.visible) return false;
    this.#age += dt;
    this.#chips.material.uniforms['age']!.value = this.#cloud.material.uniforms['age']!.value = this.#age;
    if (this.#age > 1.5) this.#chips.visible = this.#cloud.visible = false;
    return this.#chips.visible;
  }

  dispose(): void { for (const m of [this.#chips, this.#cloud]) { m.geometry.dispose(); m.material.dispose(); } }
}
