/** The hours of the city's day: the sky, the sun, the haze, and the sweep from one to the next. */
import {
  BackSide, BoxGeometry, Color, DirectionalLight, Fog, HemisphereLight, Mesh, MeshBasicMaterial, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Vector3,
  type Texture, type WebGLRenderer, type WebGLRenderTarget,
} from 'three';
import { castShadows, LEGACY, seeded } from '../../scene/kit';
import type { Layout } from '../../scene/layout';

export type HourId = 'morning' | 'afternoon' | 'golden' | 'overcast' | 'night';
/** When each is, in minutes after midnight: for the clocks in the street and the one among the buttons. */
export const CLOCK: Record<HourId, number> = { morning: 520, afternoon: 850, golden: 1145, overcast: 930, night: 1320 };

interface Look {
  /** Zenith, two steps down, horizon; and where the two steps are (0 zenith .. 1 horizon). */
  sky: [string, string, string, string];
  steps: [number, number];
  fog: string;
  sun: [color: string, level: number];
  from: [number, number, number];
  hemi: [sky: string, ground: string, level: number];
  glow: number;
  clouds: number;
  night: number;
  exposure: number;
  /** Strength of reflections of the sky. */
  mirror: number;
}

const DAY: Pick<Look, 'steps' | 'night' | 'exposure' | 'mirror'> = { steps: [0.5, 0.78], night: 0, exposure: 0.92, mirror: 0.85 };
const LOOKS: Record<HourId, Look> = {
  morning: { ...DAY, sky: ['#4f82bd', '#8fb4d6', '#c3d5e2', '#e9e6dd'], fog: '#cfd8dd', sun: ['#fff1da', 1.3], from: [-9, 11, 7], hemi: ['#cfe0f2', '#7a7468', 0.36], glow: 0.5, clouds: 0.3 },
  afternoon: { ...DAY, sky: ['#4a7dba', '#89b0d4', '#c0d0da', '#ece4d4'], fog: '#d6d6d0', sun: ['#ffe9c6', 1.36], from: [10, 11, 6], hemi: ['#cfddec', '#7a7060', 0.34], glow: 0.45, clouds: 0.35 },
  golden: { ...DAY, sky: ['#46699c', '#8f9dba', '#e0b99a', '#f8cd97'], steps: [0.42, 0.76], fog: '#dfb591', sun: ['#ffb364', 1.72], from: [-13, 8.6, -3.4], hemi: ['#c6cbd6', '#94795e', 0.46], glow: 1, clouds: 0.4, mirror: 0.95 },
  overcast: { ...DAY, sky: ['#98a4b0', '#b2bcc4', '#ccd2d5', '#dfe1df'], fog: '#c5cbcd', sun: ['#f4f6f8', 0.42], from: [-6, 14, 5], hemi: ['#e8edf2', '#74767a', 0.66], glow: 0, clouds: 1, mirror: 0.85 },
  night: { ...DAY, sky: ['#04070f', '#0a1426', '#1b2644', '#3c3657'], steps: [0.5, 0.82], fog: '#161d33', sun: ['#9db4e6', 0.34], from: [-9, 14, 7], hemi: ['#5668a0', '#10121a', 0.3], glow: 0, clouds: 0.2, night: 1, exposure: 1.25, mirror: 0.55 },
};

