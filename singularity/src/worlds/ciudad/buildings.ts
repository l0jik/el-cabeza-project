/** The pieces: each a building at its exact size in the game, whites and pale stone against slate and dark glass. */
import { DoubleSide, Mesh, MeshStandardMaterial, SphereGeometry, type BufferGeometry, type ColorRepresentation } from 'three';
import type { Piece, Player } from '../../core/types';
import { hash, seeded } from '../../scene/kit';
import { CUBE, DISC } from '../../scene/layout';
import { release, shared } from '../../scene/looks';
import type { PieceLook } from '../../scene/world';
import { Mason, builtLook, masonry, masses, type Flat, type Hour, type Massing, type V3, type Wall } from './massing';

interface Family { walls: string[]; glass: string[]; accents: string[]; slab: string; roof: string; plant: string; tower: string; frame: string; door: string; stone: string; steel: string }
const FAMILY: Record<Player, Family> = {
  light: {
    walls: ['#e2dfd8', '#e8e6e0', '#dadad4', '#d8dde0', '#e0dace'], glass: ['#6b8798', '#7793a4', '#647f90'], accents: ['#b8c4cc', '#a8b6c0', '#c9ccc6', '#d6c9ae'],
    slab: '#eae8e3', roof: '#d0cfc8', plant: '#b4b7b7', tower: '#86a0b2', frame: '#f4f5f3', door: '#8c7a60', stone: '#eceae3', steel: '#e9ecee',
  },
  dark: {
    walls: ['#5b7086', '#526880', '#667a8b', '#4d637a', '#5a6d7e'], glass: ['#2c4054', '#344a5e', '#2f4459'], accents: ['#64788a', '#566878', '#74848f', '#2c3a48'],
    slab: '#4d6175', roof: '#4a5b6b', plant: '#6e7f8d', tower: '#3f627f', frame: '#4f6479', door: '#7d6c55', stone: '#3f4e5d', steel: '#8b9aa8',
  },
};
const MODELS = ['sections', 'grid', 'fins', 'balcony', 'curtain'] as const;
/** Draws the models so that a side's standard five all differ, and each from its opposite number. */
const SEED = 265;
const LOBBY = 0.13;

export class Builder {
  readonly material: MeshStandardMaterial;
  readonly #dome: Record<Player, MeshStandardMaterial>;
  constructor(readonly hour: Hour) {
    this.material = masonry({ hour, roughness: 0.78, gloss: 0.1, mirror: 0.45, sheen: 1, level: 1.9, dusk: 0.8,
      // The pieces are the best-lit houses in town: homes on one side, warm; offices and homes on the other.
      lit: 'mix(windowPlan(surf.z, win.x, win.y, win.z, win.w, 1., .8, 1.), officeLight(hp(surf.z, 5.)) * .1, .22)',
    });
    const dome = (color: ColorRepresentation) => new MeshStandardMaterial({ color, roughness: 0.06, metalness: 0.6, transparent: true, opacity: 0.42, side: DoubleSide, depthWrite: false, emissive: 0xffdca0, emissiveIntensity: 0 });
    this.#dome = { light: dome('#bcd2de'), dark: dome('#6d8496') };
  }

