/** The city round the board: blocks to the haze, their streets, trees, lamps and traffic. A handful of draws for all of it. */
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Points, ShaderMaterial, Vector3, type IUniform, type Material } from 'three';
import { seeded } from '../../scene/kit';
import type { Layout } from '../../scene/layout';
import type { Tier } from '../../scene/world';
import { Traffic, travelling, type Clock } from './life';
import { Mason, PLAN_GLSL, masonry, type Hour } from './massing';
import type { Steps } from '../../scene/pace';
import { CLOTHES, PAINTS, SKIN, car, lamp, person, pick, range, tree } from './props';

/** Ground outside, a kerb below the board; pavements stand a little above it. */
export const GROUND = -0.06;
const WALK = -0.036, PITCH = 2.92, STREET = 0.4;
const STOREY = 0.2175;
/** How far from the board things still cast shadows. */
const SHADED = 4.5;

const STYLES = [
  { high: [1.5, 6], bay: 0.145, walls: ['#a9b2b8', '#8f9ba4', '#bcc3c5'], glass: ['#52667a', '#48606e', '#5c7480'], home: 0 },
  { high: [1, 4.5], bay: 0.174, walls: ['#dcd8cf', '#cfc4b2', '#c2a68c', '#b99a84', '#e4e1da', '#a8a49c'], glass: ['#3c4a55', '#34414b'], home: 1 },
  { high: [1.2, 4], bay: 0.145, walls: ['#d3d6d6', '#c4c9cc', '#dcd6c8', '#b7c0c4'], glass: ['#2f3e4a', '#364855'], home: 1 },
  { high: [0.8, 3], bay: 0.29, walls: ['#aeaaa2', '#9c9a94', '#b8b2a6'], glass: ['#262d33', '#2c343b'], home: 0 },
] as const;

export interface Sight { focus: IUniform<Vector3>; lens: IUniform<number>; reach: IUniform<number> }

