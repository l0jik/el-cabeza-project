/** The city round the board: its blocks and towers, lamps, the elevated line. Laid out afresh for each size of board. */
import {
  BoxGeometry, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, type CanvasTexture, type Material,
} from 'three';
import { painted, seeded } from '../../scene/kit';
import type { Layout } from '../../scene/layout';
import type { Tier } from '../../scene/world';
import { waterTank } from './buildings';
import { M, Mason } from './mason';
import type { Shared } from './material';

export const AVENUE = 1.9, BLOCK = 4.4, STREET = 1.7;
const FLOOR = 0.25;

interface CityMaterials { blocks: Material; blocksMirror: Material | null; masonry: Material; masonryMirror: Material | null }
export interface City { root: Group; lamps: [number, number, number][]; train: Mesh; reach: number; dispose(): void }

/** Stretches of building along one axis, from the middle outwards on both sides. */
function runs(half: number, far: number): [number, number][] {
  const out: [number, number][] = [[-half, half]];
  for (let a = half + AVENUE; a < half + far; a += BLOCK + STREET) out.push([a, a + BLOCK], [-a - BLOCK, -a]);
  return out;
}

export function buildCity(layout: Layout, shared: Shared, mats: CityMaterials, tier: Tier): City {
  const random = seeded(1947), root = new Group(), hx = layout.slabX / 2, hz = layout.slabZ / 2, far = tier === 'low' ? 30 : 44;
  const boxes: number[][] = [], tanks: [number, number, number, number][] = [], rr = (a: number, b: number) => a + (b - a) * random();
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, style: number, tone: number, lit: number) => boxes.push([x, y, z, w, h, d, style, random(), tone, lit]);

  /** One building, stepped back as it rises when it is tall. */
  const raise = (x: number, z: number, w: number, d: number, floors: number) => {
    const style = floors > 16 ? (random() < 0.65 ? 2 : 1) : Math.floor(random() * 2) + (random() < 0.18 ? 3 : 0), light = random() < 0.42;
    const tone = light ? rr(0.2, 0.42) : rr(0.018, 0.06), lit = rr(0.12, 0.3), kind = Math.min(style, 3);
    let y = 0, left = floors;
    const steps = floors > 26 ? 4 : floors > 13 ? 3 : floors > 8 && random() < 0.5 ? 2 : 1;
    for (let i = 0; i < steps; i++) {
      const n = i === steps - 1 ? left : Math.max(2, Math.round(left * rr(0.35, 0.55)));
      box(x, y, z, w, n * FLOOR, d, kind, tone, lit);
      y += n * FLOOR; left -= n;
      if (i < steps - 1) { w = Math.max(0.75, w - rr(0.25, 0.6)); d = Math.max(0.75, d - rr(0.25, 0.6)); }
    }
    const house = w > 0.7 && d > 0.7 ? [x + rr(-0.2, 0.2) * w, z + rr(-0.2, 0.2) * d, rr(0.25, 0.45), rr(0.14, 0.3), rr(0.25, 0.5)] as const : null;
    if (house) box(house[0], y, house[1], house[2], house[3], house[4], 4, tone, 0);
    if (floors > 26) { box(x, y, z, w * 0.4, 0.7, d * 0.4, 2, tone, lit); box(x, y, z, 0.05, rr(1.6, 2.6), 0.05, 4, 0.3, 0); }
    else if (random() < 0.55) {
      // No water tank where the house on the roof is: it would stand in its walls.
      const tx = x + rr(-0.28, 0.28) * w, tz = z + rr(-0.28, 0.28) * d, k = rr(1.9, 2.6), clear = 0.13 * k + 0.01;
      if (!house || Math.abs(tx - house[0]) > house[2] / 2 + clear || Math.abs(tz - house[1]) > house[4] / 2 + clear) tanks.push([tx, y, tz, k]);
    }
  };

  for (const [x0, x1] of runs(hx, far)) for (const [z0, z1] of runs(hz, far)) {
    const inX = x0 === -hx, inZ = z0 === -hz;
    if (inX && inZ) continue;
    const pad = 0.24, sx = x1 - x0 - 2 * pad, sz = z1 - z0 - 2 * pad, nx = Math.max(1, Math.round(sx / rr(1.9, 3.2))), nz = Math.max(1, Math.round(sz / rr(1.9, 2.6)));
    const beyond = (a: number, b: number, half: number) => Math.min(Math.abs(a), Math.abs(b)) - half, away = Math.hypot(inX ? 0 : beyond(x0, x1, hx), inZ ? 0 : beyond(z0, z1, hz));
    let x = x0 + pad;
    for (let i = 0; i < nx; i++) {
      const w = i === nx - 1 ? x1 - pad - x : (sx / nx) * rr(0.82, 1.15);
      let z = z0 + pad;
      for (let j = 0; j < nz; j++) {
        const d = j === nz - 1 ? z1 - pad - z : (sz / nz) * rr(0.85, 1.12);
        const floors = away < 6 ? rr(4, inX ? 9 : 12) : away < 16 ? rr(7, 20) : rr(10, 34);
        raise(x + w / 2, z + d / 2, w - 0.03, d - 0.03, Math.round(floors));
        z += d;
      }
      x += w;
    }
  }
  // The skyline: towers beyond the last street, there to be silhouettes.
  for (let i = 0, n = tier === 'low' ? 26 : 56; i < n; i++) {
    const a = (i / n) * 2 * Math.PI + rr(-0.04, 0.04), r = rr(far + 14, far + 40) + Math.max(hx, hz), h = Math.round(rr(24, 80)), w = rr(2.4, 5);
    box(Math.cos(a) * r, 0, Math.sin(a) * r, w, h * 0.6 * FLOOR, w, 2, rr(0.03, 0.12), 0.22);
    box(Math.cos(a) * r, h * 0.6 * FLOOR, Math.sin(a) * r, w * 0.7, h * 0.4 * FLOOR, w * 0.7, 2, rr(0.03, 0.12), 0.22);
  }

  const cube = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), m4 = new Matrix4(), look = new Float32Array(boxes.length * 4);
  cube.setIndex([...cube.index!.array].filter((_, i) => i < 18 || i >= 24)); // no undersides
  cube.setAttribute('look', new InstancedBufferAttribute(look, 4));
  const blocks = new InstancedMesh(cube, mats.blocks, boxes.length);
  boxes.forEach(([x, y, z, w, h, d, style, seed, tone, lit], i) => {
    blocks.setMatrixAt(i, m4.makeScale(w!, h!, d!).setPosition(x!, y!, z!));
    look.set([style!, seed!, tone!, lit!], i * 4);
  });
  blocks.castShadow = blocks.receiveShadow = true;
  blocks.frustumCulled = false;
  root.add(blocks);
  if (mats.blocksMirror) {
    const b = new InstancedMesh(cube, mats.blocksMirror, boxes.length);
    b.instanceMatrix = blocks.instanceMatrix;
    b.frustumCulled = false;
    b.renderOrder = 1;
    root.add(b);
  }

  // Lamps: round the board, and at the corners across the avenue and on down the streets.
  const lamps: [number, number, number][] = [], along = (half: number): number[] => { const n = Math.max(2, Math.round((2 * half) / 3.7)); return Array.from({ length: n + 1 }, (_, i) => -half + (2 * half * i) / n); };
  for (const x of along(hx - 0.07)) for (const s of [-1, 1]) lamps.push([x, s * (hz - 0.07), 1]);
  for (const z of along(hz - 0.07).slice(1, -1)) for (const s of [-1, 1]) lamps.push([s * (hx - 0.07), z, 1]);
  const kerbs = (half: number) => runs(half, tier === 'low' ? 8 : 20).slice(1).flat();
  for (const x of kerbs(hx)) for (const z of kerbs(hz)) if (random() < 0.62) lamps.push([x, z, 1.35]);
  for (const x of along(hx).slice(1, -1)) for (const s of [-1, 1]) if (random() < 0.8) lamps.push([x, s * (hz + AVENUE + 0.12), 1.2]);
  for (const z of along(hz).slice(1, -1)) for (const s of [-1, 1]) if (random() < 0.8) lamps.push([s * (hx + AVENUE + 0.12), z, 1.2]);
  const post = new Mason();
  post.turned(0, 0, [[0.026, 0], [0.022, 0.05], [0.009, 0.07], [0.007, 0.36], [0.018, 0.385]], 5, 0.02, M.metal);
  post.turned(0, 0, [[0.012, 0.385], [0.03, 0.405], [0.033, 0.43], [0, 0.456]], 6, 2.2, M.glow);
  const tank = new Mason();
  waterTank(tank, 0, 0, 1, { iron: 0.014 }, false);
  const instances = (g: Mason, list: readonly (readonly [number, number, number, number])[], shadow: boolean) => {
    const geometry = g.build(), make = (mat: Material) => {
      const o = new InstancedMesh(geometry, mat, list.length);
      list.forEach(([x, y, z, k], i) => o.setMatrixAt(i, m4.makeScale(k, k, k).setPosition(x, y, z)));
      o.frustumCulled = false;
      root.add(o);
      return o;
    };
    make(mats.masonry).castShadow = shadow;
    return make;
  };
  const lampMirror = instances(post, lamps.map(([x, z, k]) => [x, 0, z, k] as const), false);
  if (mats.masonryMirror) lampMirror(mats.masonryMirror).renderOrder = 1;
  instances(tank, tanks, false);

  const el = elevated(-hx - AVENUE - BLOCK - STREET / 2, hz + far);
  const line = new Mesh(el.line.build(), mats.masonry), train = new Mesh(el.train.build(), mats.masonry);
  line.receiveShadow = true;
  train.position.set(-hx - AVENUE - BLOCK - STREET / 2, 0, 0);
  root.add(line, train);

  const reach = Math.max(hx, hz) + 24;
  shared.pools.value?.dispose();
  shared.pools.value = poolMap(lamps, reach);
  shared.reach.value = reach;
  return { root, lamps, train, reach, dispose() { root.traverse((o) => { const m = o as InstancedMesh; m.geometry?.dispose(); if (m.isInstancedMesh) m.dispose(); }); root.removeFromParent(); } };
}