  /** Follows the hour. */
  dusk(night: number): void { for (const m of Object.values(this.#dome)) m.emissiveIntensity = 0.9 * night; }

  look(p: Piece): PieceLook {
    const family = FAMILY[p.owner], id = hash(`${p.id}:${SEED}`), glow = { select: '#ffd010', halo: 0.075 };
    if (p.type === 'cabeza') {
      const g = shared('ciudad-dome', () => new SphereGeometry(0.232, 40, 14, 0, 2 * Math.PI, 0, Math.PI / 2).scale(1, 0.86, 1)), dome = new Mesh(g, this.#dome[p.owner]);
      dome.position.y = -DISC.height / 2 + 0.158;
      return builtLook(p, rotunda(family, p.owner), this.material, { ...glow, extra: [dome], dispose: () => release(g) });
    }
    return builtLook(p, building(p, family, id), this.material, glow);
  }

  dispose(): void { this.material.dispose(); this.#dome.light.dispose(); this.#dome.dark.dispose(); }
}

function building(p: Piece, f: Family, id: number): BufferGeometry {
  const m = masses(p), pick = <T>(list: readonly T[], shift: number): T => list[(id >>> shift) % list.length]!;
  const b = new Mason(id % 991), wall = pick(f.walls, 7), glass = pick(f.glass, 11), accent = pick(f.accents, 15), tower = p.type === 'block1x3' || p.type === 'block1x4', model = tower ? 'tower' : pick(MODELS, 3);
  for (const w of m.walls) {
    const foot = w.grounded ? LOBBY : 0, up = { from: foot };
    if (w.grounded) lobby(b, w, f, model === 'grid' ? wall : f.slab);
    if (model === 'tower') {
      b.panes(w, { bays: 5, floors: 6, pane: [0.045, 0.1, 0.955, 0.975], depth: 0.006, wall: f.frame, glass: f.tower, ...up, tint: (u, v) => ((u * 7 + v * 13 + id) % 9 === 0 ? glass : undefined) });
      for (const e of [0, 1]) if (w.corners[e]) b.bar(w, e ? w.width - 0.03 : 0, foot, e ? w.width : 0.03, w.height, 0, 0.008, f.frame);
    } else if (model === 'curtain') {
      b.panes(w, { bays: 6, floors: 4, pane: [0.04, 0.3, 0.96, 0.97], depth: 0.008, wall: f.slab, glass, ...up, band: () => accent });
      ribs(b, w, 6, foot, 0.012, 0.014, f.slab);
    } else if (model === 'grid') {
      b.panes(w, { bays: 5, floors: 4, pane: [0.2, 0.2, 0.8, 0.8], depth: 0.034, wall, glass, ...up });
      b.bar(w, 0, w.height - 0.03, w.width, w.height, 0, 0.014, f.slab);
    } else if (model === 'fins') {
      b.panes(w, { bays: 6, floors: 4, pane: [0, 0.14, 1, 0.92], depth: 0.02, post: 0.03, wall: accent, glass, ...up });
      ribs(b, w, 6, foot, 0.022, 0.036, wall);
      for (const y of [foot, w.height - 0.036]) b.bar(w, 0, y, w.width, y + 0.036, 0, 0.036, wall);
    } else if (model === 'balcony') {
      b.panes(w, { bays: 4, floors: 4, pane: [0.05, 0.1, 0.95, 0.9], depth: 0.03, wall, glass, ...up });
      storeys(w, foot, (y) => {
        b.bar(w, 0, y - 0.012, w.width, y + 0.012, 0, 0.034, f.slab);
        b.bar(w, 0.01, y + 0.012, w.width - 0.01, y + 0.062, 0.026, 0.031, accent, true);
      });
    } else {
      // Storeys in unequal groups, a deep shadow line between one group and the next.
      b.panes(w, { bays: 6, floors: 4, pane: [0, 0.34, 1, 0.88], depth: 0.024, post: 0.036, wall, glass, ...up, band: (u, v) => ((u * 3 + v * 2 + id) % 7 === 0 ? accent : undefined) });
      let k = 0;
      storeys(w, foot, (y) => { if ([1, 0, 1, 0, 0, 1][k++ % 6]) b.bar(w, 0, y - 0.018, w.width, y + 0.018, 0, 0.03, f.slab); });
      b.bar(w, 0, w.height - 0.04, w.width, w.height, 0, 0.03, f.slab);
    }
  }
  // The lowest a hair further down than the feet of the posts, which a roll shows from below; and a rim as high as that hair, or one looked in over it.
  for (const u of m.unders) {
    b.slab(u, 0, u.level ? f.slab : f.roof, u.level ? 0 : -0.002);
    if (!u.level) b.box(u.x, u.y - 0.002, u.z, u.x + u.w, u.y, u.z + u.d, f.roof, 'xXzZ');
  }
  roofs(b, m, f, id, tower);
  return b.geometry();
}

/** Called with the height of every floor above the first. */
function storeys(w: Wall, foot: number, at: (y: number) => void): void {
  const n = Math.round((w.height - foot) / (CUBE / 4));
  for (let i = 1; i < n; i++) at(foot + (i * (w.height - foot)) / n);
}

function ribs(b: Mason, w: Wall, bays: number, foot: number, wide: number, out: number, color: ColorRepresentation): void {
  // At a corner a hair in from it: flush with it, a rib would stand in the plane of the low wall on a part further down.
  const n = Math.round(w.width / (CUBE / bays)), from = w.corners[0] ? 0.002 : 0, to = w.width - wide - (w.corners[1] ? 0.002 : 0);
  for (let i = 0; i <= n; i++) { const a = Math.min(to, Math.max(from, (i * w.width) / n - wide / 2)); b.bar(w, a, foot, a + wide, w.height, 0, out, color); }
}

/** The street door: glass set back under the building, lit behind. */
function lobby(b: Mason, w: Wall, f: Family, frame: ColorRepresentation): void {
  const n = Math.max(1, Math.round(w.width / (CUBE / 3))), s = w.width / n, back = -0.045, top = LOBBY - 0.016;
  b.panel(w, 0, top, w.width, LOBBY, frame);
  // Its floor is a low step: level with the pavement it would be in one place with it.
  const step = 0.006;
  b.reveal(w, 0, step, w.width, top, 0, back, frame);
  b.panel(w, 0, 0, w.width, step, frame);
  // A post at an outward corner is as thick as the door is deep, or the neighbour's glass would show beside it.
  const left = w.corners[0] ? -back : 0, right = w.width - (w.corners[1] ? -back : 0);
  for (let i = 0; i <= n; i++) { const a = i === 0 ? 0 : Math.min(right, i * s - 0.015), e = i === n ? w.width : Math.max(left, i * s + 0.015); b.bar(w, i === n ? Math.min(a, w.width - 0.03) : a, 0, i === 0 ? Math.max(e, 0.03) : e, top, back, 0, frame); }
  b.glow = 0.45;
  b.glass = 0.4;
  b.panel(w, left, 0, right, top, f.door, back);
  b.glass = 0;
  b.glow = 0;
}

/** The roofs: a parapet, a machine room, ducts, now and then a garden or a mast. */
function roofs(b: Mason, m: Massing, f: Family, id: number, tower: boolean): void {
  const random = seeded(id);
  // Not as thick as a rib is wide: where two cubes touch along an edge, the one would stand in the other's plane.
  b.parapet(m, 0.03, 0.025, f.slab);
  const largest = [...m.roofs].sort((a, c) => c.level - a.level || c.w * c.d - a.w * a.d)[0]!;
  for (const r of m.roofs) {
    b.slab(r, 0, f.roof);
    // The membrane's joints.
    const step = CUBE / 2, along = r.w >= r.d;
    for (let a = step; a < (along ? r.w : r.d) - 0.05; a += step) {
      if (along) b.box(r.x + a - 0.003, r.y, r.z + 0.022, r.x + a + 0.003, r.y + 0.002, r.z + r.d - 0.022, f.plant, 'Y');
      else b.box(r.x + 0.022, r.y, r.z + a - 0.003, r.x + r.w - 0.022, r.y + 0.002, r.z + a + 0.003, f.plant, 'Y');
    }
    if (r === largest && !tower) machineRoom(b, r, f, random);
    else if (!tower) for (let i = 0; i < 2; i++) unit(b, r, f, random);
  }
  if (tower && m.levels >= 3) {
    const { x, z, w, d, y } = largest, i = 0.1;
    b.glow = 0.9;
    b.box(x + i, y, z + i, x + w - i, y + 0.085, z + d - i, '#f6e8c8', 'xXzZ');
    b.glow = 0;
    b.box(x + i - 0.015, y + 0.085, z + i - 0.015, x + w - i + 0.015, y + 0.1, z + d - i + 0.015, f.frame);
    b.drum(x + w / 2, y + 0.1, z + d / 2, 0.012, 0.005, 0.34, f.steel, 6);
    b.glow = 2.4;
    b.drum(x + w / 2, y + 0.44, z + d / 2, 0.013, 0.013, 0.022, '#e02a1c', 8);
    b.glow = 0;
  }
}

function machineRoom(b: Mason, r: Flat, f: Family, random: () => number): void {
  const w = Math.min(r.w, r.d * 1.4) * 0.34, d = Math.min(r.d, r.w * 1.4) * 0.3, x = r.x + r.w * (0.32 + 0.3 * random()), z = r.z + r.d * (0.34 + 0.28 * random()), h = 0.1;
  b.box(x - w / 2, r.y, z - d / 2, x + w / 2, r.y + h, z + d / 2, f.plant);
  b.box(x - w / 2 - 0.008, r.y + h, z - d / 2 - 0.008, x + w / 2 + 0.008, r.y + h + 0.012, z + d / 2 + 0.008, f.slab);
  for (let i = 0; i < 2 + Math.floor(r.w * r.d); i++) unit(b, r, f, random);
  if (r.level > 1) b.drum(x + w / 4, r.y + h, z, 0.005, 0.003, 0.2, f.steel, 5);
}

function unit(b: Mason, r: Flat, f: Family, random: () => number): void {
  const x = r.x + 0.1 + random() * (r.w - 0.2), z = r.z + 0.1 + random() * (r.d - 0.2), w = 0.03 + 0.03 * random(), d = 0.03 + 0.02 * random();
  b.box(x - w, r.y, z - d, x + w, r.y + 0.03, z + d, f.slab);
  b.drum(x, r.y + 0.03, z, d * 0.7, d * 0.7, 0.006, f.plant, 10);
}

/** The Cabeza: a round stone hall under a glass dome ribbed in steel. */
function rotunda(f: Family, side: Player): BufferGeometry {
  const b = new Mason(side === 'dark' ? 41 : 29), y = -DISC.height / 2, n = 24, r = 0.375, high = 0.142;
  b.drum(0, y, 0, DISC.radius, DISC.radius, 0.012, f.plant, 48);
  const foot = (i: number): [number, number, number] => { const a = (i / 48) * 2 * Math.PI; return [Math.sin(a) * DISC.radius, y, Math.cos(a) * DISC.radius]; };
  for (let i = 0; i < 48; i += 2) b.quad([0, y, 0], foot(i + 2), foot(i + 1), foot(i), f.plant);
  b.drum(0, y + 0.012, 0, DISC.radius - 0.026, DISC.radius - 0.026, 0.01, f.slab, 48);
  // Each of the hall's bays is a flat wall of its own, two windows high.
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI, half = Math.tan(Math.PI / n) * r, s = Math.sin(a), c = Math.cos(a);
    const w: Wall = { face: (Math.floor((i * 4) / n) as Wall['face']), at: [s * r - c * half, y + 0.022, c * r + s * half], right: [c, 0, -s], out: [s, 0, c], width: 2 * half, height: high, level: 0, first: 0, across: 1, grounded: true, topped: true, corners: [false, false] };
    b.panes(w, { bays: 1, floors: 2, unit: 2 * half, pane: [0.24, 0.1, 0.76, 0.94], depth: 0.016, wall: f.stone, glass: f.glass[0]!, from: 0, to: high });
    b.bar(w, 0, 0, 0.012, high, 0, 0.012, f.slab);
  }
  const top = y + 0.022 + high;
  b.drum(0, top, 0, r + 0.022, r + 0.022, 0.014, f.slab, 48);
  for (let i = 0; i < 48; i++) { const e = (k: number, d: number): [number, number, number] => { const a = (k / 48) * 2 * Math.PI; return [Math.sin(a) * d, top, Math.cos(a) * d]; }; b.quad(e(i + 1, r - 0.02), e(i + 1, r + 0.022), e(i, r + 0.022), e(i, r - 0.02), f.slab); }
  b.drum(0, top + 0.014, 0, 0.262, 0.25, 0.018, f.slab, 40);
  for (let i = 0; i < 48; i++) { const a = (i / 48) * 2 * Math.PI; b.drum(Math.sin(a) * (r + 0.01), top + 0.014, Math.cos(a) * (r + 0.01), 0.0025, 0.0025, 0.028, f.steel, 4); }
  for (let i = 0; i < 48; i++) {
    const p = (k: number, h: number): [number, number, number] => { const a = (k / 48) * 2 * Math.PI; return [Math.sin(a) * (r + 0.012), top + 0.014 + h, Math.cos(a) * (r + 0.012)]; };
    b.quad(p(i, 0.025), p(i + 1, 0.025), p(i + 1, 0.031), p(i, 0.031), f.steel);
    b.quad(p(i + 1, 0.025), p(i, 0.025), p(i, 0.031), p(i + 1, 0.031), f.steel);
  }
  // The dome's ribs and rings, seen from inside too, through the glass; and the light well in it.
  const rib = (...[p, q, s, t]: [V3, V3, V3, V3]): void => { b.quad(p, q, s, t, f.steel); b.quad(t, s, q, p, f.steel); };
  const R = 0.236, base = top - 0.006, on = (t: number, a: number, k = 1): [number, number, number] => [Math.sin(a) * Math.sin(t) * R * k, base + Math.cos(t) * R * 0.86 * k, Math.cos(a) * Math.sin(t) * R * k];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 2 * Math.PI;
    for (let k = 0; k < 10; k++) {
      const t0 = 0.16 + (k / 10) * 1.4, t1 = 0.16 + ((k + 1) / 10) * 1.4, e0 = 0.0042 / (R * Math.sin(t0)), e1 = 0.0042 / (R * Math.sin(t1));
      rib(on(t1, a - e1), on(t1, a + e1), on(t0, a + e0), on(t0, a - e0));
    }
  }
  for (const t of [1.24, 0.88, 0.52]) for (let i = 0; i < 40; i++) { const a = (i / 40) * 2 * Math.PI, c = ((i + 1) / 40) * 2 * Math.PI; rib(on(t + 0.012, a), on(t + 0.012, c), on(t - 0.012, c), on(t - 0.012, a)); }
  b.drum(0, base + R * 0.86 * Math.cos(0.16), 0, 0.04, 0.034, 0.012, f.steel, 16);
  b.glow = 0.8;
  b.drum(0, top + 0.032, 0, 0.03, 0.075, 0.15, '#f3e3c2', 20);
  b.drum(0, top + 0.028, 0, 0.225, 0.225, 0.003, side === 'dark' ? '#9aa39f' : '#e6d9be', 32);
  b.glow = 0;
  return b.geometry();
}
