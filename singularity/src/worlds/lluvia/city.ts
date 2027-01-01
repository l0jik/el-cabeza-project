/**
 * The city far below and all round: towers whose windows are drawn by position, neon from one baked sheet of
 * signs, traffic and haze. Everything glows by itself; nothing in it is lit. Built for a board of the classic
 * size and scaled with it. The board hangs over a crossing of two avenues, so there is a canyon at every side.
 */
import {
  AdditiveBlending, BackSide, BoxGeometry, Color, Euler, FrontSide, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, PlaneGeometry, Quaternion, ShaderMaterial, Vector2, Vector3,
  type IUniform, type Material, type Texture,
} from 'three';
import { painted, seeded } from '../../scene/kit';
import type { Tier } from '../../scene/world';
import { DROPS, HIDES, NOISE } from '../noir/material';
import { buildTraffic } from './traffic';

/** Height of the board over the street, and half the avenues' width, in classic units. */
export const DROP = 15, HALF = 10.5;
/** A sign's. */
const THICK = 0.12;

export interface Shared extends Record<string, IUniform> {
  time: IUniform<number>; dim: IUniform<number>; flash: IUniform<number>; slab: IUniform<Vector2>; scale: IUniform<number>; signs: IUniform<Texture | null>; pools: IUniform<Texture | null>;
}
const REACH = 60;

const AIR = `
  uniform float time, dim, flash, scale; uniform vec2 slab; uniform sampler2D pools;
  ${NOISE} ${HIDES}
  // Violet far off, sodium brown low down, and brighter where the street is.
  vec3 air(vec3 c, vec3 p, float d) {
    float low = exp(-max(p.y + ${DROP.toFixed(1)}, 0.) / 13.), f = 1. - exp(-pow(d * .0125, 1.7));
    vec3 haze = mix(vec3(.022, .015, .034), vec3(.046, .02, .016), low) + flash * vec3(.1, .11, .16);
    return mix(c, haze, f);
  }
  vec3 spill(vec3 p) { vec2 uv = p.xz / ${REACH.toFixed(1)} * .5 + .5; return max(abs(uv.x - .5), abs(uv.y - .5)) > .5 ? vec3(0.) : texture2D(pools, uv).rgb; }`;
const END = `
        gl_FragColor.rgb *= dim;
        #include <colorspace_fragment>`;

/** Distance through the haze. A tall narrow window stands further off, and must not lose the city by it. */
const AFAR = 'float afar(vec3 p) { return max(0., length(p - cameraPosition) / scale - max(0., length(cameraPosition) / scale - 17.)); }';

/** World position; upside down below the street when it is the reflection. */
/** The city may stand lower than it belongs, on the way down to it: heights are told from its own street. */
const place = (mirror: boolean) => `vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vAt = w.xyz / scale; vAt.y -= modelMatrix[3].y / scale; vEye = w.xyz; ${mirror ? `w.y = -2. * ${DROP.toFixed(1)} * scale + 2. * modelMatrix[3].y - w.y;` : ''} vFar = afar(w.xyz); gl_Position = projectionMatrix * viewMatrix * w;`;

