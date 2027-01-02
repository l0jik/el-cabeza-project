/**
 * The den, 1975: a sunken conversation pit in the middle of a panelled room, a fire going, rain on
 * the glass door. The walls and what stands along them are built once; the pit follows the board's size.
 */
import {
  BufferGeometry, CatmullRomCurve3, CircleGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, PlaneGeometry, QuadraticBezierCurve3, Shape,
  SphereGeometry, TorusGeometry, TubeGeometry, Vector3, type Camera, type Mesh, type ShaderMaterial,
} from 'three';
import { seeded } from '../../scene/kit';
import { block, CEIL, FLOOR, PIT, RX, RZ, SLAB_TOP, SWAGS, type Block } from './light';
import { box, Builder, flat, PIC, put, smoothed, soft, tube, turned, twoSided, type Surface } from './build';

const X = 0, Z = 2, yF = FLOOR, yC = CEIL;
/** Part of a picture by its pixels in the 1024 original, y from the top. */
const cut = (x: number, y: number, w: number, h: number) => [x / 1024, 1 - (y + h) / 1024, w / 1024, h / 1024] as const;

const PANEL: Surface = { pic: PIC.panel, tile: 40, gloss: 0.42, fine: true };
const WALNUT: Surface = { pic: PIC.walnut, tile: 15, along: X, gloss: 0.5, color: 0xf2dcc8 };
const DARK: Surface = { pic: PIC.walnut, tile: 15, along: X, gloss: 0.3, color: 0x6a5040 };
const STONE: Surface = { pic: PIC.stone, tile: 25, gloss: 0.1, fine: true };
const PLASTER: Surface = { pic: PIC.plaster, tile: 12, fine: true };
const CORD: Surface = { pic: PIC.cord, tile: 6.4, along: Z, pile: 0.5 };
const VELVET: Surface = { pic: PIC.velvet, tile: 9, pile: 1.5 };
const BRASS: Surface = { color: 0xd8a94e, gloss: 0.95 };
const CHROME: Surface = { color: 0xdcd8d0, gloss: 1 };
const BLACK: Surface = { color: 0x14100d, gloss: 0.4 };
const GOLD: Surface = { color: 0xd09a34, gloss: 0.6 };
const RUST: Surface = { color: 0xb4551f, gloss: 0.6 };
const GREEN: Surface = { color: 0x6b7536, gloss: 0.6 };
const LEAF: Surface = { color: 0x35561f, gloss: 0.45 };
const BULB: Surface = { color: 0xffe2b4, glow: 5 };

const upright = (s: Surface): Surface => ({ ...s, along: 1 });

/** What never changes: walls and furniture. `furniture` is the part of `blocks` that stands about in the room. */
export async function house(material: ShaderMaterial): Promise<{ meshes: Map<string, Mesh>; blocks: Block[]; furniture: Block[] }> {
  const b = new Builder(), solid = (...args: Parameters<typeof block>) => b.blocks.push(block(...args));
  shell(b, solid);
  const walls = b.blocks.length;
  north(b, solid);
  east(b);
  south(b, solid);
  west(b, solid);
  middle(b, solid);
  const blocks = [...b.blocks];
  return { meshes: await b.finish(material, [...blocks, ...ground(35.7)]), blocks, furniture: blocks.slice(walls) };
}

/** The room's floor as something solid, with the pit cut out of it. */
const ground = (ph: number): Block[] => [
  [-RX, PIT - 4, -RZ, -ph, yF, RZ], [ph, PIT - 4, -RZ, RX, yF, 122], [-ph, PIT - 4, -RZ, ph, yF, -ph], [-ph, PIT - 4, ph, ph, yF, 122],
];

type Solid = (...args: Parameters<typeof block>) => void;

function shell(b: Builder, solid: Solid): void {
  const h = yC - yF, my = (yF + yC) / 2;
  b.add('wallN', flat(RX * 2, h, '+z', 0, my, -RZ), PANEL);
  b.add('wallW', flat(RZ * 2, h, '+x', -RX, my, 0), { pic: PIC.daisies, tile: 27, fine: true });
  for (const s of [-1, 1]) b.add('wallE', flat(RZ - 24, h, '-x', RX, my, s * (RZ + 24) / 2), PANEL);
  b.add('wallE', flat(48, h - 40, '-x', RX, (yF + 40 + yC) / 2, 0), PANEL);
  b.add('wallS', flat(160, h, '-z', -20, my, RZ), PANEL);
  b.add('wallS', flat(22, h, '-z', 89, my, RZ), PANEL);
  b.add('wallS', flat(18, h - 41, '-z', 69, (yF + 41 + yC) / 2, RZ), PANEL);
  b.add('ceiling', flat(RX * 2, RZ * 2, '-y', 0, yC, 0, 6), PLASTER);
  for (let z = -66; z <= 66; z += 22) { b.add('ceiling', box(RX * 2, 3, 3.6, 0, yC - 1.5, z, 5), { ...WALNUT, tile: 16, gloss: 0.3, color: 0xb89a80 }); solid(RX * 2, 3, 3.6, 0, yC - 1.5, z); }
  // Skirting.
  b.add('wallN', box(RX * 2, 2, 0.6, 0, yF + 1, -RZ + 0.3, 6), DARK);
  b.add('wallW', box(0.6, 2, RZ * 2, -RX + 0.3, yF + 1, 0, 6), { ...DARK, along: Z });
  for (const s of [-1, 1]) b.add('wallE', box(0.6, 2, RZ - 24, RX - 0.3, yF + 1, s * (RZ + 24) / 2, 6), { ...DARK, along: Z });
  b.add('wallS', box(158.6, 2, 0.6, -20.7, yF + 1, RZ - 0.3, 6), DARK);
  solid(RX * 2, h, 4, 0, my, -RZ - 2); solid(4, h, RZ * 2, -RX - 2, my, 0); solid(4, h, RZ * 2, RX + 2, my, 0); solid(RX * 2, 4, RZ * 2, 0, yC + 2, 0);
  solid(160, h, 5, -20, my, RZ + 2.5); solid(22, h, 5, 89, my, RZ + 2.5); solid(18, h - 41, 5, 69, (yF + 41 + yC) / 2, RZ + 2.5);
}

