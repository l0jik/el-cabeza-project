/**
 * Every piece a building of the base at its exact size: straight walls on squircle corners, a
 * rounded top, one storey of ports to a level. A shape's geometry is shared; the ports, and
 * which of them are lit, are drawn in the shader from each building's own number.
 */
import {
  BufferAttribute, BufferGeometry, CapsuleGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, SphereGeometry, TorusGeometry, Vector2, BoxGeometry,
} from 'three';
import { parseVox } from '../../core/poses';
import type { Piece, Player } from '../../core/types';
import { hash, seeded } from '../../scene/kit';
import { CUBE, DISC } from '../../scene/layout';
import { release, shared } from '../../scene/looks';
import type { PieceLook } from '../../scene/world';
import { matrix, paintwork, Parts, type Vec } from './parts';

export const PAINT: Record<Player, { wall: number; accent: number; metal: number; suit: number }> = {
  light: { wall: 0xe4e7ea, accent: 0xff6a10, metal: 0xa9adb3, suit: 0xe05a10 },
  dark: { wall: 0x272b33, accent: 0xe8b22a, metal: 0x59616e, suit: 0xcf9412 },
};
const SKINS = [0xe0b494, 0xb87c50, 0x5c3824], CORNER = { radius: 0.62, power: 4.2, steps: 7 }, TOP = { inward: 0.11, up: 0.12, steps: 4 }, BAY = CUBE / 3;

// ------------------------------------------------------------------ bodies

interface Outline { points: [number, number][]; normals: [number, number][] }
/** Straight sides, each corner a quarter of a superellipse. */
function outline(hx: number, hz: number): Outline {
  const r = Math.min(hx, hz, CORNER.radius), n = CORNER.power, points: [number, number][] = [], normals: [number, number][] = [];
  for (let k = 0; k < 4; k++) for (let i = 0; i <= CORNER.steps; i++) {
    const a = ((i / CORNER.steps) * Math.PI) / 2, c = Math.cos(a) ** (2 / n), s = Math.sin(a) ** (2 / n), nx = c ** (n - 1), nz = s ** (n - 1), l = Math.hypot(nx, nz);
    // A quarter turn for each corner: (x, z) to (-z, x).
    const [ex, ez] = k % 2 ? [hz, hx] : [hx, hz];
    let p: [number, number] = [ex - r + r * c, ez - r + r * s], q: [number, number] = [nx / l, nz / l];
    for (let t = 0; t < k; t++) { p = [-p[1], p[0]]; q = [-q[1], q[0]]; }
    points.push(p); normals.push(q);
  }
  return { points, normals };
}

