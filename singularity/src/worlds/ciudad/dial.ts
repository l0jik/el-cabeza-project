/** Street clocks at two corners of the board, one for each side. Touching one moves the city on to its next hour. */
import { Group, Mesh, PlaneGeometry, ShaderMaterial, Sphere, Vector3, type IUniform, type Material, type Ray } from 'three';
import type { Layout } from '../../scene/layout';
import type { HourId } from './hours';
import { Mason } from './massing';

const AT: Record<HourId, number> = { morning: 8, afternoon: 14.5, golden: 18.75, overcast: 23, night: 34 };
/** Turns of the hour hand between one hour and the next, always forwards. */
const TURNS = 24, HIGH = 1.02, R = 0.21, GROUND = -0.036;

export class StreetClocks {
  readonly root = new Group();
  readonly #posts: Group[] = [];
  readonly #face: ShaderMaterial;
  #to = 0;
  readonly #touch = new Sphere(new Vector3(), 0.4);
  readonly #spot = new Vector3();

  constructor(stone: Material, night: IUniform<number>) {
    this.#face = new ShaderMaterial({
      uniforms: { hour: { value: 0 }, night },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `
        uniform float hour, night; varying vec2 vP;
        float hand(vec2 p, float turn, float len, float w) { float a = turn * 6.28318; vec2 d = vec2(sin(a), cos(a)); float t = clamp(dot(p, d), -.12, len); return length(p - d * t) - w; }
        void main() {
          vec2 p = vP / ${R.toFixed(3)}; float r = length(p), f = fwidth(p.x) + .004; if (r > 1.) discard;
          float a = fract(atan(p.x, p.y) / 6.28318 + 1.), k = abs(fract(a * 12. + .5) - .5) / 12. * 6.28318 * r, quarter = step(abs(fract(a * 4. + .5) - .5), .1);
          float ink = (1. - smoothstep(mix(.02, .04, quarter), mix(.02, .04, quarter) + f, k)) * step(mix(.78, .7, quarter), r) * step(r, .9);
          float d = min(hand(p, hour / 12., .48, .05), hand(p, hour, .74, .032)); ink = max(ink, 1. - smoothstep(0., f, d));
          vec3 c = mix(mix(vec3(.9, .89, .85), vec3(1.25, 1.05, .72), night), vec3(.03, .035, .045), ink);
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const b = new Mason(), iron = '#2b3a34', y = GROUND;
    b.drum(0, y, 0, 0.075, 0.065, 0.05, iron, 16); b.drum(0, y + 0.05, 0, 0.034, 0.026, 0.12, iron, 12); b.drum(0, y + 0.17, 0, 0.018, 0.014, HIGH - R - 0.17, iron, 10); b.drum(0, y + HIGH - R - 0.03, 0, 0.02, 0.05, 0.03, iron, 12);
    // The case: a drum on its side, its rim standing a little proud of the two faces.
    const n = 36, T = 0.05, ring = (i: number, r: number, z: number): [number, number, number] => { const a = (i / n) * 2 * Math.PI; return [Math.sin(a) * r, y + HIGH + Math.cos(a) * r, z]; };
    for (let i = 0; i < n; i++) {
      b.quad(ring(i, R + 0.022, T), ring(i + 1, R + 0.022, T), ring(i + 1, R + 0.022, -T), ring(i, R + 0.022, -T), iron);
      for (const s of [1, -1]) { const q = [ring(i, R - 0.004, s * T), ring(i + 1, R - 0.004, s * T), ring(i + 1, R + 0.022, s * T), ring(i, R + 0.022, s * T)] as const; if (s > 0) b.quad(q[3], q[2], q[1], q[0], '#b99a4e'); else b.quad(q[0], q[1], q[2], q[3], '#b99a4e'); }
    }
    b.drum(0, y + HIGH + R + 0.018, 0, 0.02, 0.004, 0.06, '#b99a4e', 10);
    const post = b.geometry(), glass = new PlaneGeometry(2 * R, 2 * R);
    for (const s of [1, -1]) {
      const g = new Group(), body = new Mesh(post, stone);
      body.castShadow = body.receiveShadow = true;
      g.add(body);
      for (const f of [1, -1]) { const m = new Mesh(glass, this.#face); m.position.set(0, y + HIGH, f * (T - 0.004)); if (f < 0) m.rotation.y = Math.PI; g.add(m); }
      g.rotation.y = s > 0 ? 0.42 : 0.42 + Math.PI;
      this.#posts.push(g);
      this.root.add(g);
    }
  }

  /** On the pavement across the street from the corner to each player's right. */
  stand(l: Layout): void { this.#posts.forEach((g, i) => { const s = i ? -1 : 1; g.position.set(s * (l.slabX / 2 + 0.64), 0, s * (l.slabZ / 2 + 0.02)); }); }

  set(hour: HourId, once: boolean): void {
    const u = this.#face.uniforms['hour']!;
    this.#to = AT[hour];
    while (this.#to < u.value - 0.01) this.#to += TURNS;
    if (once) u.value = this.#to;
  }

  /** True while the hands are going round. */
  update(dt: number): boolean {
    const u = this.#face.uniforms['hour']!, d = this.#to - u.value;
    if (d < 0.001) { u.value = this.#to %= TURNS; return false; }
    u.value += d * (1 - Math.exp(-dt * 2.6));
    return true;
  }

  hit(ray: Ray): boolean {
    return this.#posts.some((g) => { this.#touch.center.copy(g.getWorldPosition(this.#spot)); this.#touch.center.y = HIGH + GROUND; return ray.intersectsSphere(this.#touch); });
  }

  dispose(): void { this.#face.dispose(); this.root.traverse((o) => (o as Mesh).geometry?.dispose()); }
}