function north(b: Builder, solid: Solid): void {
  const add = (g: BufferGeometry, s: Surface) => b.add('wallN', g, s), cz = -RZ + 2.5;
  // The breast, its raised hearth, and the firebox.
  for (const s of [-1, 1]) { add(box(13, yC - yF, 5, s * 15.5, (yF + yC) / 2, cz, 3), STONE); solid(13, yC - yF, 5, s * 15.5, (yF + yC) / 2, cz); }
  add(box(18, yC - yF - 16, 5, 0, (yC + yF + 16) / 2, cz, 3), STONE);
  solid(18, yC - yF - 16, 5, 0, (yC + yF + 16) / 2, cz);
  add(box(54, 3, 8, 0, yF + 1.5, -RZ + 9, 3), STONE);
  add(box(55, 0.7, 9, 0, yF + 3.1, -RZ + 9.2, 3), { color: 0x6b6258, gloss: 0.25, fine: true });
  solid(54, 3.4, 9, 0, yF + 1.7, -RZ + 9);
  const soot: Surface = { pic: PIC.stone, tile: 9, color: 0x3a2c24 };
  add(box(18, 0.4, 5, 0, yF + 2.9, cz, 2), soot);
  add(flat(18, 13, '+z', 0, yF + 9.5, -RZ + 0.3, 2), soot);
  add(flat(5, 13, '+x', -8.95, yF + 9.5, cz, 2), soot); add(flat(5, 13, '-x', 8.95, yF + 9.5, cz, 2), soot);
  // Coals, their grate, and three split logs.
  add(flat(15.5, 5, '+y', 0, yF + 3.2, cz + 0.3), { pic: PIC.odds, part: cut(520, 520, 496, 496), glow: 2.6 });
  for (const x of [-5, -2.5, 0, 2.5, 5]) add(box(0.32, 0.3, 4.2, x, yF + 3.5, -RZ + 3.3), BLACK);
  add(box(12, 0.34, 0.34, 0, yF + 3.6, -RZ + 5.4), BLACK);
  for (const x of [-5.9, 5.9]) add(box(0.36, 1.8, 0.36, x, yF + 4.2, -RZ + 5.4), BLACK);
  log(b, 0, yF + 4.6, -RZ + 3.4, 13, 0.08, 0, 1.05, 7); log(b, -1, yF + 6.3, -RZ + 2.6, 12, -0.12, 0.12, 0.95, 19); log(b, 2, yF + 6, -RZ + 4.1, 9, 0.5, -0.1, 0.88, 31);
  // A rough-hewn beam for a mantel, and what has collected on it.
  add(soft(53, 2.8, 5, 0.35, 0, 3).translate(0, yF + 21.3, -RZ + 7.4), { pic: PIC.beam, tile: 13, along: X, gloss: 0.18, fine: true });
  solid(52, 2.6, 4.6, 0, yF + 21.3, -RZ + 7.3);
  const shelf = yF + 22.7, pot = (x: number, y: number, z: number, h: number, r: number, s: Surface) => add(turned([[0, 0], [r * 0.6, 0], [r, h * 0.3], [r * 0.95, h * 0.5], [r * 0.38, h * 0.82], [r * 0.5, h], [r * 0.36, h], [0, h * 0.8]], 20).translate(x, y, z), s);
  pot(-20, shelf, -RZ + 7.2, 6, 1.7, GOLD); pot(-15.8, shelf, -RZ + 7.4, 3.6, 1.6, RUST); pot(19, shelf, -RZ + 7.2, 7.5, 1.4, GREEN);
  for (const [x, h] of [[13, 4.4], [14.9, 3.2]] as const) { add(tube(0.42, 0.46, h, x, shelf + h / 2, -RZ + 7.4, 12), { color: 0xf0e2c4, gloss: 0.2 }); add(tube(0.9, 0.9, 0.3, x, shelf + 0.15, -RZ + 7.4, 16), BRASS); }
  // The sunburst clock: two lengths of brass ray round a small face.
  for (let i = 0; i < 24; i++) {
    const long = i % 2 === 0, r = long ? 10.6 : 8, a = (i / 24) * 2 * Math.PI;
    add(new CylinderGeometry(0.06, long ? 0.3 : 0.22, r - 2.4, 4).translate(0, (r + 2.4) / 2, 0).rotateZ(a).translate(0, yF + 34, -RZ + 5.35), BRASS);
    add(new SphereGeometry(long ? 0.36 : 0.26, 8, 6).translate(0, r, 0).rotateZ(a).translate(0, yF + 34, -RZ + 5.35), BRASS);
  }
  add(new TorusGeometry(2.9, 0.34, 10, 36).translate(0, yF + 34, -RZ + 5.5), BRASS);
  add(new CircleGeometry(2.8, 32).translate(0, yF + 34, -RZ + 5.55), { pic: PIC.odds, part: cut(512, 0, 512, 512) });
  // Cabinets and books on either side.
  for (const s of [-1, 1]) {
    const cx = s * 40, w = 36, z = -RZ + 3.6;
    add(box(w, 14, 8, cx, yF + 7, -RZ + 4, 4), WALNUT); solid(w, 14, 8, cx, yF + 7, -RZ + 4);
    for (const dx of [-13.2, -4.4, 4.4, 13.2]) {
      add(box(8.3, 11, 0.4, cx + dx, yF + 7.2, -RZ + 8.1, 3), upright({ ...WALNUT, tile: 11 }));
      add(new SphereGeometry(0.34, 10, 8).translate(cx + dx + (dx % 8.8 > 0 ? -1 : 1) * 3.2, yF + 8, -RZ + 8.6), BRASS);
    }
    // Three shelves between the uprights, and a board over them: as wide as the case they lay in one plane with them at every joint.
    for (const y of [14.4, 24, 34, 43]) { const wide = y === 43 ? w : w - 1.6; add(box(wide, 0.8, 7, cx, yF + y, z, 4), WALNUT); solid(wide, 0.8, 7, cx, yF + y, z); }
    for (const x of [s * 22.4, s * 57.6]) { add(box(0.8, 28.6, 7, x, yF + 28.3, z, 4), upright(WALNUT)); solid(0.8, 28.6, 7, x, yF + 28.3, z); }
    [[14.8, 8.9], [24.4, 9.3]].forEach(([y, up], i) => {
      const row = i * 2 + (s > 0 ? 1 : 0), books = flat(w - 5, 8.6, '+z', cx + (i ? s : -s) * 1.6, yF + y + 4.3, -RZ + 5.4, 3);
      // Cut a little below its top, or the feet of the row above it in the sheet are a dotted line under the shelf.
      add(books, { pic: PIC.books, part: cut(0, row * 256 + 4, 1024, 252), gloss: 0.15 });
      // The dark behind them goes on into the shelf above, or the wall shows through a slit between the two.
      add(box(w - 5, up, 4.6, cx + (i ? s : -s) * 1.6, yF + y + up / 2, -RZ + 3), { color: 0x1c120b });
    });
    pot(cx - s * 9, yF + 34.4, z, 6.6, 2.4, s < 0 ? RUST : GOLD); pot(cx + s * 2, yF + 34.4, z, 4.2, 2, GREEN);
    for (let i = 0; i < 5; i++) add(box(4.6 - i * 0.2, 0.8, 3.4, cx + s * 10, yF + 34.8 + i * 0.82, z, 9), { color: [0x7a2e1e, 0xc99a3b, 0x3e5a3a, 0xe2d6ba, 0x2e3e5a][i]!, gloss: 0.15 });
  }
}

