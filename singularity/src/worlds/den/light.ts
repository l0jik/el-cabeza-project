/**
 * The den's lamps, and their light painted into the room once, as it is built: every vertex asks
 * which lamps it can see past the furniture and how much of the room is open above it. The room
 * then costs nothing to light, however many lamps are on.
 */
import { Float32BufferAttribute, Vector3, type BufferGeometry } from 'three';

export const SLAB_TOP = -0.375;
export const PIT = SLAB_TOP - 8.4;
export const FLOOR = PIT + 7.2;
export const CEIL = FLOOR + 49;
export const RX = 100, RZ = 88;

type Rgb = readonly [number, number, number];
export interface Lamp { at: Vector3; color: Rgb; level: number; reach: number }

const AMBER: Rgb = [1, 0.68, 0.36], WARM: Rgb = [1, 0.75, 0.48], FIRE: Rgb = [1, 0.46, 0.17], MOON: Rgb = [0.36, 0.5, 0.8];
const lamp = (x: number, y: number, z: number, color: Rgb, level: number, reach: number): Lamp => ({ at: new Vector3(x, FLOOR + y, z), color, level, reach });

export const SWAGS = [lamp(-25, 29, -23, AMBER, 1.45, 26), lamp(23, 27, 25, AMBER, 1.4, 26)] as const;
/** The fire comes last: its light is kept apart so that it can flicker. */
export const LAMPS: readonly Lamp[] = [
  ...SWAGS,
  lamp(-90, 22, -26, WARM, 1.25, 17), lamp(-90, 22, 26, WARM, 1.25, 17), lamp(34, 26, 80, WARM, 1.2, 16),
  lamp(69, 40, 106, WARM, 0.7, 15), lamp(66, 28, -31, WARM, 1.25, 19), lamp(98, 24, 0, MOON, 0.28, 40),
  lamp(0, 9, -80, FIRE, 2.1, 26),
];

/** Things that throw shade, as plain boxes. */
export type Block = readonly [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];
export const block = (w: number, h: number, d: number, x: number, y: number, z: number): Block => [x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2];

/** How far along a ray the first box is met; 9 if none is within 1. A box round the starting point doesn't count. */
function meets(blocks: readonly Block[], x: number, y: number, z: number, dx: number, dy: number, dz: number): number {
  const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
  let first = 9;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i]!;
    let a = (b[0] - x) * ix, c = (b[3] - x) * ix, near = a < c ? a : c, far = a < c ? c : a;
    a = (b[1] - y) * iy; c = (b[4] - y) * iy;
    if ((a < c ? a : c) > near) near = a < c ? a : c;
    if ((a < c ? c : a) < far) far = a < c ? c : a;
    if (near > far || far < 0) continue;
    a = (b[2] - z) * iz; c = (b[5] - z) * iz;
    if ((a < c ? a : c) > near) near = a < c ? a : c;
    if ((a < c ? c : a) < far) far = a < c ? c : a;
    if (near > 0 && near < far && near < first) first = near;
  }
  return first <= 1 ? first : 9;
}

/** A dozen directions over a hemisphere, denser towards its middle, and where a lamp's soft edge is sampled. */
const DOME = Array.from({ length: 12 }, (_, i) => { const r = Math.sqrt((i + 0.5) / 12), a = i * 2.39996; return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)] as const; });
const SOFT = [[2.2, 1.6, 0.8], [-2, 0.8, -1.9], [0.4, -2.2, 2.1], [-0.7, 0.4, -0.6]] as const;
const OPEN = 15;

/**
 * Light reaching each vertex, as attributes `lit` (lamps and air) and `fire`.
 * `fine` surfaces get soft-edged shade, small things a single test per lamp.
 */
export function bake(g: BufferGeometry, blocks: readonly Block[], fine: boolean): void {
  const p = g.getAttribute('position').array, n = g.getAttribute('normal').array, count = p.length / 3;
  const lit = new Float32Array(count * 3), fire = new Float32Array(count), rays = fine ? 4 : 1;
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!, close = blocks.filter((b) => b[0]! < max.x + OPEN && b[3]! > min.x - OPEN && b[1]! < max.y + OPEN && b[4]! > min.y - OPEN && b[2]! < max.z + OPEN && b[5]! > min.z - OPEN);
  for (let v = 0; v < count; v++) {
    const i = v * 3, nx = n[i]!, ny = n[i + 1]!, nz = n[i + 2]!;
    const x = p[i]! + nx * 0.25, y = p[i + 1]! + ny * 0.25, z = p[i + 2]! + nz * 0.25;
    // Openness: a frame round the normal, and rays through the dome above it.
    const s = nz < 0 ? -1 : 1, a = -1 / (s + nz), b = nx * ny * a;
    let shut = 0;
    for (const [u, w, k] of DOME) {
      const dx = (1 + s * nx * nx * a) * u + b * w + nx * k, dy = s * b * u + (s + ny * ny * a) * w + ny * k, dz = -s * nx * u - ny * w + nz * k;
      const t = meets(close, x, y, z, dx * OPEN, dy * OPEN, dz * OPEN);
      if (t < 9) shut += (1 - t) * 0.6 + 0.4;
    }
    const open = 1 - shut / DOME.length;
    // Air: light that has been round the room, redder near the pit's carpet and brighter from above.
    const up = 0.5 + 0.5 * ny, low = y < FLOOR + 6 ? 1 : 0.6;
    let r = open * (0.075 + 0.06 * up + 0.035 * low), gr = open * (0.055 + 0.047 * up + 0.017 * low), bl = open * (0.04 + 0.034 * up + 0.006 * low);
    for (let l = 0; l < LAMPS.length; l++) {
      const L = LAMPS[l]!, lx = L.at.x - x, ly = L.at.y - y, lz = L.at.z - z, d = Math.sqrt(lx * lx + ly * ly + lz * lz) || 1;
      const face = ((nx * lx + ny * ly + nz * lz) / d + 0.18) / 1.18;
      if (face <= 0) continue;
      let e = (L.level * face) / (1 + (d / L.reach) ** 2);
      if (e < 0.01) continue;
      let seen = 0;
      for (let k = 0; k < rays; k++) { const o = SOFT[rays === 1 ? 3 : k]!; if (meets(blocks, x, y, z, lx + o[0], ly + o[1], lz + o[2]) > 0.97) seen++; }
      e *= (seen / rays) * (0.35 + 0.65 * open);
      if (l === LAMPS.length - 1) { fire[v] = e; continue; }
      r += L.color[0] * e; gr += L.color[1] * e; bl += L.color[2] * e;
    }
    lit[i] = r; lit[i + 1] = gr; lit[i + 2] = bl;
  }
  g.setAttribute('lit', new Float32BufferAttribute(lit, 3));
  g.setAttribute('fire', new Float32BufferAttribute(fire, 1));
}