/** Where the lamps' light falls. */
function poolMap(lamps: readonly [number, number, number][], reach: number): CanvasTexture {
  return painted(1024, 1024, (g, w) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, w);
    g.globalCompositeOperation = 'lighter';
    const px = w / 2 / reach;
    for (const [x, z, k] of lamps) {
      const r = 2.1 * k * px, u = w / 2 + x * px, v = w / 2 + z * px, p = g.createRadialGradient(u, v, 0, u, v, r);
      for (const [s, a] of [[0, 0.8], [0.12, 0.55], [0.3, 0.27], [0.6, 0.08], [1, 0]] as const) p.addColorStop(s, `rgba(255,255,255,${a})`);
      g.fillStyle = p; g.fillRect(u - r, v - r, 2 * r, 2 * r);
    }
  }, { data: true, anisotropy: 1 });
}

/** The El: a trestle down one street, and six cars that rattle along it now and then. */
function elevated(x: number, half: number): { line: Mason; train: Mason } {
  const line = new Mason(), top = 2.3, iron = 0.02;
  line.box(x, top - 0.05, 0, 0.94, 0.05, 2 * half, iron * 1.6, M.plain, true, 0.035);
  for (const s of [-1, 1]) {
    line.box(x + s * 0.46, top - 0.16, 0, 0.03, 0.2, 2 * half, iron * 2.4, M.plain, true);
    for (const t of [0.13, 0.33]) line.box(x + s * t, top, 0, 0.016, 0.02, 2 * half, 0.4, M.metal);
  }
  for (let z = -half; z < half; z += 1.8) {
    for (const s of [-1, 1]) { line.box(x + s * 0.4, 0, z, 0.07, top - 0.16, 0.07, iron * 2); line.bar([x + s * 0.4, top - 0.62, z], [x + s * 0.06, top - 0.14, z], 0.03, iron * 2); }
    line.box(x, top - 0.2, z, 0.9, 0.09, 0.05, iron * 2, M.plain, true);
  }
  for (let z = -half; z < half; z += 0.22) line.box(x, top, z, 0.86, 0.008, 0.06, 0.05);
  const train = new Mason(), long = 1.42;
  for (let i = 0; i < 6; i++) {
    const z = (i - 2.5) * 1.5;
    train.box(-0.23, top + 0.06, z, 0.3, 0.13, long, 0.07, M.metal, true);
    train.box(-0.23, top + 0.29, z, 0.3, 0.05, long, 0.07, M.metal);
    train.box(-0.23, top + 0.34, z, 0.2, 0.03, long - 0.06, 0.12, M.metal);
    for (const s of [-1, 1]) for (let k = 0; k < 7; k++) {
      train.quad([-0.23 + s * 0.15, top + 0.19, z + s * long * (0.5 - k / 7)], [0, 0, (-s * long) / 7], [0, 0.1, 0], 0.08, M.shop, [0.05, 0.3, 0.95, 1], 1.4);
    }
  }
  return { line, train };
}