/** Split cordwood: lumpy, a little bent, charred underneath. */
function log(b: Builder, x: number, y: number, z: number, length: number, ry: number, rz: number, r0: number, seed: number): void {
  const r = seeded(seed), ph = [r() * 6.3, r() * 6.3, r() * 6.3] as const, bend = (r() - 0.5) * 0.5;
  const rad = (a: number, t: number) => r0 * (1 - 0.06 * t + 0.07 * Math.sin(a * 2 + ph[0]) + 0.05 * Math.sin(a * 3 + ph[1] + t * 1.5) + 0.03 * Math.sin(a * 7 + ph[2]) - 0.12 * Math.max(0, Math.cos(a - ph[0])) ** 4);
  const side = new CylinderGeometry(1, 1, length, 16, 8, true), p = side.getAttribute('position'), uv = side.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const a = uv.getX(i) * 2 * Math.PI, t = p.getY(i) / (length / 2), k = rad(a, t);
    p.setX(i, Math.sin(a) * k + bend * (1 - t * t)); p.setZ(i, Math.cos(a) * k);
    uv.setY(i, uv.getY(i) * (length / 11));
  }
  const lay = (g: BufferGeometry) => g.rotateZ(Math.PI / 2 + rz).rotateY(ry).translate(x, y, z);
  b.add('wallN', lay(smoothed(side)), { pic: PIC.bark, color: 0xd8c4b0 });
  for (const t of [1, -1]) {
    const cap = new CircleGeometry(1, 16), cp = cap.getAttribute('position');
    for (let i = 1; i < cp.count; i++) { const cx = cp.getX(i), cy = cp.getY(i), k = rad((Math.atan2(cx, -t * cy) + 2 * Math.PI) % (2 * Math.PI), t); cp.setXY(i, cx * k, cy * k); }
    b.add('wallN', lay(cap.rotateX((-t * Math.PI) / 2).translate(0, (t * length) / 2, 0)), { pic: PIC.odds, part: cut(0, 0, 512, 512) });
  }
}

function east(b: Builder): void {
  const add = (g: BufferGeometry, s: Surface) => b.add('wallE', g, s), bronze: Surface = { color: 0x4a3826, gloss: 0.7 };
  for (const [z, w] of [[-24, 1.6], [-0.6, 1.4], [0.8, 1.4], [24, 1.6]] as const) add(box(1.6, 40, w, RX - 0.3, yF + 20, z, 8), bronze);
  add(box(1.8, 1.6, 49.6, RX - 0.3, yF + 40.4, 0, 8), bronze); add(box(1.8, 1.2, 49.6, RX - 0.3, yF + 0.6, 0, 8), bronze);
  add(box(0.5, 5, 0.6, RX - 1.5, yF + 18, -2), BRASS);
  // Drapes drawn back in deep folds.
  for (const s of [-1, 1]) {
    const g = new PlaneGeometry(16, 45, 64, 4), p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) / 22.5; p.setZ(i, (Math.sin(x * 2.1) * 0.9 + Math.sin(x * 4.7 + 1) * 0.22) * (1 - 0.25 * y)); p.setX(i, x * (1 - 0.06 * y)); }
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.6, uv.getY(i) * 2.4);
    add(smoothed(g).rotateY(-Math.PI / 2).translate(RX - 2.8, yF + 22.8, s * 31), { pic: PIC.drapes, pile: 0.3, fine: true });
  }
  add(new CylinderGeometry(0.38, 0.38, 84, 10).rotateX(Math.PI / 2).translate(RX - 2.6, yF + 45.6, 0), BRASS);
  for (const z of [-42.4, 42.4]) add(new SphereGeometry(0.9, 12, 10).translate(RX - 2.6, yF + 45.6, z), BRASS);
}

function south(b: Builder, solid: Solid): void {
  const add = (g: BufferGeometry, s: Surface) => b.add('wallS', g, s);
  // The doorway: casing, reveal, a door standing open, and a papered hall with its own light.
  for (const [x, f] of [[60, '+x'], [78, '-x']] as const) { add(flat(5, 41, f, x, yF + 20.5, RZ + 2.5, 4), WALNUT); add(box(1.6, 41, 0.8, x + (x < 69 ? -0.8 : 0.8), yF + 20.5, RZ - 0.4, 6), upright(WALNUT)); }
  add(flat(18, 5, '-y', 69, yF + 41, RZ + 2.5, 4), WALNUT); add(box(21.2, 1.6, 0.8, 69, yF + 41.8, RZ - 0.4, 6), WALNUT);
  const paper: Surface = { pic: PIC.rings, tile: 14, fine: true }, h = yC - yF, my = (yF + yC) / 2;
  add(flat(60, h, '-z', 70, my, RZ + 34), paper); add(flat(29, h, '+x', 40, my, RZ + 19.5), paper); add(flat(29, h, '-x', RX, my, RZ + 19.5), paper);
  add(flat(60, 29, '+y', 70, yF, RZ + 19.5), { pic: PIC.avocado, tile: 17, fine: true, pile: 0.4 }); add(flat(60, 29, '-y', 70, yC, RZ + 19.5), PLASTER);
  add(box(60, 2, 0.6, 70, yF + 1, RZ + 33.7), DARK);
  add(box(17, 13, 1, 73, yF + 25, RZ + 33.5), { ...BRASS, gloss: 0.7 }); add(flat(14.4, 10.4, '-z', 73, yF + 25, RZ + 32.9), { pic: PIC.lake });
  add(new SphereGeometry(3, 18, 8, 0, 6.2832, Math.PI / 2, Math.PI / 2).scale(1, 0.55, 1).translate(69, yC - 0.2, RZ + 18), { ...BULB, glow: 2.4 });
  add(box(1, 40.4, 17.2, 60.9, yF + 20.2, RZ + 13.8, 6), upright(WALNUT)); add(new SphereGeometry(0.6, 12, 8).translate(62, yF + 18.5, RZ + 20.6), BRASS);
  television(b, solid);
  hifi(b, solid);
  // The lake at sundown, in a gilt frame.
  picture(b, 'wallS', 40, 28, 18, yF + 31.5, PIC.lake, 1.2);
}

