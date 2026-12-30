/** A pinch of dust thrown out from under a wooden block: one draw, and only while it hangs in the air. */
import { BufferAttribute, BufferGeometry, Points, ShaderMaterial, Vector2 } from 'three';
import { isSlide } from '../../core/directions';
import type { Step } from '../../game/match';
import { seeded } from '../../scene/kit';
import { Q, type Layout } from '../../scene/layout';

const LIFE = 0.8, GRAINS = 44;

export class Dust {
  readonly mesh: Points<BufferGeometry, ShaderMaterial>;
  readonly #age = { value: 2 }; readonly #half = { value: new Vector2(0.35, 0.35) }; readonly #power = { value: 1 };
  constructor() {
    const g = new BufferGeometry(), r = seeded(5), p = new Float32Array(GRAINS * 3), v = new Float32Array(GRAINS * 4);
    // Round the edge of a square two wide, which each puff stretches to fit.
    for (let i = 0; i < GRAINS; i++) {
      const a = r() * 6.283, s = 0.5 + r() * 1.3, c = Math.cos(a), k = Math.sin(a), out = 1 / Math.max(Math.abs(c), Math.abs(k));
      p.set([c * out, 0.06, k * out], i * 3); v.set([c * s, 0.7 + r() * 1.5, k * s, 0.5 + r()], i * 4);
    }
    g.setAttribute('position', new BufferAttribute(p, 3)).setAttribute('fly', new BufferAttribute(v, 4));
    this.mesh = new Points(g, new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { age: this.#age, half_: this.#half, power: this.#power },
      vertexShader: `attribute vec4 fly; uniform float age, power; uniform vec2 half_; varying float vA;
        void main() { float t = age, slow = (1. - exp(-3.5 * t)) / 3.5; vec3 p = vec3(position.x * half_.x, position.y, position.z * half_.y) + vec3(fly.x, 0., fly.z) * slow * 2. * power;
          p.y = max(.02, p.y + (fly.y * slow * 2.4 - 1.5 * t * t) * power);
          vA = smoothstep(.8, .35, t) * min(1., .3 + .7 * power); vec4 e = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * e; gl_PointSize = 32. * fly.w * (.6 + .4 * power) * projectionMatrix[1][1] / -e.z; }`,
      fragmentShader: `varying float vA; void main() { float d = length(gl_PointCoord - .5); gl_FragColor = vec4(.36, .19, .08, vA * smoothstep(.5, .15, d));
        #include <colorspace_fragment>
      }`,
    }));
    this.mesh.visible = this.mesh.frustumCulled = false;
  }

  /** A block coming down on its side raises a little, more the heavier it is. What slides or glides raises none. */
  land(step: Step, layout: Layout): boolean {
    const p = step.to, cubes = p.vox ? p.vox.split(';').length : p.w * p.h * p.z;
    if (p.type === 'cabeza' || isSlide(step.key)) return false;
    this.#puff(layout, p, 0.5, 0.12 + 0.055 * cubes);
    return true;
  }
  crush(step: Step, layout: Layout): void { this.#puff(layout, step.to, 0.42, 1); }

  #puff(layout: Layout, p: Step['to'], share: number, power: number): void {
    const [x, , z] = layout.rest(p);
    this.mesh.position.set(x, 0, z);
    this.#half.value.set(p.w * Q * share, p.h * Q * share);
    this.#power.value = power; this.#age.value = 0;
    this.mesh.visible = true;
  }
  update(dt: number): boolean { if (!this.mesh.visible) return false; this.#age.value += dt; return (this.mesh.visible = this.#age.value < LIFE); }
  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