/** Rings of the outline, joined; each is moved in by `inset` and tipped up by `tilt`. `fans` closes the last, and the foot at y = 0. */
function skin(o: Outline, rings: readonly { y: number; inset: number; tilt: number }[], bay?: (ring: number, along: number) => readonly [number, number, number, number], fans = false): BufferGeometry {
  const m = o.points.length, pos: number[] = [], nor: number[] = [], bays: number[] = [], index: number[] = [], length = [0];
  for (let j = 1; j <= m; j++) { const a = o.points[j - 1]!, b = o.points[j % m]!; length.push(length[j - 1]! + Math.hypot(a[0] - b[0], a[1] - b[1])); }
  rings.forEach((r, i) => {
    for (let j = 0; j <= m; j++) {
      const p = o.points[j % m]!, q = o.normals[j % m]!, c = Math.cos(r.tilt), s = Math.sin(r.tilt);
      pos.push(p[0] - q[0] * r.inset, r.y, p[1] - q[1] * r.inset); nor.push(q[0] * c, s, q[1] * c);
      bays.push(...(bay?.(i, length[j]! / length[m]!) ?? [0, 0, 0, 0]));
      if (i && j) { const a = (i - 1) * (m + 1) + j - 1, b = a + m + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
    }
  });
  if (fans) for (const [r, up] of [[{ y: 0, inset: 0 }, -1], [rings[rings.length - 1]!, 1]] as const) {
    const at = pos.length / 3;
    pos.push(0, r.y, 0); nor.push(0, up, 0); bays.push(0, 0, 0, 0);
    for (let j = 0; j < m; j++) { const p = o.points[j]!, q = o.normals[j]!; pos.push(p[0] - q[0] * r.inset, r.y, p[1] - q[1] * r.inset); nor.push(0, up, 0); bays.push(0, 0, 0, 0); }
    for (let j = 0; j < m; j++) { const a = at + 1 + j, b = at + 1 + ((j + 1) % m); if (up > 0) index.push(at, b, a); else index.push(at, a, b); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('bay', new BufferAttribute(new Float32Array(bays), 4));
  g.setIndex(index);
  return g;
}
const perimeter = (o: Outline): number => o.points.reduce((s, p, i) => { const q = o.points[(i + 1) % o.points.length]!; return s + Math.hypot(p[0] - q[0], p[1] - q[1]); }, 0);

interface Body { at: Vec; hx: number; hz: number; y: number; open: boolean; foot: boolean; levels?: boolean }
let bodies = 0;
function body(out: Parts, side: Player, b: Body): void {
  const paint = PAINT[side], o = outline(b.hx, b.hz), up = b.open ? TOP.up : 0, wall = b.y - up, floors = Math.max(1, Math.round(b.y / CUBE)), bays = Math.max(4, Math.round(perimeter(o) / BAY)), n = ++bodies % 64;
  out.add(skin(o, [{ y: 0, inset: 0, tilt: 0 }, { y: wall, inset: 0, tilt: 0 }], (i, along) => [along * bays, i ? wall / (b.y / floors) : 0, bays, n]), paint.wall, b.at);
  const rounded = Array.from({ length: b.open ? TOP.steps + 1 : 1 }, (_, k) => { const a = ((k / TOP.steps) * Math.PI) / 2; return { y: wall + up * Math.sin(a), inset: up ? TOP.inward * (1 - Math.cos(a)) : 0, tilt: a }; });
  // Closed underneath: a roll tips the foot up into view.
  out.add(skin(o, rounded, undefined, true), paint.wall, b.at);
  const band = (y: number, h: number, color: number, proud = 0.008) => out.add(skin(o, [{ y, inset: -proud, tilt: 0 }, { y: y + h, inset: -proud, tilt: 0 }]), color, b.at);
  if (b.foot) band(0.05, 0.035, paint.accent);
  band(wall - 0.05, 0.03, paint.accent);
  if (b.levels) for (let l = 1; l < floors; l++) band(l * CUBE - 0.011, 0.022, paint.metal, 0.006);
}

/** Odd shapes: columns of cubes that rise from the ground, rows laid side by side, and cubes on their own. */
function odd(out: Parts, side: Player, p: Piece): void {
  const cubes = parseVox(p.vox!), has = new Set(cubes.map((c) => c.join())), at = (x: number, y: number, l: number, fx = 1, fy = 1): Vec => [(x + fx / 2 - p.w / 2) * CUBE, l * CUBE, (y + fy / 2 - p.h / 2) * CUBE];
  const runs: { l: number; x: number; y: number; fx: number; fy: number }[] = [], used = new Set<string>();
  for (let l = 0; l < p.z; l++) for (const [dx, dy] of [[1, 0], [0, 1]] as const) for (const [x, y, level] of cubes) {
    if (level !== l || has.has([x - dx, y - dy, l].join())) continue;
    let k = 1;
    while (has.has([x + dx * k, y + dy * k, l].join())) k++;
    if (k > 1) runs.push({ l, x, y, fx: dx ? k : 1, fy: dy ? k : 1 });
  }
  const inRow = (x: number, y: number, l: number) => runs.some((r) => r.l === l && x >= r.x && x < r.x + r.fx && y >= r.y && y < r.y + r.fy);
  // Where two parts pass through each other the inner one is a hair slimmer, so their walls never fight.
  const HAIR = 0.004;
  for (const [x, y, level] of cubes) {
    if (level || !has.has([x, y, 1].join())) continue;
    let top = 1;
    while (has.has([x, y, top + 1].join())) top++;
    const under = inRow(x, y, top), last = under ? top - 1 : top;
    let inner = under;
    for (let l = 0; l <= last; l++) { inner ||= inRow(x, y, l); used.add([x, y, l].join()); }
    const h = CUBE / 2 - 0.02 - (inner ? HAIR : 0);
    body(out, side, { at: at(x, y, 0), hx: h, hz: h, y: (last + 1) * CUBE + (under ? 0.02 : 0), open: !under, foot: true });
  }
  const laid = new Set<string>();
  for (const r of runs) {
    const cells = Array.from({ length: r.fx * r.fy }, (_, i) => [r.x + (r.fx > 1 ? i : 0), r.y + (r.fy > 1 ? i : 0), r.l]);
    const m = 0.02 + (cells.some((c) => laid.has(c.join())) ? HAIR : 0);
    for (const c of cells) { laid.add(c.join()); used.add(c.join()); }
    body(out, side, { at: at(r.x, r.y, r.l, r.fx, r.fy), hx: (r.fx * CUBE) / 2 - m, hz: (r.fy * CUBE) / 2 - m, y: CUBE, open: !cells.some((c) => has.has([c[0], c[1], r.l + 1].join())), foot: !r.l });
  }
  for (const [x, y, l] of cubes) if (!used.has([x, y, l].join())) body(out, side, { at: at(x, y, l), hx: CUBE / 2 - 0.012, hz: CUBE / 2 - 0.012, y: CUBE, open: !has.has([x, y, l + 1].join()), foot: !l });
}

function building(p: Piece, side: Player): BufferGeometry {
  const out = new Parts();
  bodies = 0;
  out.frame.makeTranslation(0, (-p.z * CUBE) / 2, 0);
  if (p.vox) odd(out, side, p);
  else { const m = p.w * p.h * p.z === 1 ? 0.012 : 0.02; body(out, side, { at: [0, 0, 0], hx: (p.w * CUBE) / 2 - m, hz: (p.h * CUBE) / 2 - m, y: p.z * CUBE, open: true, foot: true, levels: p.z > 1 }); }
  return out.done();
}

/** Plant, a skylight, a dish on a mast; a hatch on the small ones. Hidden where something stands over the roof. */
function roof(p: Piece, side: Player): BufferGeometry {
  const out = new Parts(), paint = PAINT[side], top = (p.z * CUBE) / 2, x = (p.w * CUBE) / 2 - 0.16, z = (p.h * CUBE) / 2 - 0.16, plant = side === 'light' ? 0xb9bdc3 : 0x3d434e;
  if (p.w * p.h * p.z === 1) return out.add(new CylinderGeometry(0.115, 0.115, 0.016, 28), paint.accent, [0, top + 0.004, 0]).add(new CylinderGeometry(0.1, 0.103, 0.03, 28), plant, [0, top + 0.012, 0]).done();
  const long = p.w >= p.h, a = long ? x : z, b = long ? z : x, put = (u: number, v: number): [number, number] => (long ? [u, v] : [v, u]);
  const box = (u: number, v: number, w: number, d: number, h: number, color: number, glow = 0) => { const [px, pz] = put(u, v); out.add(new BoxGeometry(long ? w : d, h, long ? d : w), color, [px, top + h / 2 - 0.004, pz], [0, 0, 0], 1, glow); };
  box(-a * 0.52, b * 0.3, Math.min(0.32, a * 0.7), Math.min(0.2, b * 0.7), 0.085, plant);
  box(-a * 0.52, b * 0.3, Math.min(0.26, a * 0.56), Math.min(0.14, b * 0.5), 0.1, paint.metal);
  box(a * 0.35, -b * 0.35, Math.min(0.34, a * 0.8) + 0.03, Math.min(0.22, b * 0.8) + 0.03, 0.018, paint.metal);
  box(a * 0.35, -b * 0.35, Math.min(0.34, a * 0.8), Math.min(0.22, b * 0.8), 0.026, 0x8fd0ff, 0.5);
  const [mx, mz] = put(a * 0.62, b * 0.6);
  out.add(new CylinderGeometry(0.007, 0.009, 0.17, 6), 0xc8ccd0, [mx, top + 0.085, mz]);
  out.add(new LatheGeometry([[0, 0], [0.03, 0.006], [0.056, 0.022], [0.072, 0.045], [0.069, 0.046], [0.053, 0.026], [0.028, 0.011], [0, 0.005]].map(([r, y]) => new Vector2(r, y)), 18), 0xd9dde2, [mx, top + 0.17, mz], [0.75, 0.5, 0]);
  return out.done();
}

// ------------------------------------------------------------------ people

export type Pose = 'stand' | 'walk' | 'stride' | 'kneel' | 'reach';
/** Legs and arms as [hip, knee] and [shoulder, elbow] angles, left then right; how far the hips drop; the back's lean. */
const POSES: Record<Pose, { legs: [number, number][]; arms: [number, number][]; drop: number; lean: number }> = {
  stand: { legs: [[0, 0], [0, 0]], arms: [[0.05, -0.15], [0.05, -0.15]], drop: 0, lean: 0 },
  walk: { legs: [[-0.42, 0.12], [0.38, 0.4]], arms: [[0.38, -0.25], [-0.42, -0.45]], drop: 0.03, lean: 0.06 },
  stride: { legs: [[0.38, 0.4], [-0.42, 0.12]], arms: [[-0.42, -0.45], [0.38, -0.25]], drop: 0.03, lean: 0.06 },
  kneel: { legs: [[-1.45, 1.45], [0.12, 1.45]], arms: [[-1, -0.35], [-0.75, -0.55]], drop: 0.235, lean: 0.45 },
  reach: { legs: [[0, 0], [0, 0]], arms: [[-2.5, -0.2], [-2.2, -0.35]], drop: 0, lean: -0.05 },
};

/** Someone one unit tall facing +z, feet at the origin; placed by the builder's frame. `eva`: suited, with a helmet and pack. */
export function person(out: Parts, pose: Pose, suit: number, skinTone: number, eva = false): void {
  const q = POSES[pose], frame = out.frame, k = eva ? 1.3 : 1, hip = 0.5 - q.drop;
  const limb = (from: Matrix4, length: number, r: number, color: number) => { out.frame = from; out.add(new CapsuleGeometry(r * k, length, 2, 7), color, [0, -length / 2, 0]); };
  for (const [i, sx] of [-1, 1].entries()) {
    const [h, knee] = q.legs[i]!, thigh = frame.clone().multiply(matrix([sx * 0.052 * k, hip, 0], [h, 0, 0])), shin = thigh.clone().multiply(matrix([0, -0.24, 0], [knee, 0, 0]));
    limb(thigh, 0.24, 0.045, suit); limb(shin, 0.21, 0.04, suit);
    out.add(new SphereGeometry(1, 8, 5), eva ? 0x9aa0a7 : 0x2a2c30, [0, -0.235, 0.03], [0, 0, 0], [0.045 * k, 0.032, 0.075]);
  }
  const back = frame.clone().multiply(matrix([0, hip, 0], [q.lean, 0, 0]));
  out.frame = back;
  out.add(new CapsuleGeometry(0.09 * k, 0.17, 3, 10), suit, [0, 0.13, 0], [0, 0, 0], [1, 1, 0.7]);
  for (const [i, sx] of [-1, 1].entries()) {
    const [a, elbow] = q.arms[i]!, upper = back.clone().multiply(matrix([sx * 0.11 * k, 0.25, 0], [a, 0, sx * 0.17])), lower = upper.clone().multiply(matrix([0, -0.17, 0], [elbow, 0, 0]));
    limb(upper, 0.17, 0.034, suit); limb(lower, 0.15, 0.029, suit);
    out.add(new SphereGeometry(0.032 * k, 7, 5), eva ? 0x9aa0a7 : skinTone, [0, -0.17, 0]);
  }
  out.frame = back;
  if (eva) {
    out.add(new SphereGeometry(0.115, 14, 10), 0xf2f3f5, [0, 0.44, 0]);
    out.add(new SphereGeometry(0.118, 14, 8, Math.PI / 2 - 0.95, 1.9, 0.75, 1.15), 0xd4a02a, [0, 0.44, 0]);
    out.add(new BoxGeometry(0.24, 0.32, 0.12), 0xd9dce1, [0, 0.17, -0.12]);
  } else {
    out.add(new SphereGeometry(0.086, 10, 8), skinTone, [0, 0.42, 0], [0, 0, 0], [0.93, 1.06, 0.98]);
    out.add(new SphereGeometry(0.092, 10, 6, 0, 2 * Math.PI, 0, 1.25), skinTone === SKINS[0] ? 0x7a4a26 : 0x1d1612, [0, 0.428, -0.008], [-0.35, 0, 0]);
  }
  out.frame = frame;
}

// ------------------------------------------------------------------ the Cabeza

const BASE = 0.1, DOME = DISC.radius * 0.86;
/** A round deck under glass: a kitchen garden round a fruit tree, and three people at work in it. */
function garden(side: Player): BufferGeometry {
  const out = new Parts(), paint = PAINT[side], random = seeded(side === 'light' ? 11 : 12), pick = <T>(a: readonly T[]): T => a[Math.floor(random() * a.length)]!, g = 0.16;
  const floor = new Matrix4().makeTranslation(0, -DISC.height / 2, 0), r = DISC.radius;
  out.frame = floor;
  out.add(new CylinderGeometry(r, r * 1.03, BASE, 64), paint.wall, [0, BASE / 2, 0]);
  out.add(new CylinderGeometry(r * 1.036, r * 1.036, 0.028, 64, 1, true), paint.accent, [0, BASE * 0.48, 0]);
  out.add(new TorusGeometry(DOME, 0.02, 8, 64).rotateX(Math.PI / 2), paint.accent, [0, BASE, 0]);
  out.add(new CylinderGeometry(DOME - 0.004, DOME - 0.004, 0.006, 48), 0xcfc8b8, [0, BASE + 0.003, 0], undefined, undefined, g);
  const leaves = [0x3f8f34, 0x2f7a2c, 0x5fb23e, 0x86c955], door = side === 'light' ? Math.PI : 0, spot = (a: number, away: number): [number, number] => [Math.sin(a) * away, Math.cos(a) * away];
  for (const turn of [0.5, 1, 1.5]) {
    const from = door + turn * Math.PI - 0.62;
    out.add(new LatheGeometry([[0.3, 0], [0.3, 0.04], [0.2, 0.04], [0.2, 0]].map(([x, y]) => new Vector2(x, y)), 14, from, 1.24), 0xb9b3a6, [0, BASE, 0], undefined, undefined, g);
    out.add(new LatheGeometry([new Vector2(0.293, 0.042), new Vector2(0.207, 0.042)], 14, from + 0.02, 1.2), 0x46362a, [0, BASE, 0]);
    for (let i = 0; i < 6; i++) {
      const [x, z] = spot(from + ((i + 0.5) / 6) * 1.24, 0.25), kind = random();
      if (kind < 0.45) {
        out.add(new SphereGeometry(0.029, 8, 6), pick(leaves), [x, BASE + 0.063, z], undefined, undefined, g);
        for (let k = 0; k < 2; k++) out.add(new SphereGeometry(0.01, 5, 4), 0xe0402a, [x + (random() - 0.5) * 0.045, BASE + 0.075 + random() * 0.012, z + (random() - 0.5) * 0.045], undefined, undefined, g);
      } else if (kind < 0.75) out.add(new ConeGeometry(0.02, 0.08, 7), pick(leaves), [x, BASE + 0.08, z], undefined, undefined, g);
      else out.add(new SphereGeometry(0.027, 8, 6), leaves[3]!, [x, BASE + 0.052, z], undefined, [1, 0.6, 1], g);
    }
  }
  out.add(new CylinderGeometry(0.01, 0.015, 0.13, 7), 0x6a4a2e, [0, BASE + 0.065, 0], undefined, undefined, g);
  for (const [x, y, z, s] of [[0, 0.17, 0, 0.066], [0.035, 0.145, 0.03, 0.045], [-0.04, 0.15, -0.012, 0.046]] as const) out.add(new SphereGeometry(s, 10, 8), leaves[1]!, [x, BASE + y, z], undefined, undefined, g);
  for (let i = 0; i < 9; i++) { const a = random() * 6.283, e = random() * 1.3 - 0.4; out.add(new SphereGeometry(0.0105, 5, 4), 0xf59a24, [Math.cos(a) * Math.cos(e) * 0.07, BASE + 0.165 + Math.sin(e) * 0.066, Math.sin(a) * Math.cos(e) * 0.07], undefined, undefined, g); }
  const people: [Pose, number, number, number][] = [['walk', door, 0.23, door + Math.PI], ['kneel', door + 1.9, 0.15, door + 1.9], ['reach', door - 2.3, 0.13, door - 2.3 + Math.PI]];
  people.forEach(([pose, a, away, facing], i) => { const [x, z] = spot(a, away); out.frame = floor.clone().multiply(matrix([x, BASE + 0.005, z], [0, facing, 0], 0.115 * (0.94 + 0.12 * random()))); person(out, pose, paint.suit, SKINS[(i + (side === 'light' ? 0 : 1)) % 3]!); });
  return out.done();
}

// ------------------------------------------------------------------ materials

interface Lamps { [name: string]: { value: unknown }; seed: { value: number }; glass: { value: Color }; accent: { value: Color }; all: { value: number }; pick: { value: number } }
/** Walls (bay.z > 0) carry ports, some lit: a whole floor, a run round a corner, or none, never every other one. */
function facade(side: Player, seed: number, all: { value: number }): { material: MeshStandardMaterial; pick: { value: number } } {
  const u: Lamps = { seed: { value: seed }, glass: { value: new Color(side === 'light' ? 0x101c28 : 0x05090e) }, accent: { value: new Color(PAINT[side].accent) }, all, pick: { value: 0 } };
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.08 });
  m.customProgramCacheKey = () => 'luna-facade';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 bay; varying vec2 vBayAt; flat varying vec2 vBayOf; attribute float glow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBayAt = bay.xy; vBayOf = bay.zw; vGlow = glow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      // The wall's own number flat: blended it differs from pixel to pixel, and die() throws another each time.
      varying vec2 vBayAt; flat varying vec2 vBayOf;
      #define vBay vec4(vBayAt, vBayOf)
      varying float vGlow; uniform float seed; uniform vec3 glass; uniform vec3 accent; uniform float all; uniform float pick; vec3 shine;
      float die(float n) { return fract(sin(n * 12.9898 + seed * 78.233 + vBay.w * 3.71) * 43758.5453); }
      float round_(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
      float run(float b, float n) { float bays = floor(vBay.z + .5), l = max(2., floor(bays * (.18 + .32 * die(n)) + .5)); return step(mod(b - floor(die(n + 1.) * bays) + bays, bays), l - .5); }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness; shine = vColor.rgb * vGlow;
        // The accents are its running lights: they come up when the building is picked.
        float isAccent = step(distance(vColor.rgb, accent), .02); shine += accent * isAccent * pick * 1.6;
        if (vBay.z > .5) {
          float b = floor(vBay.x), f = floor(vBay.y); vec2 q = (fract(vBay.xy) - vec2(.5, .53)) * vec2(${BAY.toFixed(4)}, ${CUBE.toFixed(4)});
          float a = length(fwidth(vBay.xy) * vec2(${BAY.toFixed(4)}, ${CUBE.toFixed(4)})) + 1e-4;
          float seam = 1. - smoothstep(.0015, .0015 + a, abs(abs(q.x) - ${(BAY / 2).toFixed(4)}));
          diffuseColor.rgb *= 1. - .22 * seam * min(1., .012 / a);
          float stripe = 1. - smoothstep(.013, .013 + a, abs(q.y + .225));
          diffuseColor.rgb = mix(diffuseColor.rgb, accent, stripe); shine += accent * stripe * pick * 1.6;
          // Dust kicked up against the lowest wall.
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.20, .195, .185), .55 * smoothstep(.34, 0., vBay.y));
          if (mod(b * 7. + f * 3., 6.) < 4.5) {
            float d = round_(q, vec2(.101, .087), .042), pane = smoothstep(a, 0., d), sill = smoothstep(a, 0., d - .013);
            diffuseColor.rgb = mix(diffuseColor.rgb * mix(1., .5, sill), glass, pane);
            roughnessFactor = mix(roughnessFactor, .08, pane);
            float r = die(10. + f), on = die(1.) < .25 ? run(b, 3.) : r < .30 ? 1. : r < .57 ? 0. : run(b, 30. + f * 2.);
            on = max(on, all * step(die(60. + b + f * 31.), .92));
            float tone = die(200. + f); vec3 lamp = tone < .25 ? vec3(1., .52, .18) : tone < .5 ? vec3(1., .44, .11) : tone < .75 ? vec3(1., .63, .32) : vec3(1., .38, .09);
            // Brighter towards the ceiling, where the lights are, and now and then someone at the glass.
            float inner = .5 + 3.4 * (q.y + .087); float who = die(400. + b * 3. + f * 53.);
            vec2 h = q - vec2((die(500. + b + f * 17.) - .5) * .09, -.03); float someone = step(who, .16) * smoothstep(a, -a * .5, min(length(h) - .017, round_(h + vec2(0., .055), vec2(.028, .034), .02)));
            shine = mix(shine, lamp * inner * (1. - .93 * someone) * 1.15, pane * on);
            diffuseColor.rgb *= 1. - .6 * pane * on;
          }
        }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += shine;');
  };
  return { material: m, pick: u.pick };
}