/** A framed picture on the south wall, or, turned, on the west. */
function picture(b: Builder, group: 'wallS' | 'wallW', w: number, h: number, at: number, y: number, pic: number, rail: number): void {
  const s = group === 'wallS', hang = (g: BufferGeometry, out: number) => (s ? g.rotateY(Math.PI).translate(at, y, RZ - out) : g.rotateY(Math.PI / 2).translate(-RX + out, y, at));
  const frame: Surface = s ? { color: 0xc08a34, gloss: 0.72 } : { ...WALNUT, color: 0x8a6c54 };
  // The uprights a hair inside the crossbars and behind them, or at the corners both lie in one plane.
  const hair = 0.03, side = (w - rail * 1.5) / 2 - hair;
  for (const [fw, fh, x, dy, out] of [[w, rail * 1.5, 0, (h - rail * 1.5) / 2, 0.8], [w, rail * 1.5, 0, (rail * 1.5 - h) / 2, 0.8], [rail * 1.5, h - 2 * hair, side, 0, 0.8 - hair], [rail * 1.5, h - 2 * hair, -side, 0, 0.8 - hair]] as const) b.add(group, hang(soft(fw, fh, 1.6, 0.5, 0, 5).translate(x, dy, 0), out), frame);
  b.add(group, hang(new PlaneGeometry(w - rail * 2.6, h - rail * 2.6, 10, 8), 0.9), { pic, gloss: 0.12, fine: true });
}

/** A gourd in glazed ceramic under a pleated shade that is lit from inside. */
function tableLamp(b: Builder, group: string, x: number, y: number, z: number, s: Surface): void {
  b.add(group, tube(1.7, 1.9, 0.6, x, y + 0.3, z, 24), BRASS);
  b.add(group, turned([[1.5, 0.6], [2.5, 1.9], [2.7, 3], [2.1, 4.4], [1.35, 5.2], [1.6, 6], [1.45, 6.8], [0.6, 7.6], [0.4, 9]], 28).translate(x, y, z), s);
  const shade = new CylinderGeometry(3.3, 5, 6.4, 72, 6, true), p = shade.getAttribute('position'), c: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.014 * (i % 2 ? 1 : -1), v = p.getY(i) / 6.4;
    p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
    const heat = Math.exp(-((v + 0.08) ** 2) * 9) * (i % 2 ? 1 : 0.78) * (0.96 + 0.04 * Math.sin(a * 3));
    c.push(0.42 + 1.55 * heat, 0.22 + 0.93 * heat, 0.075 + 0.4 * heat);
  }
  b.add(group, shade.translate(x, y + 11, z), { glow: 1 });
  shade.setAttribute('tint', new Float32BufferAttribute(c, 3));
  for (const [r, dy] of [[3.32, 14.2], [5.02, 7.8]] as const) b.add(group, new TorusGeometry(r, 0.12, 6, 48).rotateX(Math.PI / 2).translate(x, y + dy, z), { color: 0xffb860, glow: 0.8 });
}

function television(b: Builder, solid: Solid): void {
  const add = (g: BufferGeometry, s: Surface) => b.add('wallS', g, s), x = -40, z = RZ - 7.5, front = RZ - 14;
  solid(36, 22, 13, x, yF + 12, z);
  add(box(34, 2.5, 11, x, yF + 1.25, z + 0.6), DARK);
  add(box(36, 20, 13, x, yF + 12.5, z, 4), WALNUT);
  add(soft(37.4, 1.2, 14, 0.35, 0, 4).translate(x, yF + 23, z - 0.3), WALNUT);
  add(flat(33, 3.8, '-z', x, yF + 5.4, front - 0.05, 4), { pic: PIC.cloth, tile: 5 });
  for (const [dy, w, h, dx] of [[2.1, 34, 0.5, 0], [-2.1, 34, 0.5, 0], [0, 0.5, 3.7, -16.75], [0, 0.5, 3.7, 16.75]] as const) add(box(w, h, 0.5, x + dx, yF + 5.4 + dy, front - 0.1), WALNUT);
  // The tube: a dark bezel, a line of chrome, and bulging grey-green glass, in front of the wood at its rim as well.
  const sx = x + 4.5, sy = yF + 15, ring = (w: number, h: number, r: number, hole: Shape | null) => {
    const s = new Shape();
    s.moveTo(-w / 2 + r, -h / 2).lineTo(w / 2 - r, -h / 2).quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r).lineTo(w / 2, h / 2 - r).quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2)
      .lineTo(-w / 2 + r, h / 2).quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r).lineTo(-w / 2, -h / 2 + r).quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    if (hole) s.holes.push(hole);
    return s;
  };
  const extrude = (s: Shape, depth: number, bevel: number) => new ExtrudeGeometry(s, { depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 6 }).rotateY(Math.PI);
  add(extrude(ring(20.4, 15.4, 1.4, ring(17.4, 12.8, 1.9, null)), 0.7, 0.2).translate(sx, sy, front + 0.1), { ...BLACK, gloss: 0.6 });
  add(extrude(ring(18, 13.4, 2, ring(17.4, 12.8, 1.9, null)), 0.1, 0.08).translate(sx, sy, front - 0.85), CHROME);
  const glass = new PlaneGeometry(17.8, 13.2, 20, 16), p = glass.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, 1.3 * (1 - (p.getX(i) / 8.9) ** 2) * (1 - (p.getY(i) / 6.6) ** 2));
  add(smoothed(glass).rotateY(Math.PI).translate(sx, sy, front - 0.05), { color: 0x1c2420, gloss: 0.78 });
  // Its gold panel: channels, power, the pilot lamp.
  const px = x - 11.75;
  add(flat(8, 14.4, '-z', px, sy, front - 0.1, 3), { pic: PIC.stereo, part: cut(862, 682, 162, 342), gloss: 0.5 });
  for (const [dy, r] of [[3.95, 1.35], [-0.95, 1.35], [-4.4, 0.8]] as const) {
    const knob = (g: BufferGeometry, s: Surface) => b.add(dy < -4 ? 'wallS:power' : 'wallS', g, s);
    knob(new CylinderGeometry(r * 0.86, r, 1, 20).rotateX(-Math.PI / 2).translate(px, sy + dy, front - 0.6), BLACK); knob(box(0.22, r * 1.7, 0.4, px, sy + dy, front - 1.2), CHROME);
  }
  add(new SphereGeometry(0.22, 8, 6).translate(px - 2.4, sy - 4.4, front - 0.2), { color: 0x4a120a, gloss: 0.6 });
  // Rabbit ears, and somebody's holiday in a frame.
  add(soft(4, 1.2, 2.6, 0.5).translate(x + 6, yF + 24.2, z + 1), BLACK);
  for (const [a, l] of [[0.62, 17], [-0.5, 15]] as const) { add(tube(0.07, 0.12, l, 0, l / 2, 0, 6).rotateZ(a).translate(x + 6, yF + 24.6, z + 1), CHROME); add(new SphereGeometry(0.24, 8, 6).translate(0, l, 0).rotateZ(a).translate(x + 6, yF + 24.6, z + 1), CHROME); }
  add(put(box(6, 4.8, 0.4, 0, 2.4, 0), x - 9, yF + 23.6, z - 1.4, 0.24, 0.2), BRASS); add(put(flat(5, 3.8, '-z', 0, 2.4, -0.25), x - 9, yF + 23.6, z - 1.4, 0.24, 0.2), { pic: PIC.lake });
}

