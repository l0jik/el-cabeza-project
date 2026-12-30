/** Where a piece comes down a ring runs out through the paint, wider the heavier it is. It is filmed with the board, so the brush paints it. */
import { AddEquation, Color, CustomBlending, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, SrcAlphaFactor, Vector2, ZeroFactor } from 'three';
import { isSlide } from '../../core/directions';
import type { Step } from '../../game/match';
import { Q, type Layout } from '../../scene/layout';
import type { Rgb } from './looks';

const LIFE = 0.95, SIZE = 9;

export class Ripple {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  #age = 9;
  constructor([r, g, b]: Rgb) {
    this.mesh = new Mesh(new PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2), new ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
      // The footage's alpha says that this is the board, and must go on saying so.
      blending: CustomBlending, blendEquation: AddEquation, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
      uniforms: { color: { value: new Color().setRGB(r, g, b, 'srgb') }, half_: { value: new Vector2() }, reach: { value: 1 }, age: { value: 0 } },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform vec3 color; uniform vec2 half_; uniform float reach, age; varying vec2 vP;
        void main() {
          vec2 q = abs(vP) - half_; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.), out_ = reach * (1. - (1. - age) * (1. - age));
          float ring = smoothstep(.26, .06, abs(d - out_)) + .55 * smoothstep(.2, .04, abs(d - out_ * .5)) * step(.7, reach);
          gl_FragColor = vec4(color, min(1., ring) * .6 * (1. - age * age) * step(0., d));
        }`,
    }));
    this.mesh.position.y = 0.018;
    this.mesh.renderOrder = 1;
    this.mesh.visible = false;
  }

  /** What slides or glides leaves the paint as it was. */
  land(step: Step, layout: Layout): boolean {
    const p = step.to, cubes = p.vox ? p.vox.split(';').length : p.w * p.h * p.z;
    if (p.type === 'cabeza' || (isSlide(step.key) && !step.crushes)) return false;
    const [x, , z] = layout.rest(p), u = this.mesh.material.uniforms;
    this.mesh.position.x = x; this.mesh.position.z = z;
    (u['half_']!.value as Vector2).set((p.w * Q) / 2 - 0.1, (p.h * Q) / 2 - 0.1);
    u['reach']!.value = step.crushes ? 2.2 : 0.35 + 0.11 * cubes;
    this.#age = 0;
    this.mesh.visible = true;
    return true;
  }

  /** True while it runs. */
  update(dt: number): boolean {
    if (!this.mesh.visible) return false;
    this.#age += dt / LIFE;
    this.mesh.material.uniforms['age']!.value = Math.min(1, this.#age);
    this.mesh.visible = this.#age < 1;
    return true;
  }
  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
