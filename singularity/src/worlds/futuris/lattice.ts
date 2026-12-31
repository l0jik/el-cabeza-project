/**
 * The lattice: every line of light on the slab, and everything that passes through it, drawn in
 * one go on the graphics chip. A landing lifts the real lines and lights the squares round it,
 * by weight; a singularity bends the lines towards itself; a tube fails and strikes again.
 */
import { AdditiveBlending, ShaderMaterial, Vector2, Vector4 } from 'three';
import { Q } from '../../scene/layout';
import { BEAT, crawl, SPOTS, type Crawl } from './crawl';
import { GRAIN } from './haze';

export const HITS = 4;
/** Seconds the slowest wave lasts, and the other events. */
const WAVE = 2.4, FAULT = 1.1, SWEEP = 3.2;
/**
 * The lines light the glass as tubes this far above it would, this strongly. All of them together, as light adds up, which
 * makes one smooth curve; the nearest line alone left a crease wherever another came nearer, down both diagonals of every square.
 */
const TUBE = 0.04, GLOW = 0.17, RISE = Math.cosh((2 * Math.PI * TUBE) / Q);
const many = <T>(n: number, make: () => T): T[] => Array.from({ length: n }, make);

export class Lattice {
  readonly material: ShaderMaterial;
  readonly time = { value: 0 };
  readonly #u = {
    time: this.time, size: { value: new Vector2(10, 10) }, mono: { value: 0 },
    /** Where, when and how strongly; half the footprint, weight, and 1 if it travels; colour. */
    hits: { value: many(HITS, () => new Vector4(0, 0, -99, 0)) }, feet: { value: many(HITS, () => new Vector4(0.5, 0.5, 0, 0)) }, tints: { value: many(HITS, () => new Vector4()) },
    holes: { value: many(4, () => new Vector4()) },
    /** 0 a line across, 1 a line along, 2 a row that slips; which one; when. */
    fault: { value: new Vector4(0, 0, -99, 0) },
    /** The two shapes of a stray charge that show just now: where each began to show, its middle and how far it reaches at most; the spots of both; its colours. */
    crawls: { value: many(2, () => new Vector4(0, 0, 0, -99)) }, spots: { value: many(2 * SPOTS, () => new Vector4(0, 0, 0.1, 0)) }, hues: { value: new Vector2() },
    /** Which way it runs, when, and which squares take part. */
    sweep: { value: new Vector4(1, 0, -99, 0) },
  };
  #next = 0;

  constructor() {
    this.material = new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: this.#u, vertexShader: VERTEX, fragmentShader: FRAGMENT });
  }

  set mono(on: boolean) { this.#u.mono.value = on ? 1 : 0; }

  setBoard(cols: number, rows: number, holes: readonly (readonly [number, number])[]): void {
    this.#u.size.value.set(cols, rows);
    this.#u.holes.value.forEach((v, i) => { const h = holes[i]; v.set(h?.[0] ?? 0, h?.[1] ?? 0, h ? 1 : 0, 0); });
    for (const v of this.#u.hits.value) v.z = -99;
    this.#u.fault.value.z = this.#u.sweep.value.z = -99;
    this.#still();
  }

  /** `weight` is 0 for one cube, 3 for eight. Each of these returns how long it shows. */
  hit(x: number, z: number, halfX: number, halfZ: number, weight: number, strength: number, tint: { r: number; g: number; b: number }, travels: boolean): number {
    const i = this.#next;
    this.#next = (i + 1) % HITS;
    this.#u.hits.value[i]!.set(x, z, this.time.value, strength);
    this.#u.feet.value[i]!.set(halfX, halfZ, weight, travels ? 1 : 0);
    this.#u.tints.value[i]!.set(tint.r, tint.g, tint.b, 0);
    return WAVE;
  }
  fail(kind: 0 | 1 | 2, index: number): number { this.#u.fault.value.set(kind, index, this.time.value, 0); return FAULT; }
  /** Stray charge that wanders over the board. */
  stray(random = Math.random): number {
    const { x, y } = this.#u.size.value, c = crawl(x, y, random);
    this.#still();
    this.#stray = { c, from: this.time.value, n: -1 };
    this.#u.hues.value.set(...c.hues);
    this.tick();
    return c.seconds + 2 * BEAT;
  }
  #stray: { c: Crawl; from: number; n: number } | null = null;
  #still(): void { this.#stray = null; for (const v of this.#u.crawls.value) v.w = -99; }
  /** Gives a stray charge its next shape when it is time for one. */
  tick(): void {
    const s = this.#stray;
    if (!s) return;
    const n = Math.floor((this.time.value - s.from) / BEAT);
    if (n * BEAT > s.c.seconds) { if (this.time.value > s.from + s.c.seconds + 2 * BEAT) this.#still(); return; }
    if (n <= s.n) return;
    s.n = n;
    const k = n % 2, spots = s.c.shape(n), [x, y] = s.c.way(n * BEAT);
    for (let i = 0; i < SPOTS; i++) this.#u.spots.value[k * SPOTS + i]!.set(...(spots[i] ?? ([0, 0, 0.1, 0] as const)));
    this.#u.crawls.value[k]!.set(x, y, Math.max(...spots.map((p) => Math.hypot(p[0] - x, p[1] - y) + p[2])) + 0.3, s.from + n * BEAT);
  }

  /** Points of light at the crossings and squares, from one side of the floor to the other. */
  sweep(way: number): number { this.#u.sweep.value.set(Math.cos(way), Math.sin(way), this.time.value, Math.random() * 50); return SWEEP; }

  dispose(): void { this.material.dispose(); }
}

const VERTEX = `
  uniform float time; uniform vec4 hits[${HITS}]; uniform vec4 feet[${HITS}]; uniform vec4 tints[${HITS}];
  varying vec2 vP; varying vec3 vWave;
  void main() {
    vec3 p = position; vWave = vec3(0.);
    for (int i = 0; i < ${HITS}; i++) {
      float t = time - hits[i].z, m = feet[i].z;
      if (t > ${WAVE.toFixed(1)}) continue;
      // Distance runs along the lattice, so the front is square like the lines that carry it.
      vec2 q = abs(p.xz - hits[i].xy) - feet[i].xy; float d = max(0., max(q.x, q.y)), run = d - (1.35 + .15 * m) * t;
      float e = exp(-run * run / .13) * exp(-d / (.62 + .22 * m)) * exp(-t / (.5 + .13 * m)) * hits[i].w * feet[i].w;
      // Only ever up: a trough would sink through the glass.
      p.y += (.026 + .016 * m) * e * (1. + sin(6.2832 * run / .34));
      vWave += tints[i].rgb * (e + .4 * hits[i].w * step(d, .001) * exp(-t / .24));
    }
    vP = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
  }`;

const FRAGMENT = `
  uniform float time; uniform float mono; uniform vec2 size; uniform vec4 hits[${HITS}]; uniform vec4 feet[${HITS}]; uniform vec4 tints[${HITS}];
  uniform vec4 holes[4]; uniform vec4 fault; uniform vec4 crawls[2]; uniform vec4 spots[${2 * SPOTS}]; uniform vec2 hues; uniform vec4 sweep;
  varying vec2 vP; varying vec3 vWave;
  const float Q = ${Q.toFixed(4)}, SWEEP = ${SWEEP.toFixed(1)};
  /** The light of one line, so far from it; and of a whole row of them, by the place between two. */
  float tube(float d) { return ${GLOW.toFixed(3)} / (1. + d * d / ${(TUBE * TUBE).toFixed(6)}); }
  vec2 tubes(vec2 g) { return ${(GLOW * (RISE - 1)).toFixed(8)} / (${RISE.toFixed(8)} - cos(6.2831853 * g)); }
  float die(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  /** The colours a stray charge can have: all of them cold light, none far from the lattice's own. */
  vec3 hue(float n) { return n < .5 ? vec3(.34, .84, 1.) : n < 1.5 ? vec3(.30, .55, 1.) : n < 2.5 ? vec3(.22, .92, .74) : n < 3.5 ? vec3(.56, .50, 1.) : vec3(.62, .86, .96); }
  void main() {
    // Near a singularity the lines are seen drawn in towards it.
    vec2 p = vP;
    for (int i = 0; i < 4; i++) { vec2 o = (vP - holes[i].xy) / Q; p += o * Q * holes[i].z * .62 * exp(-1.8 * dot(o, o)); }
    vec2 g = p / Q + size * .5, out2 = abs(vP) - size * Q * .5; float over = max(out2.x, out2.y), ft = time - fault.z, failing = step(ft, ${FAULT.toFixed(1)});
    // One row slips sideways for a moment, twice.
    if (failing > 0. && fault.x > 1.5 && over < 0. && floor(g.y) == fault.y) g.x += .085 * (step(ft, .10) - step(.17, ft) * step(ft, .25));
    vec2 r = abs(fract(g + .5) - .5) * Q;
    if (over > 0.) r = vec2(length(max(out2, 0.)));
    vec2 lit = vec2(1.), halos = tubes(g);
    if (failing > 0. && fault.x < 1.5) {
      // A tube goes out, catches, goes out and strikes again.
      float level = ft < .08 ? .1 : ft < .2 ? .75 : ft < .55 ? .06 : mix(1.35, 1., smoothstep(.55, 1.05, ft));
      vec2 which = fault.x > .5 ? vec2(1., 0.) : vec2(0., 1.);
      lit = mix(lit, vec2(level), which * step(abs(floor(g + .5) - fault.y), vec2(.1)));
      halos -= which * (1. - level) * tube((dot(g, which) - fault.y) * Q);
    }
    float a = max(fwidth(vP.x), fwidth(vP.y)) * 1.1;
    vec2 cores = (1. - smoothstep(.007, .007 + a, r)) * lit;
    float core = max(cores.x, cores.y), halo = halos.x + halos.y;
    float rim = 1. - smoothstep(.014, .014 + a, abs(over)), in_ = step(over, 0.);
    if (over > 0.) { core = 0.; halo = .8 * tube(r.x); }
    float goal = step(size.y * .5 - 1., abs(vP.y / Q)) * in_;
    vec3 c = vec3(.17, .60, .75) * (core * .46 + halo) + vec3(.40, .78, .92) * rim * .5 + vec3(0., .012, .018) * goal;
    c = mix(c, vec3(dot(c, vec3(.3, .45, .25))) * vec3(1.16, 1.16, 1.2), mono);

    // The squares light one after another as the weight goes through the floor.
    vec2 cell = floor(vP / Q + size * .5), f = abs(fract(vP / Q + size * .5) - .5), at = (cell + .5 - size * .5) * Q; vec3 floor_ = vec3(0.);
    // Brighter towards its sides, each side by itself: no creases from corner to corner here either.
    vec2 ends = 1. - smoothstep(vec2(.40), vec2(.47), f), hollow = 1. - smoothstep(vec2(.1), vec2(.45), f); float plate = ends.x * ends.y * (1. - .55 * hollow.x * hollow.y) * in_;
    for (int i = 0; i < ${HITS}; i++) {
      float t = time - hits[i].z, m = feet[i].z;
      if (t > ${WAVE.toFixed(1)} || feet[i].w < .5) continue;
      vec2 q = (abs(at - hits[i].xy) - feet[i].xy) / Q; float steps = max(0., max(q.x, q.y) + .5), reach = 1.2 + .7 * m, u = t * (3.4 + .5 * m) - steps - .5 * die(cell + hits[i].z);
      floor_ += tints[i].rgb * step(.02, steps) * smoothstep(0., .3, u) * exp(-max(u, 0.) * .75) * smoothstep(reach + 1., .5, steps) * step(.14, die(cell * 1.7 + hits[i].z)) * hits[i].w;
    }

    // Stray charge: small squares near its spots, that keep taking a new shape as it goes.
    vec3 mass = vec3(0.); vec2 here = vP / Q + size * .5;
    for (int j = 0; j < 2; j++) {
      float age = (time - crawls[j].w) / ${(2 * BEAT).toFixed(2)}; if (age <= 0. || age >= 1. || distance(here, crawls[j].xy) > crawls[j].z + 1.) continue;
      vec2 fine = here * 3., id = floor(fine), at = (id + .5) / 3., e = abs(fract(fine) - .5); float near = 0., glow = 0., show = sin(3.1416 * age), odd = die(id + 5. + float(j) * 3.);
      for (int i = 0; i < ${SPOTS}; i++) {
        vec4 s = spots[j * ${SPOTS} + i]; if (s.w <= 0.) continue;
        near = max(near, (1. - distance(at, s.xy) / s.z) * s.w); vec2 o = here - s.xy; glow = max(glow, exp(-dot(o, o) / (s.z * s.z * 1.7)) * s.w);
      }
      float on = step(die(id + crawls[j].w * 7.), near * 1.25) * step(.001, near);
      vec3 c1 = mix(hue(hues.x), hue(hues.y), step(.68, odd) * .8); c1 = mix(c1, vec3(dot(c1, vec3(.3, .45, .25))) * vec3(1.16, 1.16, 1.2), mono);
      mass += c1 * on * show * (smoothstep(.40, .34, max(e.x, e.y)) * .8 + .2) * (.42 + .58 * odd) * .30 * in_;
      // The glow under it, soft and wide, as if it ran beneath the glass.
      mass += c1 * vec3(.32, .60, .66) * glow * show * .19 * in_;
    }

    // A front of light goes over the floor and each square answers in its own time; some never do.
    float st = time - sweep.z;
    if (st < SWEEP && over < 0.) {
      float across = dot(abs(sweep.xy), size) * .5, along = dot(cell + .5 - size * .5, sweep.xy) / across, u = (st - 1.15 * (along + 1.) - .12 * die(cell + sweep.w)) / .8;
      vec2 o = fract(vP / Q + size * .5) - .5; float blob = exp(-dot(o, o) * 26.), bar = exp(-min(o.x * o.x, o.y * o.y) * 1600.) * step(die(cell * 3.1 + sweep.w), .45);
      mass += vec3(.30, .74, .92) * (blob * .10 + bar * .03) * step(die(cell + 2. * sweep.w), .85) * (u > 0. && u < 1. ? sin(3.1416 * u) : 0.);
    }
    gl_FragColor = vec4(c + vWave * (core * .5 + halo * .4 + .02) + floor_ * plate * .075 + mass, 1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb += ${GRAIN};
  }`;
