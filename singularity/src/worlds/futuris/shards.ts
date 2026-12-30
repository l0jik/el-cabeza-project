/** What flies off when a piece lets go of the board or comes down on it: slivers of light, and a few bits that fall. One draw. */
import { AdditiveBlending, BoxGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, type Color } from 'three';

const MOST = 56;

export class Shards {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  readonly #time: { value: number };
  readonly #at = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  readonly #go = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  readonly #size = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  readonly #tint = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  #next = 0;
  #until = -1;

  constructor(time: { value: number }) {
    this.#time = time;
    const box = new BoxGeometry(1, 1, 1), g = new InstancedBufferGeometry();
    g.setIndex(box.index); g.setAttribute('position', box.getAttribute('position'));
    for (let i = 0; i < MOST; i++) this.#at.setW(i, -99);
    g.setAttribute('at', this.#at); g.setAttribute('go', this.#go); g.setAttribute('size', this.#size); g.setAttribute('tint', this.#tint);
    g.instanceCount = MOST;
    this.mesh = new Mesh(g, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { time },
      // at: where, and when; go: speed, and seconds it lasts; size: and how it is turned; tint: and how hard it falls.
      vertexShader: `
        uniform float time; attribute vec4 at; attribute vec4 go; attribute vec4 size; attribute vec4 tint; varying vec3 vTint;
        void main() {
          float t = time - at.w, u = t / max(go.w, .001); vec3 p = position * size.xyz; float a = size.w + t * tint.w * 1.5, c = cos(a), s = sin(a);
          p.xz = mat2(c, s, -s, c) * p.xz; p.xy = mat2(c, -s, s, c) * p.xy;
          vec3 q = at.xyz + go.xyz * t - vec3(0., .5 * tint.w * t * t, 0.); q.y = max(q.y, .015);
          vTint = tint.rgb * (1. - u);
          gl_Position = u < 0. || u > 1. ? vec4(2., 2., 2., 1.) : projectionMatrix * modelViewMatrix * vec4(q + p, 1.);
        }`,
      fragmentShader: `varying vec3 vTint; void main() { gl_FragColor = vec4(vTint, 1.);\n#include <colorspace_fragment>\n}`,
    }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 6;
  }

  #put(x: number, y: number, z: number, go: readonly [number, number, number, number], size: readonly [number, number, number], tint: Color, bright: number, fall: number): void {
    const i = this.#next;
    this.#next = (i + 1) % MOST;
    this.#at.setXYZW(i, x, y, z, this.#time.value); this.#go.setXYZW(i, ...go); this.#size.setXYZW(i, ...size, 6.3 * Math.random());
    this.#tint.setXYZW(i, tint.r * bright, tint.g * bright, tint.b * bright, fall);
    this.#until = Math.max(this.#until, this.#time.value + go[3]);
    this.mesh.visible = true;
    for (const a of [this.#at, this.#go, this.#size, this.#tint]) a.needsUpdate = true;
  }

  /** Slivers that flash where they are, over a footprint of half sizes `hx`, `hz`; returns how long they show. */
  burst(x: number, z: number, hx: number, hz: number, tint: Color): number {
    for (let n = 4 + Math.floor(3 * Math.random()); n > 0; n--) {
      const w = 0.03 + 0.05 * Math.random();
      this.#put(x + (2 * Math.random() - 1) * (hx + 0.1), 0.02 + 0.3 * Math.random(), z + (2 * Math.random() - 1) * (hz + 0.1), [0, 0, 0, 0.2 + 0.24 * Math.random()], [w * 2.6, w * (0.3 + 0.5 * Math.random()), 0.012], tint, 0.6 + 0.35 * Math.random(), 0);
    }
    return 0.45;
  }

  /** Bits struck off the edge of the footprint, more and farther for more weight (0..3). */
  debris(x: number, z: number, hx: number, hz: number, weight: number, tint: Color): number {
    for (let n = Math.round(3 + 3 * weight + 2 * Math.random()); n > 0; n--) {
      const a = 2 * Math.PI * Math.random(), c = Math.cos(a), s = Math.sin(a), far = Math.min(hx / Math.max(1e-3, Math.abs(c)), hz / Math.max(1e-3, Math.abs(s))), v = (0.5 + Math.random()) * (0.85 + 0.12 * weight), w = (0.014 + 0.032 * Math.random()) * (0.8 + 0.18 * weight);
      this.#put(x + c * far, 0.03, z + s * far, [c * v, 0.8 + 0.8 * Math.random(), s * v, 0.3 + 0.26 * Math.random()], [w, w, w], tint, 0.9, 5.5);
    }
    return 0.6;
  }

  tick(): void { if (this.mesh.visible && this.#time.value > this.#until) this.mesh.visible = false; }
  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