function towerMaterial(shared: Shared, mirror: boolean): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: shared, side: mirror ? BackSide : FrontSide,
    vertexShader: `
      attribute vec4 look; uniform float scale; varying vec3 vAt, vEye, vN, vQ; flat varying vec3 vSize; flat varying vec4 vLook; varying float vFar; ${AFAR}
      void main() {
        vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vQ = position * vSize; vN = normal; vLook = look;
        ${place(mirror)}
      }`,
    fragmentShader: `
      varying vec3 vAt, vEye, vN, vQ; varying float vFar;
      // Flat, as they are: blended, a tower's own number differs from pixel to pixel, and every window with it.
      flat varying vec3 vSize; flat varying vec4 vLook;
      ${AIR}
      void main() {
        ${mirror ? '' : 'if (hides(vEye)) discard;'}
        float seed = vLook.x, share = vLook.y, up = vAt.y + ${DROP.toFixed(1)}; vec3 n = vN;
        vec3 c = vec3(.0065, .0072, .0115) * (.7 + .6 * fract(seed * 17.)) + vec3(.06, .022, .01) * exp(-up / 4.5), light = spill(vAt);
        if (n.y > .5) {
          vec2 e2 = vSize.xz * .5 - abs(vQ.xz); float e = min(e2.x, e2.y), w = fwidth(e), wet = smoothstep(.4, .7, n1(vAt.xz * 1.3));
          c = vec3(.006, .007, .012) * (.6 + .8 * n1(vAt.xz * 5.)) + vec3(.012, .012, .022) * wet + light * .05;
          c += vec3(.03, .03, .05) * (1. - smoothstep(.1, .1 + w, e));
          c *= 1. - .7 * smoothstep(.1, .13, e) * (1. - smoothstep(.2, .3, e));
        } else {
          bool side = abs(n.x) > .5; float wide = side ? vSize.z : vSize.x, u = (side ? vQ.z : vQ.x) + wide * .5;
          float grid = fract(seed * 31.), cw = mix(.36, .6, grid), ch = mix(.5, .72, fract(seed * 43.)), bays = max(1., floor(wide / cw + .5));
          vec2 g = vec2(u / wide * bays, vQ.y / ch), id = floor(g) + vec2(side ? 37. : 0., n.x + n.z > 0. ? 0. : 71.), f = fract(g), w = fwidth(g); float k = seen(max(w.x, w.y) * .8);
          float tall = step(.6, fract(seed * 7.7)); vec2 lo = mix(vec2(.2, .28), vec2(.1, .16), tall), hi = mix(vec2(.8, .74), vec2(.9, .86), tall);
          vec2 in2 = smoothstep(lo - w * .5, lo + w * .5, f) * (1. - smoothstep(hi - w * .5, hi + w * .5, f)); float win = in2.x * in2.y;
          float h = h1(id + seed * 191.), floorOn = step(h1(vec2(id.y, seed * 53.)), .07), lit = step(h, mix(share, .82, floorOn)), r = fract(h * 97.3);
          vec3 warm = mix(vec3(1., .5, .16), vec3(1., .7, .38), fract(r * 7.)), wc = r < .7 ? warm : r < .94 ? vec3(.5, .7, 1.) : r < .97 ? vec3(1., .12, .5) : vec3(.12, .85, 1.);
          wc *= mix(.25, 1., fract(r * 31.)) * (1. - .7 * step(.985, fract(r * 57.)) * step(.5, fract(time * (1. + r * 3.) + r * 9.)));
          // A room behind the glass: brighter at the ceiling, someone's blind half down.
          wc *= mix(1., (.55 + .6 * f.y) * mix(1., .35, step(mix(.3, 1.3, fract(r * 77.)), 1. - f.y)), k);
          c *= 1. + .5 * (n1(vec2(u * 2., up * .4) + seed * 9.) - .5); c = mix(c, vec3(.004, .005, .009), win * k * .8);
          c += mix(warm * share * .2, wc * win * lit, k) * .72 * vLook.w;
          c += light * (.07 + .1 * win) * smoothstep(26., 6., up);
          // Light run up a corner, or along a parapet, on a few of them.
          float e = min(u, wide - u), a = fwidth(e); vec3 neon = fract(seed * 5.3) < .5 ? vec3(1., .06, .42) : vec3(.03, .7, 1.);
          c += neon * (1. - smoothstep(.05, .05 + a, abs(e - .12))) * step(.86, fract(seed * 11.)) * vLook.w * .8;
          float t = vSize.y - vQ.y; c += neon * (1. - smoothstep(.04, .05 + fwidth(t), abs(t - .15))) * step(.8, fract(seed * 13.)) * vLook.w * .7;
        }
        gl_FragColor = vec4(air(c, vAt, vFar), 1.);${END}
      }`,
  });
}

