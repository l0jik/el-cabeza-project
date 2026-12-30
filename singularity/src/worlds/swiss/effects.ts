/** Short printed answers to a landing, a crush and a win: at most four squares of paper, each gone within a second or so. */
import { Group, Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from 'three';
import { Q } from '../../scene/layout';

export type Event = 'land' | 'crush' | 'win';
const KIND: Record<Event, number> = { land: 0, crush: 1, win: 2 }, SECONDS: Record<Event, number> = { land: 0.62, crush: 0.9, win: 1.5 };

export class Effects {
  readonly root = new Group();
  readonly #slots: { mesh: Mesh<PlaneGeometry, ShaderMaterial>; t: number; length: number }[];
  #next = 0;

  /** `body` is GLSL returning colour and alpha from p, h (half size), t (0..1) and kind (0 land, 1 crush, 2 win). */
  constructor(body: string) {
    const plane = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.#slots = Array.from({ length: 4 }, () => {
      const mesh = new Mesh(plane, new ShaderMaterial({
        transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -5,
        uniforms: { h: { value: new Vector2() }, reach: { value: 0 }, t: { value: 0 }, kind: { value: 0 } },
        vertexShader: 'uniform vec2 h; uniform float reach; varying vec2 vP; void main() { vP = position.xz * (h + reach); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP.x, 0., vP.y, 1.); }',
        fragmentShader: `uniform vec2 h; uniform float t; uniform float kind; varying vec2 vP;
          float sdBox(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }
          float line(float d, float w) { float a = fwidth(d) + 1e-5; return 1. - smoothstep(w * .5 - a * .5, w * .5 + a, abs(d)); }
          vec4 fx(vec2 p, vec2 h, float t, float kind) { ${body} }
          void main() { gl_FragColor = fx(vP, h, t, kind);
            #include <colorspace_fragment>
          }`,
      }));
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.position.y = 0.009;
      mesh.renderOrder = 4;
      this.root.add(mesh);
      return { mesh, t: 0, length: 1 };
    });
  }

  show(event: Event, x: number, z: number, w: number, d: number): void {
    const s = this.#slots[this.#next]!, u = s.mesh.material.uniforms;
    this.#next = (this.#next + 1) % this.#slots.length;
    s.t = 0; s.length = SECONDS[event];
    s.mesh.visible = true;
    s.mesh.position.x = x; s.mesh.position.z = z;
    (u['h']!.value as Vector2).set(w / 2, d / 2);
    u['reach']!.value = event === 'crush' ? 1.4 * Q : 0.3 * Q;
    u['kind']!.value = KIND[event];
  }

  update(dt: number): boolean {
    let busy = false;
    for (const s of this.#slots) {
      if (!s.mesh.visible) continue;
      s.t += dt / s.length;
      s.mesh.material.uniforms['t']!.value = Math.min(1, s.t);
      if (s.t >= 1) s.mesh.visible = false; else busy = true;
    }
    return busy;
  }
}