/** Clear glass: next to nothing face on, a bright rim where it turns away. */
export function domeGlass(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: 0xd8ecff, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.1, depthWrite: false });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float rim = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.4);
      outgoingLight += vec3(.55, .78, 1.) * rim * .8; diffuseColor.a = clamp(.08 + rim * .75 + dot(reflectedLight.directSpecular, vec3(.33)), 0., 1.);
      #include <opaque_fragment>`);
  };
  return m;
}

// ------------------------------------------------------------------ pieces

export interface Built extends PieceLook {
  piece: Piece;
  roof: Mesh | null;
  /** The ring on the ground shows only while the building stands on it. */
  still(on: boolean): void;
  /** No corridor can reach it: a beacon on the roof. */
  adrift(on: boolean): void;
}

export class Buildings {
  readonly glass = domeGlass();
  readonly paint = paintwork();
  /** Rises to 1 when that side has won: every window lit. */
  readonly all: Record<Player, { value: number }> = { light: { value: 0 }, dark: { value: 0 } };
  readonly live = new Set<Built>();

  make(p: Piece): Built {
    const side = p.owner, mesh = new Group(), used: BufferGeometry[] = [], shape = `luna|${side}|${p.w}x${p.h}x${p.z}|${p.vox ?? ''}`, cabeza = p.type === 'cabeza';
    const take = (key: string, make: () => BufferGeometry) => { const g = shared(key, make); used.push(g); return g; };
    const { material, pick } = facade(side, hash(p.id) % 997, this.all[side]);
    const main = new Mesh(take(cabeza ? `luna|${side}|cabeza` : shape, () => (cabeza ? garden(side) : building(p, side))), material);
    main.castShadow = main.receiveShadow = true;
    mesh.add(main);
    let top: Mesh | null = null;
    if (cabeza) {
      const dome = new Mesh(take('luna|dome', () => new SphereGeometry(DOME, 40, 14, 0, 2 * Math.PI, 0, Math.PI / 2)), this.glass);
      dome.position.y = BASE - DISC.height / 2;
      dome.renderOrder = 3;
      mesh.add(dome);
    } else if (!p.vox) {
      top = new Mesh(take(`${shape}|roof`, () => roof(p, side)), this.paint);
      top.castShadow = top.receiveShadow = true;
      mesh.add(top);
    }
    const ringPaint = new MeshBasicMaterial({ color: side === 'light' ? 0xff8a3a : 0xffcc4a, transparent: true, depthWrite: false, toneMapped: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
    let ring: Mesh | null = null, beacon: Mesh | null = null, level: 0 | 1 | 2 = 0, standing = true;
    const look: Built = {
      mesh, roof: top, piece: p, materials: [material, ringPaint],
      highlight: (to) => {
        level = to;
        pick.value = level === 2 ? 1 : level * 0.45;
        if (level && !ring) {
          ring = new Mesh(take(cabeza ? 'luna|ring' : `${shape}|ring`, () => halo(p)), ringPaint);
          ring.position.y = (cabeza ? -DISC.height : -p.z * CUBE) / 2 + 0.02;
          ring.renderOrder = 6;
          mesh.add(ring);
        }
        if (ring) ring.visible = level > 0 && standing;
        ringPaint.opacity = level === 2 ? 1 : 0.5;
      },
      still: (on) => { standing = on; if (ring) ring.visible = level > 0 && on; },
      adrift: (on) => {
        if (on && !beacon) {
          beacon = new Mesh(take('luna|beacon', mast), this.paint);
          beacon.position.y = cabeza ? DOME + BASE - DISC.height / 2 : (p.z * CUBE) / 2;
          mesh.add(beacon);
        }
        if (beacon) beacon.visible = on;
      },
      dispose: () => { this.live.delete(look); used.forEach(release); material.dispose(); ringPaint.dispose(); },
    };
    this.live.add(look);
    return look;
  }

  dispose(): void { this.glass.dispose(); this.paint.dispose(); }
}

const mast = (): BufferGeometry => new Parts().add(new CylinderGeometry(0.008, 0.01, 0.22, 6), 0xc8ccd0, [0, 0.11, 0]).add(new SphereGeometry(0.034, 12, 8), 0xffa820, [0, 0.235, 0], undefined, undefined, 3).done();

/** A ring of light on the ground round a building's foot. */
function halo(p: Piece): BufferGeometry {
  const cabeza = p.type === 'cabeza', out = 0.045;
  if (cabeza) return new LatheGeometry([new Vector2(DISC.radius + 0.1, 0), new Vector2(DISC.radius + 0.1 - out, 0)], 64);
  const o = outline((p.w * CUBE) / 2 + 0.05, (p.h * CUBE) / 2 + 0.05);
  return skin(o, [{ y: 0, inset: -out, tilt: 1.57 }, { y: 0, inset: 0, tilt: 1.57 }]);
}
