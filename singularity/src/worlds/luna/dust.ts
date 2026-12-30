/** Dust thrown up by a landing. No air: every grain flies the arc it was thrown on and drops straight back, slowly. */
import { BufferAttribute, BufferGeometry, Points, ShaderMaterial, type PerspectiveCamera } from 'three';
import type { Piece } from '../../core/types';
import { CUBE, type Layout } from '../../scene/layout';

const MOST = 260;

export class Dust {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  #next = 0;

  constructor() {
    const g = new BufferGeometry();
    for (const [name, n] of [['position', 3], ['speed', 3], ['life', 3]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(MOST * n).fill(name === 'life' ? -99 : 0), n));
    this.points = new Points(g, new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, scale: { value: 600 } },
      vertexShader: `attribute vec3 speed; attribute vec3 life; uniform float time; uniform float scale; varying float vFade;
        void main() {
          float t = time - life.x, u = t / max(life.y, .01); vec3 p = position + speed * t; p.y = max(position.y - .02, p.y - .81 * t * t);
          vFade = u < 0. || u > 1. ? 0. : min(1., u * 12.) * (1. - u);
          vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = vFade > 0. ? projectionMatrix * v : vec4(2., 2., 2., 1.); gl_PointSize = life.z * (1. + u * 1.4) * scale / -v.z;
        }`,
      fragmentShader: 'varying float vFade; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(.62, .60, .565), vFade * .62 * pow(max(0., 1. - r), 1.4)); }',
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
  }

  /** From all round the foot of a building, outward and up. */
  kick(p: Piece, layout: Layout, ground: number, time: number, count: number, force = 1): void {
    const g = this.points.geometry, at = g.attributes['position'] as BufferAttribute, speed = g.attributes['speed'] as BufferAttribute, life = g.attributes['life'] as BufferAttribute;
    const cx = layout.x(p.col + p.w / 2), cz = layout.z(p.row + p.h / 2), hx = (p.w * CUBE) / 2, hz = (p.h * CUBE) / 2;
    for (let i = 0; i < count; i++) {
      const k = this.#next, t = Math.random() * 2 * (hx + hz) * 2, along = t % (2 * (hx + hz)), s = t < 2 * (hx + hz) ? 1 : -1;
      const x = along < 2 * hx ? along - hx : s * hx, z = along < 2 * hx ? s * hz : along - 2 * hx - hz, l = Math.hypot(x, z) || 1, v = (0.3 + 0.75 * Math.random()) * force;
      this.#next = (k + 1) % MOST;
      at.setXYZ(k, cx + x, ground + 0.03, cz + z);
      speed.setXYZ(k, (x / l) * v, (0.3 + 0.7 * Math.random()) * force, (z / l) * v);
      life.setXYZ(k, time, 1.1 + 0.7 * Math.random(), 0.12 + 0.2 * Math.random());
    }
    at.needsUpdate = speed.needsUpdate = life.needsUpdate = true;
  }

  tick(time: number, camera: PerspectiveCamera, pixels: number): void {
    const u = this.points.material.uniforms;
    u['time']!.value = time;
    u['scale']!.value = pixels / (2 * Math.tan((camera.fov * Math.PI) / 360));
  }
  dispose(): void { this.points.geometry.dispose(); this.points.material.dispose(); }
}