/** The facades of the whole city: drawn by the shader from storeys and bays, so they stay crisp near and calm far away. */
function facades(hour: Hour, sight: Sight): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, hour, sight);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 win; attribute vec3 surf; flat varying vec4 vWin; flat varying vec3 vSurf; varying vec2 vCell; varying vec3 vAt; varying float vFar;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vWin = win; vSurf = surf; vCell = uv; vAt = (modelMatrix * vec4(transformed, 1.)).xyz; vFar = -mvPosition.z;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float night, lens, reach; uniform vec3 focus;
        flat varying vec4 vWin; flat varying vec3 vSurf; varying vec2 vCell; varying vec3 vAt; varying float vFar;
        ${PLAN_GLSL}
        // The share of a pixel's width that falls on the stretch a..b of a pattern repeating every 1.
        float stripe(float x, float a, float b, float w) {
          float lo = x - w * .5, hi = x + w * .5;
          return (floor(hi) * (b - a) + clamp(fract(hi) - a, 0., b - a) - floor(lo) * (b - a) - clamp(fract(lo) - a, 0., b - a)) / w;
        }
        float dither(vec2 p) { vec2 q = floor(mod(p, 4.)); return fract(dot(q, vec2(.25, .5)) + floor(q.y * .5) * .375 + .06); }
        vec3 glassOf(float k) { return k < .5 ? vec3(.15, .22, .3) : k < 1.5 ? vec3(.075, .105, .135) : k < 2.5 ? vec3(.07, .11, .15) : vec3(.045, .055, .066); }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (vAt.y > .02) {
          // Houses between the eye and the board give way, and so does one the eye is about to enter.
          vec3 seg = focus - cameraPosition; float far = length(seg); vec3 dir = seg / far; float t = dot(vAt - cameraPosition, dir), edge = 0.;
          if (t > 0. && t < far - 1.5) { float r = (1.5 + .06 * t) * lens; edge = 1. - smoothstep(r - .5, r + .01, length(vAt - cameraPosition - dir * t)); }
          edge = max(edge, 1. - smoothstep(2.2, 3.6, vFar));
          if (dither(gl_FragCoord.xy) < edge) discard;
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float glazed = 0., style = vWin.x; vec2 span = max(fwidth(vCell), 1e-4); float shop = 0.;
        if (style > -.5) {
          vec4 r = style < .5 ? vec4(.05, .27, .95, .97) : style < 1.5 ? vec4(.22, .24, .78, .82) : style < 2.5 ? vec4(.0, .3, 1., .8) : vec4(.12, .32, .88, .74);
          shop = style > 2.5 ? 0. : step(vCell.y, 1.);
          if (shop > .5) r = vec4(.06, .06, .94, .84);
          float across = shop > .5 ? stripe(vCell.x * .5, r.x, r.z, span.x * .5) : stripe(vCell.x, r.x, r.z, span.x);
          glazed = across * stripe(vCell.y, r.y, r.w, span.y);
          float near = 1. - smoothstep(.12, .45, max(span.x, span.y));
          vec2 f = fract(vCell); float top = smoothstep(r.w - .17, r.w - .03, f.y) * near;
          if (style > 1.5 && style < 2.5) glazed *= 1. - (1. - stripe(vCell.x * 2., .05, .95, span.x * 2.)) * .8;
          vec3 pane = glassOf(style) * (1. - .55 * top) * (.8 + .4 * hp(floor(vCell.x) + vSurf.z, floor(vCell.y)));
          // A sill's light edge, a lintel's shadow, spandrels a shade off.
          float sill = (stripe(vCell.y, r.y - .06, r.y, span.y) + stripe(vCell.y, r.w, r.w + .05, span.y) * -1.) * near;
          diffuseColor.rgb *= 1. + .12 * sill;
          if (style > 1.5 && style < 2.5) diffuseColor.rgb *= .9 + .16 * hp(floor(vCell.x / 2.) + vSurf.z, floor(vCell.y) + 3.);
          diffuseColor.rgb = mix(diffuseColor.rgb, pane, glazed);
          diffuseColor.rgb *= mix(.62, 1., smoothstep(-.05, .7, vAt.y));
        }
        diffuseColor.rgb *= mix(1., .55, night);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .1, glazed);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = .7 * glazed;')
      .replace('#include <emissivemap_fragment>', `
        if (night > .001 && style > -.5) {
          float home = vSurf.y, near = 1. - smoothstep(.3, .8, max(span.x, span.y));
          vec3 lit = shop > .5 ? officeLight(hp(vSurf.z, 5.)) * .5 * step(hp(vSurf.z, floor(vCell.x * .125) + 11.), .45) * step(asleep * .7, hp(vSurf.z, 12.))
            : mix(windowPlanMean(vSurf.z, home, .72, 0.), windowPlan(vSurf.z, floor(vCell.x), floor(vCell.y), vWin.y, vWin.z, home, .72, 0.), near);
          // Lights are dimmer the farther they are from the one looking.
          totalEmissiveRadiance += lit * glazed * night * 1.5 * clamp(pow((reach + 1.) / vFar, 2.2), .12, 1.);
        }`);
  };
  m.customProgramCacheKey = () => 'ciudad-facades';
  return m;
}

/** Soft round lights: lamp heads and beacons, one draw. */
export function glows(at: readonly (readonly [x: number, y: number, z: number, size: number, color: string])[], night: IUniform<number>): Points<BufferGeometry, ShaderMaterial> {
  const g = new BufferGeometry(), c = new Color();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at.flatMap((p) => [p[0], p[1], p[2]])), 3));
  g.setAttribute('glow', new BufferAttribute(new Float32Array(at.flatMap((p) => { c.set(p[4]); return [c.r, c.g, c.b, p[3]]; })), 4));
  const m = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { night },
    vertexShader: `attribute vec4 glow; varying vec3 vC; uniform float night;
      void main() { vec4 p = modelViewMatrix * vec4(position, 1.); vC = glow.rgb * night; gl_Position = projectionMatrix * p; gl_PointSize = night > .01 ? glow.w * projectionMatrix[1][1] * 900. / -p.z : 0.; }`,
    fragmentShader: `varying vec3 vC; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * (pow(max(0., 1. - d), 3.) * .28 + smoothstep(.13, .04, d) * .8), 1.);
      #include <colorspace_fragment>
    }`,
  });
  const p = new Points(g, m);
  p.renderOrder = 4;
  p.frustumCulled = false;
  return p;
}