function hifi(b: Builder, solid: Solid): void {
  const add = (g: BufferGeometry, s: Surface) => b.add('wallS', g, s), x = 18, z = RZ - 7, front = z - 5, top = yF + 16;
  solid(46, 12, 10, x, yF + 9.5, z);
  add(box(46, 11.8, 10, x, yF + 8.9, z, 4), WALNUT);
  add(box(13, 1.2, 10, 1.5, top - 0.6, z, 4), WALNUT); add(box(17, 1.2, 10, 32.5, top - 0.6, z, 4), WALNUT);
  add(box(16, 1.2, 1.5, 16, top - 0.6, front + 0.75, 4), WALNUT); add(box(16, 1.2, 1.5, 16, top - 0.6, z + 4.25, 4), WALNUT);
  for (const dx of [-3, 39]) for (const dz of [-3.6, 3.6]) add(tube(0.55, 0.32, 3, dx, yF + 1.5, z + dz, 10), DARK);
  for (const dx of [1.8, 34.2]) { add(box(13.4, 10.4, 0.5, dx, yF + 9, front - 0.2, 3), upright({ ...WALNUT, tile: 12 })); add(box(0.5, 2.6, 0.5, dx + (dx < x ? 5.4 : -5.4), yF + 9.4, front - 0.6), BRASS); }
  // The receiver: brushed metal, a lit dial, four knobs.
  add(flat(17, 10.4, '-z', x, yF + 9, front - 0.45, 3), { pic: PIC.stereo, part: cut(0, 0, 512, 312), gloss: 0.4 });
  add(flat(14, 2.5, '-z', x, yF + 12.4, front - 0.5), { pic: PIC.stereo, part: cut(44, 16, 424, 76), glow: 0.75 });
  for (const dx of [-5.5, -2.8, 2.85, 5.5]) add(new CylinderGeometry(0.72, 0.8, 0.8, 20).rotateX(Math.PI / 2).translate(x - dx, yF + 9.2, front - 0.8), CHROME);
  // The turntable, down in the well. Its lid, platter and arm move (see things.ts).
  add(box(15.6, 0.7, 6.8, 16, top - 0.85, z), BLACK); add(tube(3.1, 3.1, 0.5, 13.8, top - 0.25, z, 40), CHROME);
  b.add('wallS:platter', new CircleGeometry(3, 40).rotateX(-Math.PI / 2).translate(13.8, top + 0.02, z), { pic: PIC.stereo, part: cut(8, 520, 496, 496), gloss: 0.5 });
  add(tube(0.6, 0.7, 1, 19.8, top, z + 2.4, 14), BLACK); b.add('wallS:arm', tube(0.1, 0.1, 5.4, 0, 0, 0, 8).rotateX(Math.PI / 2).translate(19.8, top + 0.6, z - 0.3), CHROME); b.add('wallS:arm', box(0.34, 0.26, 0.9, 19.8, top + 0.5, z - 3), BLACK);
  add(put(soft(6.3, 0.14, 6.3, 0.05, 0, 9), 27.4, top + 0.08, z - 0.4, 0.12), { color: 0x2a160c });
  add(put(new PlaneGeometry(6.2, 6.2, 3, 3).rotateX(-Math.PI / 2).rotateY(Math.PI), 27.4, top + 0.17, z - 0.4, 0.12), { pic: PIC.stereo, part: cut(512, 0, 512, 512), gloss: 0.3 });
  add(turned([[0, 0], [1.9, 0], [2.2, 0.25], [2.25, 1], [2.1, 1.15], [1.35, 1.1], [1.1, 0.55], [0, 0.5]], 32).translate(1.8, top, z - 0.6), { color: 0xc4691a, gloss: 0.8 });
  tableLamp(b, 'wallS', 34, top, z - 1, RUST);
  // Speakers; a philodendron on the one, a tenmoku bottle on the other.
  for (const sx of [46, -10]) {
    solid(8, 16, 7.5, sx, yF + 9, z + 0.5);
    add(box(7, 1, 6.5, sx, yF + 0.5, z + 0.5), DARK); add(box(8, 16, 7.5, sx, yF + 9, z + 0.5, 4), upright(WALNUT));
    add(flat(6.6, 14.4, '-z', sx, yF + 9, z - 3.3, 3), { pic: PIC.cloth, tile: 5 });
    for (const [dx, dy, w, h] of [[0, 7.45, 8.04, 0.8], [0, -7.45, 8.04, 0.8], [-3.62, 0, 0.8, 14.1], [3.62, 0, 0.8, 14.1]] as const) add(box(w, h, 0.5, sx + dx, yF + 9 + dy, z - 3.4), WALNUT);
  }
  const vase = [[0, 0], [1.3, 0], [1.5, 0.3], [2.1, 1.3], [2.4, 2.5], [2.3, 3.6], [1.9, 4.7], [1.25, 5.6], [0.72, 6.4], [0.6, 7.1], [0.66, 7.8], [0.9, 8.1], [0.5, 7.8]] as const;
  add(turned(vase.slice(0, 5), 28).translate(-10.4, yF + 17, z + 0.9), { color: 0xcdb48a, gloss: 0.35 }); add(turned(vase.slice(4), 28).translate(-10.4, yF + 17, z + 0.9), { color: 0x4a2412, gloss: 0.8 });
  add(turned([[0, 0], [1.6, 0], [2.2, 0.4], [2.7, 2.6], [2.9, 3.4], [2.5, 3.4], [2.3, 2.9], [0, 2.9]], 24).translate(46, yF + 17, z + 0.5), GOLD);
  const r = seeded(17);
  for (let i = 0; i < 7; i++) {
    const sx = 46 + (i - 3) * 1.1, drop = 5 + r() * 8, line = new CatmullRomCurve3([[46, 20, z + 0.5], [46 + (i - 3) * 0.6, 21.4, z - 1.6], [sx, 19.6, z - 3.9], [sx + r() - 0.5, 17 - drop * 0.5, z - 4.4], [sx + r() * 2 - 1, 17 - drop, z - 4.3]].map(([x1, y1, z1]) => new Vector3(x1, yF + y1!, z1)));
    add(new TubeGeometry(line, 18, 0.07, 4), LEAF);
    for (let k = 1; k < 11; k++) { const at = line.getPoint(k / 11), s = 1.7 - k * 0.07; add(put(leaf(s, s * 0.95, 0.25), at.x, at.y, at.z, Math.PI + (r() - 0.5) * 1.6, 1.9 + r() * 0.7), { ...LEAF, color: k % 3 ? 0x35561f : 0x4a6a28 }); }
  }
  // Records on edge, and one facing out.
  add(put(box(9, 12.4, 0.5, 0, 6.2, 0, 4), 55.4, yF, z - 3.6, -0.5, 0.2), { pic: PIC.stereo, part: cut(512, 512, 330, 158) });
  add(put(flat(12.2, 12.2, '-z', 0, 6.2, 0), 53.8, yF + 0.2, z - 4.6, 0.3, 0.2), { pic: PIC.stereo, part: cut(512, 682, 342, 342), gloss: 0.25 });
}