function signMaterial(shared: Shared, mirror: boolean): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: shared, side: mirror ? BackSide : FrontSide,
    vertexShader: `
      attribute vec4 cell; attribute vec4 look; uniform float scale; varying vec2 vUv, vP; varying vec4 vLook; varying vec3 vAt, vEye; varying float vFar; ${AFAR}
      void main() { vP = uv; vUv = cell.xy + uv * cell.zw; vLook = look; ${place(mirror)} }`,
    fragmentShader: `
      uniform sampler2D signs; varying vec2 vUv, vP; varying vec4 vLook; varying vec3 vAt, vEye; varying float vFar;
      ${AIR}
      void main() {
        ${mirror ? '' : 'if (hides(vEye)) discard;'}
        vec3 c = texture2D(signs, vUv${mirror ? ', 2.2' : ''}).rgb; float b = n1(vec2(time * 5., vLook.x * 40.));
        float on = vLook.y > .5 ? (.35 + .65 * step(.32, b)) * (.9 + .1 * sin(time * 50.)) : 1.;
        c = c * mix(vec3(.55), c, .55) * vLook.z * on * 1.2; if (vLook.w > .5) c *= .85 + .3 * smoothstep(.0, .06, abs(fract(vP.y - time * .12) - .5));
        gl_FragColor = vec4(air(c, vAt, vFar * .75), 1.);${END}
      }`,
  });
}