/** Pools of lamplight on the ground, one draw. */
export function pools(at: readonly (readonly [x: number, y: number, z: number, r: number])[], night: IUniform<number>): Mesh<BufferGeometry, ShaderMaterial> {
  const b = new Mason();
  for (const [x, y, z, r] of at) b.quad([x - r, y, z + r], [x + r, y, z + r], [x + r, y, z - r], [x - r, y, z - r], '#ffffff');
  const m = new Mesh(b.geometry(), new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { night }, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float night; varying vec2 vUv;
      void main() { float d = length(vUv - .5) * 2., k = max(0., 1. - d); gl_FragColor = vec4(vec3(.62, .36, .13) * night * (k * k * .16 + pow(k, 5.) * .16), 1.);
        #include <colorspace_fragment>
      }`,
  }));
  m.renderOrder = 1;
  return m;
}

const at = new Matrix4(), turn = new Matrix4();

export interface City { root: Group; dispose(): void }

export function* buildCity(layout: Layout, tier: Tier, hour: Hour, sight: Sight, traffic: Material, dusty: Material): Steps<City> {
  const root = new Group(), random = seeded(2651 + layout.rows * 31 + layout.cols), EX = layout.slabX / 2, EZ = layout.slabZ / 2;
  const reach = tier === 'low' ? 26 : tier === 'mid' ? 36 : 46, busy = tier === 'low' ? 13 : 20;
  const flat = new Mason(), rows = [new Mason(), new Mason()] as const, trees: [number, number, number][] = [], lamps: [number, number, number][] = [];

  let walls: Mason = rows[0];

  /** Middles of the streets one way, out to the edge of the city; the ones that would cross the board stop at it. */
  const lines = (half: number) => {
    const first = half + 0.34, n = Math.max(2, Math.round((2 * first) / 3)), out: { at: number; through: boolean }[] = [];
    for (let i = 0; i <= n; i++) out.push({ at: -first + (2 * first * i) / n, through: i === 0 || i === n });
    for (let p = first + PITCH; p < reach; p += PITCH) out.push({ at: p, through: true }, { at: -p, through: true });
    return out.sort((a, b) => a.at - b.at);
  };
  const xs = lines(EX), zs = lines(EZ), W = STREET / 2;

  // The ground: one ring of asphalt that leaves the board free, out into the haze.
  const far = 170;
  for (const [x0, z0, x1, z1] of [[-far, EZ, far, far], [-far, -far, far, -EZ], [-far, -EZ, -EX, EZ], [EX, -EZ, far, EZ]] as const) flat.quad([x0, GROUND, z1], [x1, GROUND, z1], [x1, GROUND, z0], [x0, GROUND, z0], '#383c44');

  const outside = (x: number, z: number) => Math.max(Math.abs(x) - EX, Math.abs(z) - EZ);
  const mark = (x0: number, z0: number, x1: number, z1: number, color = '#cfc8b8') => flat.quad([x0, GROUND + 0.004, z1], [x1, GROUND + 0.004, z1], [x1, GROUND + 0.004, z0], [x0, GROUND + 0.004, z0], color);
  const inBoard = (v: number, half: number) => Math.abs(v) < half + 0.3;

  // Centre lines, and zebras at the corners near enough to see.
  for (const [ls, cross, half, alongX] of [[zs, xs, EX, true], [xs, zs, EZ, false]] as const) for (const l of ls) {
    if (Math.abs(l.at) > busy + 4) continue;
    for (let a = -busy - 4; a < busy + 4; a += 0.26) {
      if (cross.some((c) => Math.abs(c.at - a - 0.07) < W + 0.16) || (!l.through && inBoard(a, half))) continue;
      if (alongX) mark(a, l.at - 0.006, a + 0.14, l.at + 0.006); else mark(l.at - 0.006, a, l.at + 0.006, a + 0.14);
    }
  }
  const board = (x: number, z: number) => Math.abs(x) < EX && Math.abs(z) < EZ;
  for (const x of xs) for (const z of zs) {
    if (outside(x.at, z.at) > 9 || board(x.at, z.at)) continue;
    for (const s of [-1, 1]) for (let k = -W + 0.035; k < W - 0.02; k += 0.062) {
      const d0 = s * (W + 0.03), d1 = s * (W + 0.13), lo = Math.min(d0, d1), hi = Math.max(d0, d1);
      if (!board(x.at, z.at + d1) && (x.through || !inBoard(z.at + d1, EZ))) mark(x.at + k, z.at + lo, x.at + k + 0.032, z.at + hi);
      if (!board(x.at + d1, z.at) && (z.through || !inBoard(x.at + d1, EX))) mark(x.at + lo, z.at + k, x.at + hi, z.at + k + 0.032);
    }
    if (outside(x.at, z.at) < 9) for (const [sx, sz] of [[1, 1], [-1, -1]] as const) if (!board(x.at + sx * (W + 0.05), z.at + sz * (W + 0.05))) lamps.push([x.at + sx * (W + 0.05), z.at + sz * (W + 0.05), Math.atan2(sz, -sx)]);
  }

  yield;

  // ------------------------------------------------------------- the blocks
  const box = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, s: number, color: string, seed: number, home: number) => {
    const bay = STYLES[s]!.bay, f0 = y0 / STOREY, f1 = y1 / STOREY;
    walls.seed = seed; walls.glow = home; walls.glass = 0;
    for (const [face, len] of [[0, x1 - x0], [1, z1 - z0], [2, x1 - x0], [3, z1 - z0]] as const) {
      const n = Math.max(1, Math.round(len / bay)), uv = [face * 40, f0, face * 40 + n, f1] as const;
      walls.win = [s, face, n, 0];
      if (face === 0) walls.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color, uv);
      else if (face === 1) walls.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], color, uv);
      else if (face === 2) walls.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], color, uv);
      else walls.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color, uv);
    }
    walls.win = [-1, 0, 0, 0];
  };
  /** `on`: where a tower stands on it. */
  const roof = (x0: number, z0: number, x1: number, z1: number, y: number, color: string, tint: string, fine: boolean, on?: readonly [x0: number, z0: number, x1: number, z1: number]) => {
    if (!fine) { walls.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], color); return; }
    const t = 0.03, h = 0.05;
    for (const [a, b, c, d] of [[x0, z0, x1, z0 + t], [x0, z1 - t, x1, z1], [x0, z0 + t, x0 + t, z1 - t], [x1 - t, z0 + t, x1, z1 - t]] as const) walls.box(a, y, b, c, y + h, d, color);
    walls.quad([x0 + t, y, z1 - t], [x1 - t, y, z1 - t], [x1 - t, y, z0 + t], [x0 + t, y, z0 + t], tint);
    const w = x1 - x0, d = z1 - z0;
    if (w < 0.35 || d < 0.35) return;
    if (random() < 0.12) {
      // A garden up there.
      walls.box(x0 + 0.08, y, z0 + 0.08, x1 - 0.08, y + 0.012, z1 - 0.08, '#76915a', 'Y');
      return;
    }
    const cx = x0 + w * range(random, 0.35, 0.65), cz = z0 + d * range(random, 0.35, 0.65), rw = Math.min(0.4, w * 0.2), rd = Math.min(0.32, d * 0.18), hh = range(random, 0.1, 0.17);
    walls.box(cx - rw, y, cz - rd, cx + rw, y + hh, cz + rd, color, 'xXYzZ');
    const units = Math.min(7, 1 + Math.floor(w * d * 2.4)), there: (readonly [x: number, z: number, w: number, d: number])[] = [[cx, cz, rw, rd]];
    for (let i = 0; i < units; i++) {
      const ux = x0 + 0.1 + random() * (w - 0.2), uz = z0 + 0.1 + random() * (d - 0.2), s = range(random, 0.03, 0.07), paint = random() < 0.5 ? '#d6d6d2' : '#9ea2a4';
      // They're all of one height: where two would overlap, their tops would be in one place.
      if (there.some((o) => Math.abs(o[0] - ux) < o[2] + s + 0.01 && Math.abs(o[1] - uz) < o[3] + s * 0.7 + 0.01)) continue;
      // Nor with a side in the tower's wall.
      if (on && ux + s > on[0] - 0.01 && ux - s < on[2] + 0.01 && uz + s * 0.7 > on[1] - 0.01 && uz - s * 0.7 < on[3] + 0.01) continue;
      there.push([ux, uz, s, s * 0.7]);
      walls.box(ux - s, y, uz - s * 0.7, ux + s, y + 0.045, uz + s * 0.7, paint, 'xXYzZ');
    }
    if (random() < 0.25) for (let i = 0; i < 4; i++) { const px = x0 + 0.1 + i * 0.1; if (px + 0.08 > x1) continue; const sun = [[px, y + 0.012, z1 - 0.1], [px + 0.075, y + 0.012, z1 - 0.1], [px + 0.075, y + 0.05, z1 - 0.2], [px, y + 0.05, z1 - 0.2]] as const; walls.quad(...sun, '#1d2b3f'); walls.quad(sun[1], sun[0], sun[3], sun[2], '#8d9094'); }
  };
  const ROOFS = ['#b9b6ae', '#a3a29d', '#c9c5ba', '#8f8f8d', '#b0a795'];
  const building = (x0: number, z0: number, x1: number, z1: number, out: number, near: boolean) => {
    const s = near ? pick([1, 2, 3], random) : pick([0, 0, 1, 1, 2, 2, 3], random), style = STYLES[s]!, color = pick(style.walls, random), tint = pick(ROOFS, random), seed = Math.floor(random() * 4000) + 1000;
    let h = near ? range(random, 0.55, 1.05) : range(random, style.high[0], style.high[1]) * (out < 14 ? 0.62 : out > 24 ? range(random, 1, 1.4) : 0.95);
    // The first rows step up from the board, so there is always sky and light over it.
    h = Math.min(h, 0.8 + out * 0.42);
    h = Math.max(3, Math.round(h / STOREY)) * STOREY;
    const fine = out < (tier === 'high' ? 12 : 9), w = x1 - x0, d = z1 - z0, form = random();
    if (h > 1.5 && w > 0.9 && d > 0.9 && form < 0.4) {
      const low = Math.max(2, Math.round((h * 0.3) / STOREY)) * STOREY, i = Math.min(w, d) * 0.14;
      box(x0, z0, x1, z1, WALK, low, s, color, seed, style.home); roof(x0, z0, x1, z1, low, color, tint, fine, [x0 + i, z0 + i, x1 - i, z1 - i]);
      box(x0 + i, z0 + i, x1 - i, z1 - i, low, h, s, color, seed, style.home); roof(x0 + i, z0 + i, x1 - i, z1 - i, h, color, tint, fine);
    } else if (w > 1.3 && d > 1.3 && form < 0.65) {
      // An L round a yard.
      const a = 0.62 + 0.1 * random(), low = Math.max(2, Math.round((h * 0.72) / STOREY)) * STOREY, wx = x0 + w * (1 - a), wz = z0 + d * a;
      box(x0, z0, wx, z1, WALK, low, s, color, seed, style.home); roof(x0, z0, wx, z1, low, color, tint, fine);
      box(wx, z0, x1, wz * 0.5 + z0 * 0.5, WALK, h, s, color, seed + 1, style.home); roof(wx, z0, x1, wz * 0.5 + z0 * 0.5, h, color, tint, fine);
      if (fine) for (let i = 0; i < 3; i++) trees.push([range(random, wx + 0.15, x1 - 0.1), range(random, (wz + z0) * 0.5 + 0.15, z1 - 0.1), 1.8]);
    } else { box(x0, z0, x1, z1, WALK, h, s, color, seed, style.home); roof(x0, z0, x1, z1, h, color, tint, fine); }
  };

  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) {
    const x0 = xs[i]!.at + W, x1 = xs[i + 1]!.at - W, z0 = zs[j]!.at + W, z1 = zs[j + 1]!.at - W, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (board(cx, cz)) continue;
    yield;
    const out = Math.max(0, Math.max(Math.abs(cx) - EX - (x1 - x0) / 2, Math.abs(cz) - EZ - (z1 - z0) / 2));
    if (Math.hypot(cx, cz) > reach + 4) continue;
    if (out < 24) flat.box(x0, GROUND, z0, x1, WALK, z1, '#aaa69d', out < 12 ? 'xXYzZ' : 'Y');
    const near = out < 2.2;
    walls = rows[out < SHADED ? 0 : 1];
    if (random() < (near ? 0.62 : 0.14)) { open(x0, z0, x1, z1, out); continue; }
    // One to three houses share a block, cut along its longer side.
    const n = 1 + Math.floor(random() * (near ? 2 : 3)), longX = x1 - x0 >= z1 - z0, g = 0.13;
    let a = 0;
    for (let k = 0; k < n; k++) {
      const b = k === n - 1 ? 1 : a + (1 / n) * range(random, 0.75, 1.2), gap = k ? 0.03 : 0;
      if (longX) building(x0 + g + (x1 - x0 - 2 * g) * a + gap, z0 + g, x0 + g + (x1 - x0 - 2 * g) * Math.min(1, b), z1 - g, out, near);
      else building(x0 + g, z0 + g + (z1 - z0 - 2 * g) * a + gap, x1 - g, z0 + g + (z1 - z0 - 2 * g) * Math.min(1, b), out, near);
      a = b;
    }
    // Trees along its kerbs.
    if (out < 14) for (let t = 0.35; t < x1 - x0 - 0.2; t += 0.74) for (const z of [z0 + 0.06, z1 - 0.06]) if (random() < 0.5) trees.push([x0 + t, z, range(random, 1.2, 1.7)]);
    if (out < 14) for (let t = 0.35; t < z1 - z0 - 0.2; t += 0.74) for (const x of [x0 + 0.06, x1 - 0.06]) if (random() < 0.5) trees.push([x, z0 + t, range(random, 1.2, 1.7)]);
  }

  /** A block left open: park, plaza or parking. */
  function open(x0: number, z0: number, x1: number, z1: number, out: number): void {
    const g = 0.12, a0 = x0 + g, b0 = z0 + g, a1 = x1 - g, b1 = z1 - g, w = a1 - a0, d = b1 - b0, y = WALK + 0.004, kind = random(), P = '#cfc4ab';
    const top = (ax: number, az: number, bx: number, bz: number, c: string, h: number) => flat.quad([ax, h, bz], [bx, h, bz], [bx, h, az], [ax, h, az], c);
    const strip = (ax: number, az: number, bx: number, bz: number, wide: number, c: string, h: number) => {
      const len = Math.hypot(bx - ax, bz - az), nx = (-(bz - az) / len) * wide * 0.5, nz = ((bx - ax) / len) * wide * 0.5;
      flat.quad([ax + nx, h, az + nz], [bx + nx, h, bz + nz], [bx - nx, h, bz - nz], [ax - nx, h, az - nz], c);
    };
    if (kind < 0.76 || out > 6) {
      top(a0, b0, a1, b1, '#839c64', y);
      for (let i = 0; i < 12; i += 2) top(a0 + (w * i) / 12, b0, a0 + (w * (i + 1)) / 12, b1, '#8ca56c', y + 0.002);
      const cx = a0 + w * range(random, 0.36, 0.64), cz = b0 + d * range(random, 0.36, 0.64), pond = random() < 0.6, r = Math.min(w, d) * 0.17;
      for (const [px, pz] of [[a0, b0], [a1, b0], [a1, b1], [a0, b1]] as const) strip(px, pz, cx, cz, 0.075, P, y + 0.004);
      flat.drum(cx, y, cz, r + 0.09, r + 0.09, 0.006, P, 22);
      if (pond) { flat.drum(cx, y, cz, r, r, 0.0085, '#64869a', 22); } else { flat.drum(cx, y, cz, r * 0.8, r * 0.8, 0.0085, '#8ca56c', 24); flat.drum(cx, y, cz, r * 0.3, r * 0.26, 0.05, '#c9bfa8', 16); }
      const n = Math.round(w * d * (tier === 'low' ? 1.3 : 2.4));
      for (let i = 0; i < n; i++) {
        const tx = range(random, a0 + 0.08, a1 - 0.08), tz = range(random, b0 + 0.08, b1 - 0.08), u = (tx - cx) * (tz < cz ? -1 : 1), k = (tz - cz);
        if (Math.hypot(tx - cx, tz - cz) < r + 0.16 || Math.abs(Math.abs(u) / w - Math.abs(k) / d) < 0.05) continue;
        trees.push([tx, tz, range(random, 1.7, 2.9)]);
      }
      if (out < 5) for (let i = 0; i < 6; i++) { const a = random() * 6.28; person(flat, cx + Math.sin(a) * (r + 0.05), cz + Math.cos(a) * (r + 0.05), pick(SKIN, random), pick(CLOTHES, random), y + 0.002); }
    } else if (kind < 0.92) {
      top(a0, b0, a1, b1, '#cbbfa8', y);
      for (let i = 1; i < 8; i++) { strip(a0 + (w * i) / 8, b0, a0 + (w * i) / 8, b1, 0.012, '#b3a78e', y + 0.002); strip(a0, b0 + (d * i) / 8, a1, b0 + (d * i) / 8, 0.012, '#b3a78e', y + 0.002); }
      const cx = (a0 + a1) / 2, cz = (b0 + b1) / 2;
      flat.drum(cx, y, cz, 0.42, 0.42, 0.02, '#b7a98d', 36); flat.drum(cx, y, cz, 0.38, 0.38, 0.0235, '#64869a', 36); flat.drum(cx, y, cz, 0.05, 0.03, 0.12, '#d9d2c2', 10);
      for (let i = 0; i < 12; i++) { const px = i < 6 ? a0 + 0.18 : a1 - 0.18, pz = b0 + 0.2 + ((i % 6) * (d - 0.4)) / 5; flat.box(px - 0.05, y, pz - 0.05, px + 0.05, y + 0.03, pz + 0.05, '#a2967f'); trees.push([px, pz, 1.5]); }
      for (let i = 0; i < 16; i++) person(flat, range(random, a0 + 0.1, a1 - 0.1), range(random, b0 + 0.1, b1 - 0.1), pick(SKIN, random), pick(CLOTHES, random), y);
    } else {
      top(a0, b0, a1, b1, '#4a4b50', y);
      const n = Math.floor(w / 0.1);
      const aisles = Math.max(1, Math.floor((d - 0.24) / 0.62));
      for (let r = 1; r <= aisles; r++) {
        const z = b0 + 0.13 + ((d - 0.26) * r) / aisles;
        if (r < aisles) { flat.box(a0 + 0.12, y, z - 0.02, a1 - 0.12, y + 0.012, z + 0.02, '#8ca56c', 'xXYzZ'); for (let i = 0; i < 4; i++) trees.push([a0 + w * (0.14 + 0.24 * i), z, 1.6]); }
      }
      for (const z of Array.from({ length: aisles }, (_, r) => b0 + 0.13 + ((d - 0.26) * r) / aisles).flatMap((v) => [v + (v > b0 + 0.14 ? 0.03 : -0.11), v + (d - 0.26) / aisles - (v + (d - 0.26) / aisles > b1 - 0.14 ? 0.11 : 0.25)])) for (let i = 0; i <= n; i++) {
        top(a0 + (w * i) / n - 0.003, z, a0 + (w * i) / n + 0.003, z + 0.22, '#d8d3c6', y + 0.003);
        if (i < n && random() < 0.5) { const c = new Mason(); car(c); at.makeTranslation(a0 + (w * (i + 0.5)) / n, y, z + 0.11).multiply(turn.makeRotationY(random() < 0.5 ? Math.PI / 2 : -Math.PI / 2)); parked(c, pick(PAINTS, random)); }
      }
    }
  }
  /** Bakes one car into the ground's geometry, in its own paint. */
  function parked(c: Mason, paint: string): void {
    const g = c.geometry(), col = g.getAttribute('color'), own = flat.paint(paint), out = new Color();
    let i = 0;
    flat.solid(g, at, () => { const k = i++; return col.getX(k) > 0.9 && col.getZ(k) > 0.9 ? own : out.fromBufferAttribute(col, k); });
    g.dispose();
  }

  // ------------------------------------------------------------- the meshes
  const facade = facades(hour, sight), stone = dusty;
  const ground = new Mesh(flat.geometry(), stone);
  ground.receiveShadow = true;
  root.add(ground);
  for (const [i, r] of rows.entries()) { yield; const m = new Mesh(r.geometry(), facade); m.castShadow = i === 0; m.receiveShadow = true; root.add(m); }

  // Only what can throw a shadow on the board or beside it casts one; trees farther off are drawn more simply.
  const tint = new Color(), green = seeded(9), close = trees.filter(([x, z]) => outside(x, z) < SHADED), rest = trees.filter(([x, z]) => { const o = outside(x, z); return o >= SHADED && o < 15; });
  for (const [set, detail] of [[close, 1], [rest, 0]] as const) for (let f = 0; f < 3; f++) {
    const mine = set.filter((_, i) => i % 3 === f);
    if (!mine.length) continue;
    yield;
    const b = new Mason();
    tree(b, 0, 0, 1, seeded(12 + f * 5), { plain: true, detail });
    const m = new InstancedMesh(b.geometry(), stone, mine.length);
    mine.forEach(([x, z, k], i) => {
      m.setMatrixAt(i, at.makeRotationY(green() * 6.28).setPosition(x, WALK, z).multiply(turn.makeScale(k, k * (0.9 + 0.25 * green()), k)));
      const r = green();
      m.setColorAt(i, tint.set(r < 0.05 ? '#c98a3c' : r < 0.09 ? '#e0b3b8' : pick(['#5f7e4a', '#6a8a52', '#567446', '#728e58', '#4e6a3e'], green)));
    });
    m.castShadow = detail > 0;
    m.receiveShadow = true;
    m.frustumCulled = false;
    root.add(m);
  }

  yield;
  const post = new Mason();
  lamp(post, 0.42);
  const poles = new InstancedMesh(post.geometry(), stone, lamps.length);
  lamps.forEach(([x, z, a], i) => poles.setMatrixAt(i, at.makeRotationY(a).setPosition(x, WALK, z)));
  poles.frustumCulled = false;
  root.add(poles, pools(lamps.map(([x, z, a]) => [x + Math.cos(a) * 0.08, GROUND + 0.028, z - Math.sin(a) * 0.08, 0.95] as const), hour.night),
    glows(lamps.map(([x, z, a]) => [x + Math.cos(a) * 0.08, WALK + 0.4, z - Math.sin(a) * 0.08, 0.32, '#ffbe72'] as const), hour.night));

  // Traffic keeps to the right; walkers keep to the walks.
  yield;
  const cars = new Traffic(random), buses = new Traffic(random), people = new Traffic(random), L = busy;
  for (const [ls, half, alongX] of [[zs, EX, true], [xs, EZ, false]] as const) for (const l of ls) {
    if (Math.abs(l.at) > L) continue;
    for (const s of [-1, 1]) {
      const speed = range(random, 0.5, 0.8), off = l.at + s * 0.085 * (alongX ? 1 : -1), walk = l.at + s * (W + 0.05);
      const spans: [number, number][] = l.through ? [[-L, L]] : [[-L, -half - 0.42], [half + 0.42, L]];
      for (const [a, b] of spans) {
        const [p, q] = s > 0 ? [a, b] : [b, a], y = GROUND + 0.001;
        const lane = { from: (alongX ? [p, off] : [off, p]) as [number, number], to: (alongX ? [q, off] : [off, q]) as [number, number], y, speed, gap: range(random, 3.2, 5.6) };
        cars.lane(lane, PAINTS);
        if (random() < 0.3) buses.lane({ ...lane, gap: 26 }, ['#c9a03a', '#b9483a', '#d9d6cc']);
        if (Math.abs(l.at) < half + 4) people.lane({ from: alongX ? [p, walk] : [walk, p], to: alongX ? [q, walk] : [walk, q], y: WALK, speed: range(random, 0.05, 0.075), gap: tier === 'low' ? 4 : 3.2 }, CLOTHES);
      }
    }
  }
  for (const [t, shape] of [[cars, (b: Mason) => car(b)], [buses, (b: Mason) => car(b, 1.45, true)]] as const) {
    if (!t.count) continue;
    yield;
    const b = new Mason();
    shape(b);
    root.add(t.mesh(b.geometry(), traffic));
  }
  const b = new Mason();
  person(b, 0, 0, '#b07d57', null);
  root.add(people.mesh(b.geometry(), traffic));

  return {
    root,
    dispose() {
      root.traverse((o) => { const m = o as Mesh; m.geometry?.dispose(); if (m instanceof InstancedMesh) m.dispose(); if (m.material instanceof ShaderMaterial) m.material.dispose(); });
      facade.dispose();
    },
  };
}

/** Matter that moves by the clock. */
export const trafficMaterial = (hour: Hour, clock: Clock): Material => travelling(masonry({ hour, roughness: 0.42, metalness: 0.1, dusk: 0.5, level: 1.3 }), clock);