/** A leaf from its stem along +y, folded a little and falling away towards the tip. */
function leaf(length: number, width: number, droop: number): BufferGeometry {
  const g = new PlaneGeometry(1, 1, 2, 5).translate(0, 0.5, 0), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), w = Math.sin(Math.PI * Math.min(1, y ** 0.75 * 0.985 + 0.015)) * width, x = p.getX(i) * w;
    p.setXYZ(i, x, y * length, -droop * length * y * y + Math.abs(x) * 0.25);
  }
  return twoSided(smoothed(g));
}

function west(b: Builder, solid: Solid): void {
  const add = (g: BufferGeometry, s: Surface) => b.add('wallW', g, s), x = -RX + 5, top = yF + 14.5, run: Surface = { ...WALNUT, along: Z };
  solid(10, 12, 66, x, yF + 8.5, 0);
  add(box(10, 11.6, 66, x, yF + 8.3, 0, 4), run); add(soft(11, 0.9, 67.4, 0.3, 0, 5).translate(x + 0.2, top - 0.2, 0), { ...run, gloss: 0.62 });
  for (let i = 0; i < 5; i++) { const z = (i - 2) * 13; add(box(0.5, 9.6, 12.4, x + 5.1, yF + 8.2, z, 3), upright({ ...WALNUT, tile: 12 })); add(new TorusGeometry(0.9, 0.13, 8, 20).rotateY(Math.PI / 2).translate(x + 5.6, yF + 9, z + (i % 2 ? -1 : 1) * 4.4), BRASS); }
  for (const dz of [-30, 30]) for (const dx of [-4, 4]) add(tube(0.5, 0.3, 2.6, x + dx, yF + 1.3, dz, 8), DARK);
  tableLamp(b, 'wallW', x, top + 0.2, -26, GOLD); tableLamp(b, 'wallW', x, top + 0.2, 26, GOLD);
  picture(b, 'wallW', 40, 28, 0, yF + 33, PIC.abstract, 0.7);
  telephone(b, x + 0.4, top + 0.25, 8);
  // A fern in a macramé hanger.
  const hx = -RX + 10, hz = -RZ + 11, r = seeded(5);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 2 * Math.PI, l = new QuadraticBezierCurve3(new Vector3(hx, yC, hz), new Vector3(hx + Math.cos(a) * 0.4, yC - 14, hz + Math.sin(a) * 0.4), new Vector3(hx + Math.cos(a) * 3.3, yC - 21, hz + Math.sin(a) * 3.3)); add(new TubeGeometry(l, 8, 0.14, 5), { color: 0xd8c49a }); }
  add(turned([[0, 0], [2, 0], [2.9, 1.6], [3.2, 4], [3, 4.2], [2.7, 3.4], [0, 3.4]], 20).translate(hx, yC - 25, hz), RUST);
  for (let i = 0; i < 34; i++) add(put(leaf(8 + r() * 7, 1.5, 0.75), hx, yC - 21.4, hz, r() * 6.3, 0.5 + r() * 0.7), { ...LEAF, gloss: 0.15, color: i % 2 ? 0x4c6a2a : 0x3a5620 });
}

/** A moss-green desk set with a dial. */
function telephone(b: Builder, x: number, y: number, z: number): void {
  const moss: Surface = { color: 0x587658, gloss: 0.62 }, add = (g: BufferGeometry, s: Surface) => b.add('wallW', g.scale(1.3, 1.3, 1.3).translate(x, y, z), s), side = new Shape();
  side.moveTo(-1.65, 0).lineTo(1.7, 0).lineTo(1.7, 0.2).lineTo(0.3, 1.5).quadraticCurveTo(0.1, 1.62, -0.2, 1.62).lineTo(-1.05, 1.6).quadraticCurveTo(-1.65, 1.5, -1.68, 0.9).closePath();
  const body = new ExtrudeGeometry(side, { depth: 3, bevelThickness: 0.24, bevelSize: 0.2, bevelSegments: 3, curveSegments: 6 }).translate(0, 0.2, -1.5), p = body.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * (1 - 0.12 * Math.max(0, p.getY(i))));
  add(body, moss);
  const face = (g: BufferGeometry, lift: number) => g.rotateY(Math.PI / 2).rotateZ(0.82).translate(1.08 + lift * 0.68, 1.1 + lift * 0.73, 0);
  add(face(new CircleGeometry(0.95, 28), 0.17), { color: 0x9db09a, gloss: 0.7 });
  for (let i = 0; i < 10; i++) { const a = 0.3 + i * 0.52; add(face(new CircleGeometry(0.115, 10).translate(Math.cos(a) * 0.68, Math.sin(a) * 0.68, 0), 0.19), { color: 0x2a3a2a }); }
  add(face(new CircleGeometry(0.34, 18), 0.19), { color: 0xeeeade, gloss: 0.3 });
  for (const s of [-1, 1]) {
    add(box(0.5, 0.6, 0.3, -0.4, 2.05, s * 0.6), moss);
    add(turned([[0, 0], [0.5, 0], [0.6, 0.12], [0.56, 0.36], [0.3, 0.52], [0, 0.55]], 18).rotateX(s * 0.36).translate(-0.4, 2.08, s * 1.5), moss);
  }
  add(new TubeGeometry(new CatmullRomCurve3([[-1.4, 2.45], [-0.8, 2.72], [0, 2.78], [0.8, 2.72], [1.4, 2.45]].map(([zz, yy]) => new Vector3(-0.4, yy, zz))), 14, 0.27, 9), moss);
  const line = new CatmullRomCurve3([[-0.4, 2.05, 1.9], [0.2, 1, 2.3], [1.3, 0.17, 2.8], [0.8, 0.17, 3.6], [-0.7, 0.2, 3], [-1.2, 0.36, 1.7]].map(([a, bb, c]) => new Vector3(a, bb, c))), pts: Vector3[] = [];
  for (let i = 0; i <= 300; i++) { const q = line.getPoint(i / 300), a = i * 0.9; pts.push(new Vector3(q.x + Math.cos(a) * 0.09, q.y + Math.sin(a) * 0.09, q.z + Math.cos(a) * 0.06)); }
  add(new TubeGeometry(new CatmullRomCurve3(pts), 420, 0.04, 4), moss);
}