const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export class Daylight {
  readonly sun = new DirectionalLight();
  readonly hemi = new HemisphereLight();
  readonly sky: Mesh<SphereGeometry, ShaderMaterial>;
  readonly fog = new Fog(0xffffff, 20, 80);
  /** 0 by day, 1 at ten at night; everything that lights up follows it. */
  night = 0;
  exposure = 1;
  hour: HourId;
  #from: Look; #now: Look; #to: Look;
  #t = 1;
  #envs = new Map<HourId, WebGLRenderTarget>();

  constructor(readonly renderer: WebGLRenderer, readonly scene: Scene, hour: HourId, layout: Layout, shadowSize: number) {
    this.hour = hour;
    this.#from = this.#to = this.#now = LOOKS[hour];
    this.sky = new Mesh(new SphereGeometry(180, 48, 24), skyMaterial());
    this.sky.renderOrder = -100;
    this.sky.frustumCulled = false;
    scene.fog = this.fog;
    this.frame(layout, shadowSize);
    this.#apply();
  }

  /** Paints what glass sees. Left until the hour is known, so that only one is painted. */
  ready(): void {
    if (!this.#seen) { this.#seen = true; this.scene.environment = this.#env(this.hour); }
  }
  #seen = false;

  /** Fits the shadows to the board and the first row of houses round it. */
  frame(layout: Layout, shadowSize: number): void {
    this.sun.position.set(...this.#now.from).normalize().multiplyScalar(34);
    castShadows(this.sun, layout, shadowSize, 1.6, (layout.span * Math.SQRT2) / 2 + 4.2);
    this.sun.shadow.normalBias = 0.018;
  }

  go(hour: HourId, at: 'once' | 'slowly'): void {
    if (hour === this.hour) return;
    if (!this.#seen) at = 'once';
    this.hour = hour;
    this.#from = this.#now;
    this.#to = LOOKS[hour];
    this.#t = at === 'once' ? 1 : 0;
    if (at === 'once') { this.#now = this.#to; this.#apply(); if (this.#seen) this.scene.environment = this.#env(hour); }
  }

  /** True while the light is still moving. */
  update(dt: number): boolean {
    if (this.#t >= 1) return false;
    const was = this.#t;
    this.#t = Math.min(1, this.#t + dt / 2.4);
    if (was < 0.5 && this.#t >= 0.5) this.scene.environment = this.#env(this.hour);
    const e = this.#t * this.#t * (3 - 2 * this.#t), a = this.#from, b = this.#to, c = (x: string, y: string) => `#${new Color(x).lerp(new Color(y), e).getHexString()}`;
    // Windows come on late and go out early.
    const night = b.night > a.night ? mix(a.night, b.night, Math.max(0, (e - 0.25) / 0.75)) : mix(a.night, b.night, Math.min(1, e / 0.75));
    this.#now = this.#t >= 1 ? b : {
      sky: [0, 1, 2, 3].map((i) => c(a.sky[i]!, b.sky[i]!)) as Look['sky'], steps: [mix(a.steps[0], b.steps[0], e), mix(a.steps[1], b.steps[1], e)], fog: c(a.fog, b.fog),
      sun: [c(a.sun[0], b.sun[0]), mix(a.sun[1], b.sun[1], e)], from: [0, 1, 2].map((i) => mix(a.from[i]!, b.from[i]!, e)) as Look['from'],
      hemi: [c(a.hemi[0], b.hemi[0]), c(a.hemi[1], b.hemi[1]), mix(a.hemi[2], b.hemi[2], e)], glow: mix(a.glow, b.glow, e), clouds: mix(a.clouds, b.clouds, e),
      night, exposure: mix(a.exposure, b.exposure, e), mirror: mix(a.mirror, b.mirror, e),
    };
    this.#apply();
    return true;
  }

  #apply(): void {
    const l = this.#now, u = this.sky.material.uniforms;
    paintSky(u, l);
    this.fog.color.set(l.fog);
    this.sun.color.set(l.sun[0]); this.sun.intensity = l.sun[1] * LEGACY;
    this.sun.position.set(...l.from).normalize().multiplyScalar(34);
    this.hemi.color.set(l.hemi[0]); this.hemi.groundColor.set(l.hemi[1]); this.hemi.intensity = l.hemi[2] * LEGACY;
    this.scene.environmentIntensity = l.mirror;
    this.night = l.night;
    this.exposure = l.exposure;
  }

  #env(hour: HourId): Texture {
    let t = this.#envs.get(hour);
    if (!t) this.#envs.set(hour, (t = reflections(this.renderer, LOOKS[hour])));
    return t.texture;
  }

  dispose(): void {
    this.sun.dispose();
    for (const t of this.#envs.values()) t.dispose();
    this.#envs.clear();
  }
}

function paintSky(u: ShaderMaterial['uniforms'], l: Look): void {
  l.sky.forEach((c, i) => (u['stops']!.value as Color[])[i]!.set(c));
  u['steps']!.value.set(l.steps[0], l.steps[1], 0);
  u['sun']!.value.set(...l.from).normalize();
  u['sunColor']!.value.set(l.sun[0]);
  u['glow']!.value = l.glow; u['clouds']!.value = l.clouds;
}

function skyMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    side: BackSide, depthWrite: false, depthTest: false,
    uniforms: {
      stops: { value: [0, 1, 2, 3].map(() => new Color()) }, steps: { value: new Vector3() }, sun: { value: new Vector3() }, sunColor: { value: new Color() },
      glow: { value: 0 }, clouds: { value: 0 }, time: { value: 0 },
    },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      uniform vec3 stops[4], steps, sun, sunColor; uniform float glow, clouds, time; varying vec3 vD;
      float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
      void main() {
        vec3 d = normalize(vD); float t = 1. - clamp(d.y / .62, 0., 1.), m = max(0., dot(d, sun));
        vec3 c = t < steps.x ? mix(stops[0], stops[1], t / steps.x) : t < steps.y ? mix(stops[1], stops[2], (t - steps.x) / (steps.y - steps.x)) : mix(stops[2], stops[3], (t - steps.y) / (1. - steps.y));
        if (d.y > .02) {
          vec2 p = d.xz / (d.y + .12) * 1.5 + time * vec2(.006, .002); float a = .5, f = 0.;
          for (int i = 0; i < 4; i++) { f += a * n(p); p = p * 2.03 + 7.1; a *= .5; }
          c = mix(c, mix(stops[3], vec3(1.), .25) * (.9 + .1 * m), smoothstep(.62 - .3 * clouds, .95 - .2 * clouds, f) * min(1., clouds + .25) * smoothstep(.02, .22, d.y) * .75);
        }
        c += sunColor * glow * (pow(m, 48.) * .42 + pow(m, 6.) * .12 + smoothstep(.99955, .9998, m) * 3.);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** What glass sees: the sky of the hour over a ragged skyline. */
function reflections(renderer: WebGLRenderer, l: Look): WebGLRenderTarget {
  const scene = new Scene(), sky = skyMaterial(), random = seeded(77), owned: { dispose(): void }[] = [sky];
  paintSky(sky.uniforms, l);
  const dome = new Mesh(new SphereGeometry(60, 32, 16), sky);
  dome.renderOrder = -1;
  scene.add(dome);
  const box = new BoxGeometry(1, 1, 1), ground = new MeshBasicMaterial({ color: new Color(l.hemi[1]).multiplyScalar(l.night ? 0.3 : 0.55) });
  owned.push(dome.geometry, box, ground);
  const floor = new Mesh(box, ground);
  floor.scale.set(120, 1, 120); floor.position.y = -3.5;
  scene.add(floor);
  const haze = new Color(l.fog), dark = new Color(l.hemi[1]).multiplyScalar(l.night ? 0.12 : 0.5);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * 2 * Math.PI, r = 14 + random() * 12, m = new MeshBasicMaterial({ color: dark.clone().lerp(haze, 0.12 + 0.35 * random()) }), b = new Mesh(box, m), high = 3 + random() * 8;
    owned.push(m);
    b.position.set(Math.sin(a) * r, high / 2 - 3, Math.cos(a) * r); b.scale.set(3 + random() * 3, high, 3); b.lookAt(0, b.position.y, 0);
    scene.add(b);
  }
  if (l.glow) {
    const m = new MeshBasicMaterial({ color: new Color(l.sun[0]).multiplyScalar(14 * l.glow) }), s = new Mesh(new SphereGeometry(3.2, 16, 12), m);
    owned.push(m, s.geometry);
    s.position.set(...l.from).normalize().multiplyScalar(44);
    scene.add(s);
  }
  const gen = new PMREMGenerator(renderer), target = gen.fromScene(scene, 0.01, 0.1, 100, { size: 128 });
  gen.dispose();
  for (const o of owned) o.dispose();
  return target;
}