/** Points of light: lamps, cars' lights, beacons, umbrellas. move: axis (0 none, 1 x, 2 z), speed, run length, blink. */
function lightMaterial(shared: Shared, mirror: boolean): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `
      attribute vec4 move; attribute vec3 tint; uniform float time, scale; varying vec2 vP; varying vec3 vTint, vEye; ${AFAR}
      void main() {
        vec3 p = instanceMatrix[3].xyz; float r = instanceMatrix[0].x, s = 1.;
        if (move.x > .5) { float run = move.z, q = mod((move.x > 1.5 ? p.z : p.x) + time * move.y + run, 2. * run) - run; if (move.x > 1.5) p.z = q; else p.x = q; s = smoothstep(run, run * .9, abs(q)); }
        if (move.w > 0.) s *= smoothstep(.55, .8, sin(time * 2.2 + move.w * 6.28));
        vP = position.xy; vec4 w = modelMatrix * vec4(p, 1.); vEye = w.xyz; ${mirror ? `w.y = -2. * ${DROP.toFixed(1)} * scale + 2. * modelMatrix[3].y - w.y;` : ''}
        vTint = tint * s * exp(-pow(afar(w.xyz) * .0125, 1.7) * .7);
        vec4 v = viewMatrix * w; v.xy += position.xy * vec2(r, r${mirror ? ' * 2.6' : ''}) * scale; gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `
      uniform vec2 slab; uniform float dim; varying vec2 vP; varying vec3 vTint, vEye; ${HIDES}
      void main() { float r = length(vP); if (r > 1.${mirror ? '' : ' || hides(vEye)'}) discard; float a = pow(1. - r, 2.5) * .5 + exp(-r * r * 60.); gl_FragColor = vec4(vTint * a * dim${mirror ? ' * .6' : ''}, 1.); }`,
  });
}

/** The cars themselves: dark, wet, and lit by whatever they pass. */
function hullMaterial(shared: Shared, mirror: boolean): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: shared, side: mirror ? BackSide : FrontSide,
    vertexShader: `
      attribute vec4 look; uniform float scale; varying vec3 vAt, vEye, vN, vQ; varying vec4 vLook; varying float vFar; ${AFAR}
      void main() { vQ = position; vN = mat3(modelMatrix * instanceMatrix) * normal; vLook = look; ${place(mirror)} }`,
    fragmentShader: `
      varying vec3 vAt, vEye, vN, vQ; varying vec4 vLook; varying float vFar;
      ${AIR}
      void main() {
        ${mirror ? '' : 'if (hides(vEye)) discard;'}
        vec3 n = normalize(vN), light = spill(vAt), c = mix(vec3(.02, .022, .032), vec3(.05, .018, .03), step(.6, vLook.x)) * (.6 + .9 * max(n.y, 0.));
        float glass = step(.19, vQ.y) * step(vQ.y, .4); c = mix(c, vec3(.03, .06, .085), glass);
        c += (vec3(.05, .03, .06) + light * .5) * (.25 + .75 * max(n.y, 0.)) + vec3(.02, .16, .24) * vLook.y * max(-n.y, 0.);
        gl_FragColor = vec4(air(c, vAt, vFar), 1.);${END}
      }`,
  });
}

function streetMaterial(shared: Shared, mirror: boolean): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: shared, transparent: mirror,
    vertexShader: `varying vec3 vAt, vEye; varying float vFar; uniform float scale; ${AFAR} void main() { vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz / scale; vEye = w.xyz; vFar = afar(w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      varying vec3 vAt, vEye; varying float vFar;
      ${AIR} ${DROPS}
      void main() {
        vec2 p = vAt.xz, a = abs(p); float w = max(fwidth(p.x), fwidth(p.y)), half2 = ${(HALF - 2.2).toFixed(1)};
        bool ax = a.x < half2, az = a.y < half2, road = ax || az; float n = n1(p * .35) * .6 + n1(p * 1.3) * .28 + n1(p * 6.) * .12, water = smoothstep(.46, .62, n);
        float tone = (road ? .006 : .024) * (.7 + .6 * n1(p * 9.)); vec3 paint = vec3(0.);
        float x = ax ? p.x : p.y, along = ax ? p.y : p.x;
        if (ax != az) {
          paint += vec3(.6, .36, .1) * (1. - smoothstep(.06, .06 + w, abs(abs(x) - .14)));
          paint += vec3(.3) * (1. - smoothstep(.05, .05 + w, abs(abs(x) - half2 * .5))) * step(.5, fract(along * .22));
          float z = abs(along) - half2; paint += vec3(.36) * step(.7, z) * step(z, 2.4) * step(.5, fract(x * .85)) ;
        } else if (!road) { vec2 t = fract(p * .9) - .5; tone *= 1. - .5 * max(step(abs(t.x), .03), step(abs(t.y), .03)) * seen(w * 3.); }
        vec3 light = spill(vec3(p.x, 0., p.y)); float ring = seen(w * 9.) * drops(p, 1.3, w) * mix(.2, 1., water);
        vec3 c = (tone + paint * .34) * (1. - .5 * water) * (vec3(.4, .32, .5) + light * 8.) + light * (.03 + .16 * water) + vec3(.006, .007, .02) * water + ring * (.02 + light * .5); c *= .8;
        float slope = 1. - normalize(cameraPosition - vEye).y, mirror = (road ? .5 : .3) + .38 * water; mirror *= .75 + .25 * slope;
        gl_FragColor = vec4(air(c, vAt, vFar), ${mirror ? '1. - mirror' : '1.'});${END}
      }`,
  });
}

/** Where each sign is on the baked sheet: [x, y, w, h] in pixels of 2048 x 1280, and the colour it throws. */
const TALL: [number, number, number, number, number][] = [0xff3dbb, 0xffb347, 0xff5a5a, 0x23e6ff, 0x6dff9e, 0x23e6ff, 0x6dff9e, 0xff5a5a, 0xffb347, 0xff3dbb, 0x9fb4ff, 0x9fb4ff, 0xfff27a, 0x23e6ff, 0xff3dbb, 0xff3dbb, 0xffb347]
  .map((c, i) => [(i % 16) * 128, i < 16 ? 0 : 512, 128, 512, c]);
const WIDE: [number, number, number, number, number][] = [0xff5a5a, 0x6dff9e, 0xffb347, 0x23e6ff, 0xff3dbb, 0xffb347, 0x23e6ff, 0xff5ac8].map((c, i) => [(i % 4) * 512, 1024 + (i > 3 ? 128 : 0), 512, 128, c]);
const ADS: [number, number, number, number, number][] = [0xc03dff, 0x23e6ff, 0xff3dbb, 0xffa040].map((c, i) => [128 + i * 256, 512, 256, 512, c]);

export interface City { root: Group; update(dt: number): void; dispose(): void }

export function buildCity(shared: Shared, tier: Tier): City {
  const root = new Group(), random = seeded(1977), rr = (a: number, b: number) => a + (b - a) * random(), far = tier === 'low' ? 90 : 150;
  const boxes: number[][] = [], tower = (x: number, z: number, w: number, d: number, h: number, share: number, foot = 0, level = 1) => boxes.push([x, z, w, d, h, random(), share, foot, level]);
  const lights: { at: [number, number, number]; r: number; tint: Color; move: [number, number, number, number] }[] = [];
  const light = (x: number, y: number, z: number, r: number, tint: number, level: number, move: [number, number, number, number] = [0, 0, 0, 0]) => lights.push({ at: [x, y - DROP, z], r, tint: new Color(tint).multiplyScalar(level), move });

  // Four quarters, each a grid of blocks behind the avenues' walls.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    for (let a = HALF; a < far; a += 13) for (let b = HALF; b < far; b += 13) {
      const near = Math.min(a, b) === HALF, first = a === HALF && b === HALF, off = Math.hypot(a, b);
      if (off > far) continue;
      const parts = near && !first ? 2 : 1;
      const twins: { h: number; boxes: [number, number]; lights: [number, number] }[] = [];
      for (let i = 0; i < parts; i++) for (let j = 0; j < (first ? 1 : 2); j++) {
        const from = [boxes.length, lights.length] as const, w = first ? 11 : parts === 2 && a > HALF ? 5.2 : 10.6, d = first ? 11 : 5.2, x = a + (w === 5.2 ? 2.7 + i * 5.5 : first ? 5.5 : 5.4), z = b + (d === 5.2 ? 2.7 + j * 5.5 : 5.5);
        const h = first ? rr(9, 13.5) : near ? rr(9, 24) + (random() < 0.25 ? 12 : 0) : rr(10, 30) + 26 * random() ** 3 + (random() < 0.08 ? 40 : 0);
        const share = near ? rr(0.16, 0.3) : rr(0.07, 0.22), shift = near ? 0.12 : 0.4, jx = near && a === HALF ? 0 : rr(-shift, shift), jz = near && b === HALF ? 0 : rr(-shift, shift);
        tower(sx * (x + jx), sz * (z + jz), w, d, h, share);
        if (h > 16) { const k = rr(0.5, 0.8), more = h * rr(0.2, 0.5); tower(sx * (x + jx), sz * (z + jz), w * k, d * k, more, share, h); if (random() < 0.5) light(sx * (x + jx), h + more + 0.4, sz * (z + jz), 1.1, 0xff2a2a, 0.9, [0, 0, 0, random() + 0.01]); }
        else for (let n = 0; n < 4; n++) tower(sx * (x + rr(-0.35, 0.35) * w), sz * (z + rr(-0.35, 0.35) * d), rr(0.6, 1.8), rr(0.6, 1.8), rr(0.4, 1.5), 0, h, 0);
        if (near && !first && a === HALF) twins[i * 2 + j] = { h, boxes: [from[0], boxes.length], lights: [from[1], lights.length] };
      }
      // Along these walls two were drawn for every plot. Only the taller is built: two fronts in one plane would flicker.
      if (twins.length) for (const t of [0, 1].map((j) => (twins[j]!.h < twins[j + 2]!.h ? twins[j]! : twins[j + 2]!)).sort((p, q) => q.boxes[0] - p.boxes[0])) { boxes.splice(t.boxes[0], t.boxes[1] - t.boxes[0]); lights.splice(t.lights[0], t.lights[1] - t.lights[0]); }
    }
  }
  // The great ziggurat at the end of the avenue, lit on every floor.
  for (let i = 0; i < 7; i++) tower(-34, -190, 86 - i * 11, 86 - i * 11, 9, 0.5, i * 9);
  light(-34, 66, -190, 34, 0xffc68a, 0.5);

  const cube = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), m4 = new Matrix4(), look = new Float32Array(boxes.length * 4);
  cube.setIndex([...cube.index!.array].filter((_, i) => i < 18 || i >= 24));
  cube.setAttribute('look', new InstancedBufferAttribute(look, 4));
  boxes.forEach((b, i) => look.set([b[5]!, b[6]!, 0, b[8]!], i * 4));

  // Neon: blades that stand out from the avenues' walls and read from both ends, boards flat on them, and screens on the corners. Each is a box with its picture in front and behind, and its dark rim round the sides.
  const signs: { at: Vector3; turn: number; w: number; h: number; cell: [number, number, number, number, number]; level: number; screen: boolean }[] = [];
  const pools: [number, number, number, number, number][] = [];
  const hang = (at: [number, number, number], turn: number, w: number, h: number, cell: [number, number, number, number, number], level = 1.15, screen = false) => {
    signs.push({ at: new Vector3(at[0], at[1] - DROP, at[2]), turn, w, h, cell, level, screen });
    pools.push([at[0], at[2], 2.4 + w + h * 0.22, cell[4], screen ? 0.5 : 0.62]);
  };
  const pick = <T>(list: readonly T[], i: number): T => list[i % list.length]!;
  let nTall = 0, nWide = 0, nAd = 0;
  for (const axis of [0, 1]) for (const end of [-1, 1]) for (const side of [-1, 1]) {
    let row = 0;
    for (let s = HALF + 2; s < 74; s += rr(4, 7)) {
      const hero = random() < 0.24, w = hero ? rr(2.4, 3) : rr(1.35, 2), h = w * 4, y = Math.max(h / 2 + 1.6, rr(4, hero ? 13 : 11)), out = side * (HALF - w / 2 - 0.25), at = end * s;
      const cell = pick(TALL, nTall++ * 5 + 3);
      hang(axis ? [at, y, out] : [out, y, at], axis ? Math.PI / 2 : 0, w, h, cell, hero ? 1.3 : 1.1);
      pools.push(pools[pools.length - 1]!);
      if (random() < 0.55) {
        // Neighbours may overlap, so every other one hangs a little further out.
        const ww = rr(3.4, 5), to = side * (HALF - 0.08 - (++row % 2) * 0.14), a2 = end * (s + rr(1, 3));
        hang(axis ? [a2, rr(2, 7), to] : [to, rr(2, 7), a2], axis ? (side > 0 ? Math.PI : 0) : (side > 0 ? -Math.PI / 2 : Math.PI / 2), ww, ww / 4, pick(WIDE, nWide++ * 3 + 1), 1);
      }
    }
    // Screens on the corner buildings, turned to the crossing.
    const flat = side * (HALF - 0.36), at = end * (HALF + 6.2);
    hang(axis ? [at, 7, flat] : [flat, 7, at], axis ? (side > 0 ? Math.PI : 0) : (side > 0 ? -Math.PI / 2 : Math.PI / 2), 5.2, 10.4, pick(ADS, nAd++), 0.95, true);
  }

  // Street lamps, and people under lit umbrellas.
  for (const axis of [0, 1]) for (const side of [-1, 1]) for (let s = -70; s <= 70; s += 7) if (Math.abs(s) > HALF - 1) {
    const out = side * (HALF - 2.3), at: [number, number] = axis ? [s, out] : [out, s];
    light(at[0], 3.4, at[1], 1.5, 0xff9a48, 0.75);
    pools.push([at[0], at[1], 3.2, 0xff8a3a, 0.4]);
    for (let i = 0; i < 2; i++) { const p = s + rr(-3, 3), o = side * (HALF - rr(0.5, 1.7)); light(axis ? p : o, 1, axis ? o : p, 0.32, [0x7ff2ff, 0xff7fd6, 0xffd9a0, 0x9dffb8][Math.floor(random() * 4)]!, 0.8, [axis ? 1 : 2, rr(-0.4, 0.4), 70, 0]); }
  }

  shared.pools.value = painted(1024, 1024, (g, n) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, n, n);
    g.globalCompositeOperation = 'lighter';
    for (const [x, z, r, tint, level] of pools) {
      const u = (x / REACH * 0.5 + 0.5) * n, v = (z / REACH * 0.5 + 0.5) * n, q = (r / REACH) * 0.5 * n, f = g.createRadialGradient(u, v, 0, u, v, q), c = new Color(tint).getStyle().slice(4, -1);
      for (const [s, a] of [[0, 1], [0.25, 0.5], [0.6, 0.12], [1, 0]] as const) f.addColorStop(s, `rgba(${c},${a * level * 0.7})`);
      g.fillStyle = f; g.fillRect(u - q, v - q, 2 * q, 2 * q);
    }
  }, { anisotropy: 1 });

  const panel = new BoxGeometry(1, 1, THICK), cells = new Float32Array(signs.length * 4), looks = new Float32Array(signs.length * 4);
  signs.forEach((s, i) => { cells.set([s.cell[0] / 2048, 1 - (s.cell[1] + s.cell[3]) / 1280, s.cell[2] / 2048, s.cell[3] / 1280], i * 4); looks.set([random(), +(random() < 0.09), s.level, +s.screen], i * 4); });
  for (let i = 0; i < 16; i++) panel.attributes.uv!.setXY(i, 0.004, 0.5);
  panel.setAttribute('cell', new InstancedBufferAttribute(cells, 4)).setAttribute('look', new InstancedBufferAttribute(looks, 4));
  const spot = new PlaneGeometry(2, 2);
  spot.setAttribute('tint', new InstancedBufferAttribute(new Float32Array(lights.flatMap((l) => l.tint.toArray())), 3)).setAttribute('move', new InstancedBufferAttribute(new Float32Array(lights.flatMap((l) => l.move)), 4));

  const mats: Material[] = [], turn = new Quaternion(), e = new Euler(), size = new Vector3();
  for (const mirror of tier === 'low' ? [false] : [false, true]) {
    const make = (geometry: BoxGeometry | PlaneGeometry, material: ShaderMaterial, count: number, order: number, set: (o: InstancedMesh, i: number) => void) => {
      const o = new InstancedMesh(geometry, material, count);
      for (let i = 0; i < count; i++) set(o, i);
      o.frustumCulled = false; o.renderOrder = order;
      mats.push(material); root.add(o);
    };
    make(cube, towerMaterial(shared, mirror), boxes.length, mirror ? -8 : -10, (o, i) => { const [x, z, w, d, h, , , foot] = boxes[i]!; o.setMatrixAt(i, m4.makeScale(w!, h!, d!).setPosition(x!, foot! - DROP, z!)); });
    make(panel, signMaterial(shared, mirror), signs.length, mirror ? -8 : -10, (o, i) => { const s = signs[i]!; o.setMatrixAt(i, m4.compose(s.at, turn.setFromEuler(e.set(0, s.turn, 0)), size.set(s.w, s.h, 1))); });
    make(spot, lightMaterial(shared, mirror), lights.length, mirror ? -7 : -5, (o, i) => { const l = lights[i]!; o.setMatrixAt(i, m4.makeScale(l.r, l.r, l.r).setPosition(...l.at)); });
  }
  const both = tier === 'low' ? [false] : [false, true], glows = both.map((m) => lightMaterial(shared, m)), hulls = both.map((m) => hullMaterial(shared, m));
  const traffic = buildTraffic(DROP, glows, hulls, tier === 'low');
  mats.push(...glows, ...hulls);
  root.add(...traffic.meshes);
  const street = new Mesh(new PlaneGeometry(520, 520).rotateX(-Math.PI / 2), streetMaterial(shared, tier !== 'low'));
  street.position.y = -DROP;
  street.renderOrder = -6;
  mats.push(street.material);
  root.add(street);
  return { root, update: traffic.update, dispose() { root.traverse((o) => { const m = o as InstancedMesh; m.geometry?.dispose(); if (m.isInstancedMesh) m.dispose(); }); mats.forEach((m) => m.dispose()); shared.pools.value?.dispose(); } };
}