function middle(b: Builder, solid: Solid): void {
  const add = (g: BufferGeometry, s: Surface) => b.add('core', g, s), cx = 70, cz = -40, turnBy = -0.55;
  // A velvet club chair with rolled arms, a table at its elbow with the book, a plaid ottoman.
  const chair = (g: BufferGeometry, s: Surface, x: number, y: number, z: number) => add(put(g.translate(x, y, z), cx, yF, cz, turnBy), s);
  chair(soft(15, 4.4, 14, 1.2), VELVET, 0, 2.9, 0); chair(soft(15, 14, 3.6, 1.6, 0.3), VELVET, 0, 7.6, -5.4);
  for (const s of [-1, 1]) chair(soft(3.4, 9.4, 14, 1.6, 0.2), VELVET, s * 5.9, 5.2, 0);
  chair(soft(8.7, 2.6, 10.6, 1.1, 0.5), VELVET, 0, 6.2, 1.6); chair(soft(8.7, 7.4, 2.8, 1.2, 0.5), VELVET, 0, 10.4, -3.2);
  solid(13, 6, 13, cx, yF + 3.4, cz); solid(12, 9, 6, cx + 2.6, yF + 7, cz - 4.4);
  const table = (g: BufferGeometry, s: Surface) => chair(g, s, -13.5, 0, 0.8);
  table(soft(9.2, 0.8, 9.2, 0.3).translate(0, 10.4, 0), WALNUT); table(soft(7.4, 0.5, 7.4, 0.2).translate(0, 3.2, 0), WALNUT);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) table(tube(0.36, 0.2, 10, sx * 3.7, 5, sz * 3.7, 10), upright(WALNUT));
  const book = (g: BufferGeometry, s: Surface) => table(put(g, 0.4, 10.8, -0.2, 0.32), s);
  book(box(3.8, 0.9, 4.75, 0, 0.45, 0), { color: 0xd8c49a }); book(new PlaneGeometry(3.86, 4.8, 2, 2).rotateX(-Math.PI / 2).translate(0, 0.92, 0), { pic: PIC.odds, part: cut(2, 514, 406, 508), gloss: 0.2 });
  add(put(soft(10, 5, 9, 1.4, 0.4), cx - 11, yF + 2.5, cz + 14, -0.3), { pic: PIC.plaid, tile: 6, pile: 0.2 });
  solid(9, 4.6, 8, cx - 11, yF + 2.4, cz + 14);
  // The arc lamp: marble, chrome, a dome over the chair.
  add(soft(5, 4, 5, 0.3).translate(84, yF + 2, -46), { color: 0xe8e0d2, gloss: 0.6 });
  add(new TubeGeometry(new QuadraticBezierCurve3(new Vector3(84, yF + 4, -46), new Vector3(86, yF + 48, -42), new Vector3(66, yF + 34, -31)), 32, 0.32, 8), CHROME);
  add(new SphereGeometry(4.2, 28, 10, 0, 6.2832, 0, Math.PI / 2).translate(66, yF + 29.8, -31), CHROME);
  add(new CircleGeometry(3.7, 24).rotateX(Math.PI / 2).translate(66, yF + 29.9, -31), BULB);
  // A rubber plant by the glass.
  const r = seeded(38);
  add(turned([[0, 0], [2.6, 0], [3.4, 1], [3.9, 5.6], [4.1, 6], [3.6, 6], [3.3, 5.2], [0, 5.2]], 26).translate(90, yF, 40), GREEN);
  for (let s = 0; s < 3; s++) {
    const lean = 0.1 + s * 0.05, a0 = s * 2.1, h = 22 - s * 4, tip = (t: number) => new Vector3(90 + Math.cos(a0) * lean * h * t * t, yF + 5 + h * t, 40 + Math.sin(a0) * lean * h * t * t);
    add(new TubeGeometry(new CatmullRomCurve3([0, 0.35, 0.7, 1].map(tip)), 10, 0.28, 6), { color: 0x5a4630 });
    for (let i = 2; i < 13; i++) { const at = tip(i / 12); add(put(leaf(6.4 - i * 0.17, 2.7, 0.3), at.x, at.y, at.z, i * 2.4 + s + r() * 0.4, 1.25 - i * 0.055), { ...LEAF, gloss: 0.72, color: 0x2c4a20 }); }
  }
  // Two amber globes on their cords, over the pit.
  for (const { at } of SWAGS) {
    add(new SphereGeometry(3.4, 32, 20).translate(at.x, at.y, at.z), { color: 0xffc89e, glow: 1.6 });
    add(tube(1.3, 1.7, 1.5, at.x, at.y + 3.5, at.z, 20), BRASS);
    add(tube(0.13, 0.13, 60, at.x, at.y + 34, at.z, 6), BLACK);
  }
}

export interface Pit { meshes: Map<string, Mesh>; half: number }
const SEAT = 12, SEAT_TOP = PIT + 8, BACK = 10, DEEP = 4;

