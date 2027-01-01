/**
 * Ciudad. The board is a city district at the hour you pick: every square a block, the
 * streets between them the grid, the pieces buildings among the buildings. Beside it,
 * in plano.ts, the same city drawn in white on blue.
 */
import '@fontsource/overpass/400.css';
import '@fontsource/overpass/600.css';
import '@fontsource/overpass/700.css';
import '@fontsource/overpass/800.css';
import { Color, DoubleSide, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, NormalBlending, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import type { Piece } from '../../core/types';
import type { Step } from '../../game/match';
import { asideOf } from '../../scene/crush';
import { disposeTree } from '../../scene/kit';
import { Q, type Layout } from '../../scene/layout';
import type { World, WorldScene } from '../../scene/world';
import { Builder } from './buildings';
import { buildCity, trafficMaterial, type City, type Sight } from './city';
import { crush } from './crush';
import { StreetClocks } from './dial';
import { District } from './district';
import { CLOCK, Daylight, type HourId } from './hours';
import { clock } from './life';
import { hour, masonry } from './massing';
import { breathe, gently } from '../../scene/pace';
import { plano } from './plano';
import { voice } from './voice';

const HOURS = ([
  { value: 'morning', label: 'Morning' }, { value: 'afternoon', label: 'Afternoon' }, { value: 'golden', label: 'Golden hour' },
  { value: 'overcast', label: 'Overcast' }, { value: 'night', label: '10 PM' },
] satisfies { value: HourId; label: string }[]).map((h) => ({ ...h, at: CLOCK[h.value], icon: h.value }));

const ciudad: World = {
  id: 'ciudad', name: 'Ciudad',
  about: 'Glass towers and cranes, alive at the hour you pick',
  sides: { dark: 'Slate', light: 'Chalk' },
  skin: {
    plate: true,
    page: '#aeb6bd', ink: '#24313d', soft: '#526170', panel: '#f4f4f0', line: '#c3c8ca', accent: '#2f4458', onAccent: '#ffffff',
    dark: '#3e4e5e', light: '#6f7f8c',
    display: 'Overpass, sans-serif', text: 'Overpass, system-ui, sans-serif',
    title: { weight: 800, tracking: '0.14em', upper: true }, radius: 7, scheme: 'light',
  },
  swatch: ['#f0cfa4', '#46566a', '#f1efe9', '#e8b81b'],
  light: 'place', exposure: 0.92, camera: { maxPitch: 1.32, clearance: 1.1, zoomMin: 5 },
  voice,

  async create(ctx): Promise<WorldScene> {
    await Promise.all([document.fonts.load('700 40px Overpass'), document.fonts.load('800 40px Overpass')]);
    const root = new Group(), day = new Daylight(ctx.renderer, ctx.scene, 'golden', ctx.layout, ctx.shadowSize), dial = hour(day.night), ticking = clock();
    const sight: Sight = { focus: { value: new Vector3() }, lens: { value: 1 }, reach: { value: 17 } };
    ctx.scene.background = new Color('#dfb591');
    root.add(day.sky, day.sun, day.hemi);
    const stone = masonry({ hour: dial, roughness: 0.88, dusk: 0.62, level: 1.7 }), traffic = trafficMaterial(dial, ticking), builder = new Builder(dial);
    const district = new District(dial, stone, traffic, ticking, ctx.tier), dust = new Dust();
    root.add(district.root, dust.mesh);
    await breathe();
    district.setBoard(ctx.layout, ctx.rules);
    await breathe();
    let layout = ctx.layout, city: City | null = null, raised = 0;
    /** Builds the city round the board. For another size of board it stands aside until the new one is up. */
    const raise = async () => {
      const turn = ++raised;
      if (city) { city.root.removeFromParent(); city.dispose(); city = null; }
      const made = await gently(buildCity(layout, ctx.tier, dial, sight, traffic, stone), () => turn === raised);
      if (!made) return;
      root.add((city = made).root);
      ctx.reshade();
    };
    await raise();
    const clocks = new StreetClocks(stone, dial.night);
    clocks.stand(layout); clocks.set(day.hour, true);
    root.add(clocks.root);
    const choose = (h: HourId) => { day.go(h, ctx.reducedMotion ? 'once' : 'slowly'); builder.dusk(day.night); dial.night.value = day.night; clocks.set(h, ctx.reducedMotion); ctx.wake(2.6); };

    const land = (step: Step) => {
      const p = step.to;
      if (!ctx.reducedMotion && !step.crushes) dust.puff(layout, p, day.night);
      district.settle(step.after);
      ctx.wake(1.6);
    };
    const focus = sight.focus.value, aside = { value: asideOf(day.sun.position) };
    return {
      root, pieces: 'upright',
      piece: (p) => builder.look(p),
      setBoard(l, rules) {
        const resized = l.rows !== layout.rows || l.cols !== layout.cols;
        layout = l;
        district.setBoard(l, rules);
        if (!resized) return;
        clocks.stand(l);
        day.frame(l, ctx.shadowSize);
        void raise();
      },
      hole: (_at, index) => district.station(index),
      gap: () => district.pit(),
      marker: {
        animated: !ctx.reducedMotion,
        // Site tape: black and yellow to build here, red and white with a cross where a Cabeza comes down.
        glsl: `
          vec2 e = h * .84; float d = sdBox(p, e), a = fwidth(p.x) + fwidth(p.y);
          float w = mix(.058, .066, max(hot, crush)), band = 1. - smoothstep(w - a * .5, w + a * .5, abs(d));
          float s = (p.x + p.y) / .19 + time * .38, f = abs(fract(s) - .5), sa = a / .19, stripe = smoothstep(.25 - sa, .25 + sa, f);
          vec2 q = abs(p) - e * .88; float cross = 1. - smoothstep(.034, .034 + a, abs(abs(p.x) / e.x - abs(p.y) / e.y) * min(e.x, e.y) * .7);
          cross *= step(max(q.x, q.y), 0.);
          float cs = smoothstep(.25 - sa, .25 + sa, abs(fract((p.x * sign(p.y * p.x) + p.y) / .19) - .5));
          vec3 tape = mix(mix(vec3(.05), vec3(1., .62, .0), stripe), mix(vec3(.72, .012, .008), vec3(.93), stripe), crush);
          vec3 cc = mix(vec3(.72, .012, .008), vec3(.93), cs);
          float inside = smoothstep(a, -a, d), wash = inside * mix(mix(.2, .4, hot), mix(.3, .5, hot), crush);
          vec3 c = mix(mix(vec3(1., .66, .05), vec3(.8, .03, .02), crush), cc, cross * crush);
          float edge = 1. - smoothstep(w, w + .035, abs(d));
          c = mix(c, tape, band);
          return vec4(mix(vec3(.02), c, max(band, inside)), max(max(band, cross * crush), max(wash, edge * .35)));`,
        tint: { dark: 0xffd23a, light: 0xffd23a }, light: { dark: 0xff8600, light: 0xff8600 },
      },
      update(dt) {
        day.ready();
        const still = ctx.reducedMotion, turning = clocks.update(still ? 9 : dt), moving = day.update(still ? 9 : dt), pose = ctx.camera.pose;
        if (moving) { dial.night.value = day.night; builder.dusk(day.night); ctx.reshade(); }
        ctx.renderer.toneMappingExposure = day.exposure;
        // Lights go out over a long night, two in a hundred each minute, but never all of them.
        if (day.night === 1) dial.asleep.value = Math.min(0.8, dial.asleep.value + (dt / 60) * 0.02); else if (!day.night) dial.asleep.value = 0;
        dial.clock.value += dt;
        if (!still) { ticking.time.value += dt; day.sky.material.uniforms['time']!.value += dt; }
        if (district.update(dt, still)) ctx.reshade();
        dust.update(dt);
        const c = Math.cos(pose.theta), s = Math.sin(pose.theta), x = pose.x * c + pose.z * s, z = pose.z * c - pose.x * s, X = layout.slabX / 2, Z = layout.slabZ / 2;
        focus.set(Math.max(-X, Math.min(X, x)), 0, Math.max(-Z, Math.min(Z, z)));
        const past = Math.hypot(x - focus.x, z - focus.z);
        sight.lens.value = 1 - Math.min(1, Math.max(0, (past - 1.5) / 3)) ** 2;
        sight.reach.value = pose.radius;
        day.fog.near = pose.radius + 4; day.fog.far = pose.radius + (day.hour === 'overcast' ? 46 : 60);
        return !still || moving || turning;
      },
      onLift: () => district.hold(),
      onLand: land,
      crush: crush(ctx.reducedMotion, ctx.tier, () => day.night, aside),
      onCrush() { aside.value.copy(asideOf(day.sun.position)); },
      onPieces: (pieces: readonly Piece[]) => district.settle(pieces),
      // The hour is known by now.
      onTurn: () => day.ready(),
      object: (ray) => (clocks.hit(ray) ? { id: 'clock', label: 'Time of day', act: () => choose(HOURS[(HOURS.findIndex((h) => h.value === day.hour) + 1) % HOURS.length]!.value) } : null),
      options: [{
        id: 'time', label: 'Time of day', choices: HOURS,
        get value() { return day.hour; },
        set(value) { if (HOURS.some((h) => h.value === value)) choose(value as HourId); },
      }],
      dispose() { raised++; district.dispose(); city?.dispose(); clocks.dispose(); builder.dispose(); dust.dispose(); day.dispose(); stone.dispose(); traffic.dispose(); disposeTree(root); },
    };
  },
};

export const worlds: Record<string, World> = { ciudad, plano };

/** Dust kicked up round a building as it comes down: one instanced quad, moved on the graphics chip. */
class Dust {
  static readonly #most = 48;
  readonly mesh: InstancedMesh<PlaneGeometry, ShaderMaterial>;
  readonly #born: InstancedBufferAttribute;
  #next = 0;
  #time = 0;
  #until = -1;
  constructor() {
    const g = new PlaneGeometry(1, 1), n = Dust.#most;
    this.#born = new InstancedBufferAttribute(new Float32Array(n * 4).fill(-99), 4);
    g.setAttribute('born', this.#born);
    this.mesh = new InstancedMesh(g, new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, blending: NormalBlending, uniforms: { time: { value: 0 }, tint: { value: new Color('#d8d2c6') } },
      vertexShader: `attribute vec4 born; uniform float time; varying vec2 vP; varying float vA;
        void main() {
          float t = clamp((time - born.w) / 1.3, 0., 1.), k = 1. - (1. - t) * (1. - t);
          vP = position.xy * 2.; vA = (1. - t) * (1. - t) * step(.001, t) * .8;
          vec4 p = modelViewMatrix * instanceMatrix * vec4(born.x * (1. + .3 * k), .05 + .12 * k, born.y * (1. + .3 * k), 1.);
          p.xy += position.xy * born.z * (.35 + k); gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: 'uniform vec3 tint; varying vec2 vP; varying float vA; void main() { float d = max(0., 1. - length(vP)); gl_FragColor = vec4(tint, d * vA); if (vA <= 0.) discard;\n#include <colorspace_fragment>\n}',
    }), n);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
  }
  puff(l: Layout, p: Piece, night: number, much = 1): void {
    const at = new Matrix4().makeTranslation(l.x(p.col + p.w / 2), 0, l.z(p.row + p.h / 2)), hx = (p.w * Q) / 2, hz = (p.h * Q) / 2, n = Math.min(16, 6 + (p.w + p.h) * 2);
    this.mesh.material.uniforms['tint']!.value.set(night > 0.5 ? '#6b6f7a' : '#d8d2c6');
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.4 * Math.random()) / n) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), k = Math.min(hx / Math.max(0.01, Math.abs(c)), hz / Math.max(0.01, Math.abs(s))) * 0.98, j = this.#next++ % Dust.#most;
      this.mesh.setMatrixAt(j, at);
      this.#born.setXYZW(j, c * k, s * k, (0.34 + 0.2 * Math.random()) * much, this.#time);
    }
    this.mesh.instanceMatrix.needsUpdate = this.#born.needsUpdate = true;
    this.mesh.visible = true;
    this.#until = this.#time + 1.4;
  }
  update(dt: number): void {
    this.#time += dt;
    this.mesh.material.uniforms['time']!.value = this.#time;
    if (this.#time > this.#until) this.mesh.visible = false;
  }
  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}