/** The floor and the sunken seats round a table `table` wide. */
export async function pit(material: ShaderMaterial, furniture: readonly Block[], table: number): Promise<Pit> {
  const b = new Builder(), ph = table / 2 + 22, shag: Surface = { pic: PIC.avocado, tile: 17, pile: 0.5, fine: true }, rust: Surface = { ...shag, pic: PIC.rust };
  // The carpet ends under the wooden rim, and the panelling at the rim's underside: in the rim's own face either would show as a thread.
  const under = ph + 1.3, xs = [-RX, -under, under, RX], zs = [-RZ, -under, under, RZ];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== 1 || j !== 1) b.add('floor', flat(xs[i + 1]! - xs[i]!, zs[j + 1]! - zs[j]!, '+y', (xs[i]! + xs[i + 1]!) / 2, yF, (zs[j]! + zs[j + 1]!) / 2, 4), shag);
  b.add('floor', flat(18, 5, '+y', 69, yF, RZ + 2.5), shag);
  b.add('floor', flat(ph * 2, ph * 2, '+y', 0, PIT, 0, 2.5), rust);
  const deep = yF - 0.1 - PIT, my = PIT + deep / 2;
  b.add('floor', flat(ph * 2, deep, '-x', ph, my, 0, 3), PANEL);
  for (const [f, x, z] of [['+z', 0, -ph], ['-z', 0, ph], ['+x', -ph, 0]] as const) b.add('floor', flat(ph * 2, deep, f, x, my, z, 6), { ...PANEL, fine: false });
  for (const s of [-1, 1]) {
    b.add('floor', box(ph * 2 + 5.2, 0.8, 2.6, 0, yF + 0.3, s * (ph + 1.3), 5), { ...WALNUT, gloss: 0.6 });
    b.add('floor', box(2.6, 0.8, ph * 2, s * (ph + 1.3), yF + 0.3, 0, 5), { ...WALNUT, along: Z, gloss: 0.6 });
  }
  // Two steps up to the glass. Their wooden edge stands out at the ends, or it would be in one plane with the carpet.
  for (const [x, h] of [[ph - 9, 2.4], [ph - 3, 4.8]] as const) { b.add('floor', box(6, h, 22, x, PIT + h / 2, 0, 2.5), rust); b.add('floor', box(0.9, 0.5, 22.2, x - 2.6, PIT + h + 0.1, 0, 4), { ...WALNUT, along: Z }); b.blocks.push(block(6, h, 22, x, PIT + h / 2, 0)); }
  // Seats along three sides, backs against the pit's walls, piped along their front edges.
  const run = (length: number, each: (at: number, w: number, i: number, n: number) => void) => { const n = Math.max(2, Math.round(length / 15)); for (let i = 0; i < n; i++) each(-length / 2 + (length / n) * (i + 0.5), length / n - 0.35, i, n); };
  const across: Surface = { ...CORD, along: X }, seat = (group: string, g: BufferGeometry, s: Surface) => b.add(group, g, { ...s, fine: true });
  for (const [group, s] of [['sofaN', -1], ['sofaS', 1]] as const) {
    seat(group, box(ph * 2, 4.6, SEAT, 0, PIT + 2.3, s * (ph - SEAT / 2), 4), CORD);
    run(ph * 2, (x, w) => {
      seat(group, soft(w, 3.7, SEAT - 0.4, 1.3, 0.5).translate(x, SEAT_TOP - 1.7, s * (ph - SEAT / 2)), CORD);
      seat(group, put(soft(w, BACK, DEEP, 1.5, 0.7), x, SEAT_TOP + BACK / 2 - 0.3, s * (ph - DEEP / 2 - 0.5), 0, s * 0.07), CORD);
    });
    b.blocks.push(block(ph * 2 - 1, 7, SEAT - 1, 0, PIT + 3.5, s * (ph - SEAT / 2)), block(ph * 2 - 1, BACK - 1, DEEP - 1.4, 0, SEAT_TOP + BACK / 2 - 0.5, s * (ph - DEEP / 2)));
  }
  seat('sofaW', box(SEAT, 4.6, ph * 2 - SEAT * 2, -ph + SEAT / 2, PIT + 2.3, 0, 4), across);
  run(ph * 2 - SEAT * 2, (z, w, i, n) => {
    const reach = i === 0 ? -7.2 : i === n - 1 ? 7.2 : 0;
    seat('sofaW', soft(SEAT - 0.4, 3.7, w, 1.3, 0.5).translate(-ph + SEAT / 2, SEAT_TOP - 1.7, z), across);
    seat('sofaW', soft(DEEP, BACK, w + Math.abs(reach), 1.5, 0.7).rotateZ(0.07).translate(-ph + DEEP / 2 + 0.5, SEAT_TOP + BACK / 2 - 0.3, z + reach / 2), across);
  });
  b.blocks.push(block(SEAT - 1, 7, ph * 2 - SEAT * 2, -ph + SEAT / 2, PIT + 3.5, 0), block(DEEP - 1.4, BACK - 1, ph * 2 - 10, -ph + DEEP / 2, SEAT_TOP + BACK / 2 - 0.5, 0));
  const pillow = (group: string, pic: number, x: number, z: number, ry: number, tilt = 0.32) => {
    const g = soft(7, 7, 1.6, 0.8, 1), p = g.getAttribute('position'), uv = g.getAttribute('uv');
    // Drawn out into four soft corners.
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 3.5, v = p.getY(i) / 3.5, k = 0.92 + 0.1 * u * u * v * v; p.setXY(i, p.getX(i) * k, p.getY(i) * k); uv.setXY(i, u / 2.06 + 0.5, v / 2.06 + 0.5); }
    b.add(group, put(g, x, SEAT_TOP + 3.7, z, ry, -tilt), { pic, pile: 0.3 });
  };
  pillow('sofaN', PIC.bloom, -ph * 0.55, -ph + 7, 0.15); pillow('sofaN', PIC.zigzag, ph * 0.35, -ph + 7, -0.2);
  pillow('sofaS', PIC.zigzag, -ph * 0.3, ph - 7, Math.PI + 0.1); pillow('sofaS', PIC.bloom, ph * 0.6, ph - 7, Math.PI - 0.25); pillow('sofaW', PIC.bloom, -ph + 7, ph * 0.12, Math.PI / 2 + 0.2);
  // The table's plinth; its top is lit with the board.
  const h = SLAB_TOP - 1.1 - PIT;
  b.add('floor', box(table - 6, h, table - 6, 0, PIT + h / 2, 0, 4), { ...WALNUT, color: 0x9a7a62 });
  b.blocks.push(block(table - 6, h, table - 6, 0, PIT + h / 2, 0), block(table, 1.1, table, 0, SLAB_TOP - 0.55, 0));
  return { meshes: await b.finish(material, [...furniture, ...ground(ph), ...b.blocks]), half: ph };
}

/** Whatever the camera has gone behind steps aside; from across the room the seats stay, or they would leave a hole. */
export function stepAside(root: Group, camera: Camera, half: number): void {
  const { x, y, z } = camera.position, back = SEAT_TOP + BACK + 0.5, inner = half - DEEP - 0.3, edge = half - SEAT;
  const blocks = (out: number, along: number): boolean => {
    if (out <= edge || out - inner > 22) return false;
    const passes = (at: number, top: number) => (y * at) / out < top && Math.abs((along * at) / out) < half + 2;
    return (out > inner && passes(inner, back)) || passes(edge, SEAT_TOP + 0.5);
  };
  for (const o of root.children) {
    switch (o.userData['side'] as string | undefined) {
      case 'sofaN': o.visible = !blocks(-z, x); break;
      case 'sofaS': o.visible = !blocks(z, x); break;
      case 'sofaW': o.visible = !blocks(-x, z); break;
      case 'wallN': o.visible = z > -RZ + 6; break;
      case 'wallS': o.visible = z < RZ - 6; break;
      case 'wallE': o.visible = x < RX - 6; break;
      case 'wallW': o.visible = x > -RX + 6; break;
      case 'ceiling': o.visible = y < CEIL - 3; break;
    }
  }
}
