/** The sales floor of Big Glutts, a weeknight in the fall of 1975: shelving, signs, displays, walls. */
import { type BufferGeometry, type CanvasTexture, IcosahedronGeometry, TorusGeometry } from 'three';
import { painted, seeded } from '../../scene/kit';
import { GOODS, SLEEVES, STRIPES, type Atlas, type Shelf } from './atlas';
import { Mesher } from './mesher';
import { AISLE, BACK, CEIL, EAST, FLOOR, FRONT, RUN } from './plan';

export interface Store {
  room: BufferGeometry;
  /** Where things stand on the floor: red = their shade, green = something tall that hides reflections. */
  shade: CanvasTexture;
}
const Y = FLOOR, OVERSTOCK = '#a08a66', STEEL = '#a9a08e', ENAMEL = '#d2c7ae', KICK = '#4a3a2c';
const QUARTERS: readonly (readonly [Shelf, number, number])[] = [['games', 1, -1], ['toys', -1, -1], ['sound', 1, 1], ['home', -1, 1]];

export function buildStore(atlas: Atlas, runs: number, near: number): Store {
  const { cell } = atlas, m = new Mesher(cell('white')), r = seeded(1975), feet: { x: number; z: number; w: number; d: number; dark: number; reach: number; tall: boolean }[] = [];
  const stand = (x: number, z: number, w: number, d: number, dark = 0.5, reach = 7, tall = false) => feet.push({ x, z, w, d, dark, reach, tall });
  const pick = (n: number) => Math.floor(r() * n);

  /** Fills one shelf, as a stock boy would: the same thing side by side, then the next. */
  const stock = (shelf: Shelf, x: number, y: number, z: number, wide: number, room: number, yaw: number, full: boolean) => {
    const c = Math.cos(yaw), s = Math.sin(yaw), list = GOODS[shelf], without = full ? 'b' : 'blrt', under = 0.8;
    let a = -wide / 2 + 0.3;
    while (a < wide / 2 - 3) {
      if (r() < 0.07) { a += 3 + 3 * r(); continue; }
      const records = shelf === 'sound' && r() < 0.5, stacked = shelf === 'games' && r() < 0.62, i = pick(list.length), b = list[i]!;
      const w = records ? 6.2 : stacked ? 8.6 : 5 + 2.4 * r(), h = records ? 6.2 : Math.min(room - 0.5, shelf === 'games' ? 5.4 : 4.6 + 2 * r()), many = records ? 1 : stacked ? 1 + pick(2) : 1 + pick(3), d = records ? 3 : 4.6;
      for (let n = 0; n < many && a + w < wide / 2; n++, a += w + 0.25) {
        const mid = a + w / 2, back = -0.2 - 0.9 * r() - d / 2, px = x + mid * c + back * s, pz = z - mid * s + back * c, turn = yaw + (r() - 0.5) * 0.05;
        if (records) m.box(px, y, pz, w, h, d, { yaw: turn, front: cell(`sleeve-${pick(SLEEVES)}`), color: '#e4dac2', without, under });
        else if (stacked) for (let k = 0, high = 2 + pick(Math.floor(room / 1.4) - 1); k < high; k++) m.box(px, y + k * 1.38, pz, w, 1.34, d, { yaw: turn + (r() - 0.5) * 0.04, front: cell(`${shelf}-${i}-end`), color: b.ground, without: full ? 'b+' : without, shade: 1 - 0.03 * k });
        else m.box(px, y, pz, w, h, d, { yaw: turn, front: cell(`${shelf}-${i}`), color: b.ground, without, under });
      }
      a += 0.35;
    }
  };
  const SHELVES = [2.6, 10.6, 18.4, 26.2] as const;
  /** One side of one section: four shelves, their price rails, the goods. */
  const bay = (shelf: Shelf, x: number, z: number, wide: number, yaw: number, full: boolean) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    SHELVES.forEach((y, i) => {
      const deep = i ? 8.4 : 9.4, px = x + (deep / 2 + 0.6) * s, pz = z + (deep / 2 + 0.6) * c;
      m.box(px, Y + y - 0.5, pz, wide, 0.5, deep, { yaw, color: ENAMEL, without: `fb${full ? '+' : ''}` });
      m.sheet(x + (deep + 0.8) * s, Y + y - 0.35, z + (deep + 0.8) * c, wide, 1.1, yaw, cell('tags'), 0.95);
      // What the price strip stands off the shelf is closed: between two sections one would look in behind it.
      m.box(x + (deep + 0.7) * s, Y + y - 0.9, z + (deep + 0.7) * c, wide, 1.1, 0.19, { yaw, color: ENAMEL, without: 'fb+' });
      stock(shelf, x + (deep + 0.3) * s, Y + y, z + (deep + 0.3) * c, wide - 0.8, i === 3 ? 6.6 : 7.4, yaw, full);
    });
  };

  // ------------------------------------------------------------------ the runs
  for (const [shelf, sx, sz] of QUARTERS) for (let k = 0; k < runs; k++) {
    const x = sx * (RUN.first + k * RUN.pitch), last = sz < 0 ? 364 : 212;
    let from = k ? AISLE + 8 : 72, first = true;
    while (last - from > 2 * RUN.section) {
      const n = Math.min(6, Math.floor((last - from) / RUN.section)), long = n * RUN.section, mid = sz * (from + long / 2);
      stand(x, mid, RUN.depth, long, 0.62, 9, true);
      m.box(x, Y, mid, RUN.depth - 0.6, 2.1, long, { color: KICK, without: 'tb' });
      m.box(x, Y + 2.1, mid, 1.1, RUN.height - 2.1, long, { color: ENAMEL, without: 'fb', shade: 0.86 });
      // The posts end a hair below the wall's top and the end panel a hair above it: in one plane they'd flicker there.
      for (let i = 0; i <= n; i++) m.box(x, Y, sz * (from + i * RUN.section), 1.5, RUN.height - 0.08, 0.6, { color: STEEL });
      for (let i = 0; i < n; i++) {
        const z = sz * (from + (i + 0.5) * RUN.section);
        for (const side of [1, -1]) bay(shelf, x, z, RUN.section - 0.7, (side * Math.PI) / 2, Math.hypot(x, z) < near);
        for (let c = 0; c < 3; c++) if (r() < 0.4) m.box(x + (r() - 0.5) * 6, Y + RUN.height, z - 8 + c * 8, 6.4, 4 + 2 * r(), 6, { yaw: r() * 0.2, front: cell('kraft'), back: cell('kraft'), sides: cell('kraft'), color: OVERSTOCK, without: '+' });
      }
      // An end display faces the crossing.
      const end = sz * from, yaw = sz > 0 ? Math.PI : 0;
      m.box(x, Y, end, RUN.depth, RUN.height + 0.08, 0.8, { color: ENAMEL });
      m.sheet(x, Y + 17.6, end - sz * 0.6, RUN.depth - 0.4, 30, yaw, cell('peg'), 0.9, ENAMEL);
      if (first) {
        bay(shelf, x, end, RUN.depth - 1, yaw, Math.hypot(x, end) < near);
        // A little narrower than the display's back, whose sides it would lie in the plane of.
        m.box(x, Y, end - sz * 5.2, RUN.depth - 0.2, 2.1, 9.8, { color: KICK });
        stand(x, end - sz * 5, RUN.depth, 10, 0.5, 6, true);
      }
      from += long + 36; first = false;
    }
    // Which aisle it is, where it meets the main one.
    const ax = x + sx * RUN.pitch * 0.5, az = sz * (AISLE + 5), turn = sz > 0 ? Math.PI : 0;
    hang(ax, Y + 55, az, 20, 10, turn, `aisle-${shelf}-${k}`);
  }
  for (const [shelf, sx, sz] of QUARTERS) hang(sx * 92, Y + 60, sz * 92, 64, 16, Math.atan2(-sx, -sz), `dept-${shelf}`);

  /** A sign on two rods, printed on both sides. */
  function hang(x: number, y: number, z: number, w: number, h: number, turn: number, name: string): void {
    const c = cell(name), s = Math.sin(turn) * 0.12, k = Math.cos(turn) * 0.12;
    m.sheet(x + s, y, z + k, w, h, turn, c); m.sheet(x - s, y, z - k, w, h, turn + Math.PI, c, 0.94); m.box(x, y - h / 2, z, w, h, 0.23, { yaw: turn, color: '#8e8674', without: 'fb+' });
    for (const e of [-0.4, 0.4]) m.box(x + Math.cos(turn) * w * e, y + h / 2, z - Math.sin(turn) * w * e, 0.25, CEIL - y - h / 2, 0.25, { color: '#8e8674', without: 't' });
  }

  // ------------------------------------------------- displays down the middle
  const card = (x: number, z: number, i: number, turn: number, base: number) => {
    m.box(x, base, z, 0.35, 9, 0.35, { color: '#8e8674' });
    for (const t of [0, Math.PI]) m.sheet(x + Math.sin(turn + t) * 0.25, base + 12, z + Math.cos(turn + t) * 0.25, 9.6, 7.2, turn + t, cell(`sale-${i}`), t ? 0.93 : 1);
    m.box(x, base + 8.4, z, 9.6, 7.2, 0.49, { yaw: turn, color: '#8e8674', without: 'fb+' });
  };
  ([[0, -104], [118, 0], [-118, 0], [0, 118], [0, -196], [214, 0], [-214, 0], [0, -300]] as const).slice(0, runs > 4 ? 8 : 4).forEach(([x, z], n) => {
    m.box(x, Y, z, 13.4, 1.4, 13.4, { color: '#9e7f5a' });
    stand(x, z, 13.4, 13.4, 0.6, 7, true);
    const boxes = n === 0, high = 2 + (n % 2);
    if (boxes) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let k = 0, top = 7 + a - 2 * b; k < top; k++) m.box(x - 3 + 6.1 * a, Y + 1.4 + k * 1.5, z + 3 - 6.1 * b, 5.8, 1.45, 5.8, { yaw: (r() - 0.5) * 0.07, front: cell('games-0-end'), back: cell('games-0-end'), sides: cell('games-0-end'), top: cell('games-0'), color: '#3b2618' });
    else for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let k = 0; k < high; k++) {
      if (k === high - 1 && a + b === 2 && n % 3 === 0) continue;
      m.box(x - 3.1 + a * 6.2 + (r() - 0.5) * 0.4, Y + 1.4 + k * 5.05, z - 3.1 + b * 6.2 + (r() - 0.5) * 0.4, 6, 5, 6, { yaw: (r() - 0.5) * 0.08, front: cell('kraft'), back: cell('kraft'), sides: cell('kraft'), color: '#b4905f' });
    }
    card(x, z - Math.sign(z) * 0.3, n % 2 ? 2 : 3, Math.atan2(-x, -z), Y + (boxes ? 11 : 1.4 + high * 5.05));
  });

  // The ball bin: rubber balls, each lying where it would come to rest.
  {
    const bx = 44, bz = -40, R = 8.5, balls: { x: number; y: number; z: number }[] = [], q = 1.65;
    for (let n = 0; n < 54; n++) {
      let best = { x: 0, y: 99, z: 0 };
      for (let t = 0; t < 40; t++) {
        const a = r() * 2 * Math.PI, d = Math.sqrt(r()) * (R - q - 0.3) * (n > 46 ? 0.55 : 1), x = Math.cos(a) * d, z = Math.sin(a) * d;
        let y = q;
        for (const b of balls) { const g = (x - b.x) ** 2 + (z - b.z) ** 2; if (g < 4 * q * q) y = Math.max(y, b.y + Math.sqrt(4 * q * q - g)); }
        if (y < best.y) best = { x, y, z };
      }
      balls.push(best);
      if (best.y > 4) m.solid(new IcosahedronGeometry(q, 2).translate(bx + best.x, Y + best.y, bz + best.z), ['#b8392e', '#b8392e', '#2f5d8a', '#d3a13b', '#3f7a4a'][pick(5)]!, 0.62 + 0.38 * Math.min(1, best.y / 13));
    }
    for (let i = 0; i < 30; i++) { const a = (i / 30) * 2 * Math.PI; m.box(bx + Math.cos(a) * R, Y, bz + Math.sin(a) * R, 0.16, 12, 0.16, { color: '#c9c8c2', without: 't' }); }
    for (const y of [0.4, 4, 8, 12]) m.solid(new TorusGeometry(R, y > 11 ? 0.28 : 0.13, 6, 40).rotateX(Math.PI / 2).translate(bx, Y + y, bz), '#d6d4cc');
    stand(bx, bz, 15, 15, 0.6, 6);
    card(bx + 2, bz - R - 0.4, 0, -0.75, Y + 7);
  }
  // The record bin, sleeves leaning one behind the other.
  {
    const x = 52, z = 48;
    m.box(x, Y, z, 24, 6.4, 12, { color: '#7a5230' });
    for (const e of [-1, 1]) m.box(x, Y + 6.4, z + e * 5.8, 24, 1.8, 0.4, { color: '#5a3e2b' });
    for (let row = 0; row < 3; row++) for (let i = 0; i < 20; i++) m.sheet(x - 7.8 + row * 7.8, Y + 8.6 + 0.02 * i, z + 4.6 - i * 0.47, 6.2, 6.2, Math.PI + (r() - 0.5) * 0.03, cell(`sleeve-${pick(SLEEVES)}`), 0.9), m.sheet(x - 7.8 + row * 7.8, Y + 8.6 + 0.02 * i, z + 4.75 - i * 0.47, 6.2, 6.2, 0, cell(`sleeve-${pick(SLEEVES)}`), 0.95), m.box(x - 7.8 + row * 7.8, Y + 5.5 + 0.02 * i, z + 4.675 - i * 0.47, 6.2, 6.2, 0.14, { color: '#d8cdb2', without: 'fb' });
    stand(x, z, 24, 12, 0.6, 7);
    card(x + 13.5, z - 3, 1, Math.PI + 0.7, Y);
  }
  // Somebody's cart.
  {
    const cx = -34, cz = -30, t = Math.PI - 0.7, c = Math.cos(t), s = Math.sin(t), wire = '#c9c8c2';
    const rod = (x: number, y: number, z: number, w: number, h: number, d: number, color: string = wire) => m.box(cx + x * c + z * s, Y + y, cz - x * s + z * c, w, h, d, { yaw: t, color });
    for (let i = 0; i <= 12; i++) { const a = -8.4 + i * 1.4; for (const e of [-5.1, 5.1]) rod(a, 9, e, 0.12, 8, 0.12); rod(a, 9, 0, 0.12, 0.12, 10.2); }
    for (let i = 0; i <= 7; i++) for (const e of [-8.4, 8.4]) rod(e, 9, -5.1 + i * 1.457, 0.12, e < 0 ? 8 : 6.6, 0.12);
    for (const y of [9, 11.6, 14.3, 17]) { for (const e of [-5.1, 5.1]) rod(0, y, e, 16.8, y > 16 ? 0.35 : 0.14, 0.16); for (const e of [-8.4, 8.4]) rod(e, y, 0, 0.16, y > 16 ? 0.35 : 0.14, 10.2); }
    // What stands on the long rods and runs across them is a hair thinner: as thick, its sides would lie in theirs and flicker.
    for (const e of [-4.4, 4.4]) { rod(-0.6, 2.4, e, 16, 0.4, 0.4); rod(-7.6, 2.45, e, 0.4, 6.95, 0.36); rod(5.4, 2.45, e, 0.4, 6.95, 0.36); for (const a of [-7.6, 7]) rod(a, 0, e, 1.9, 1.9, 0.6, '#2a2724'); }
    rod(-7.6, 2.42, 0, 0.36, 0.36, 8.8); rod(7, 2.42, 0, 0.36, 0.36, 8.8); rod(-9.6, 17.4, 0, 0.8, 0.8, 10.6, '#a3372c');
    rod(-2, 9.2, 1, 7, 5, 5, '#d3a13b');
    stand(cx, cz, 13, 13, 0.38, 6);
  }
  // Televisions, two over two and a console, turned to the crossing. Their pictures are laid on in live.ts.
  {
    m.box(50, Y, 59.5, 21, 6, 8, { color: '#6b4a30' });
    stand(50, 59, 22, 9, 0.6, 7, true);
  }

  // ---------------------------------------------------------------- the walls
  const H = CEIL - Y, wall = (ax: number, az: number, bx: number, bz: number, paint: string) => {
    const at = (x: number, y: number, z: number): [number, number, number] => [x, Y + y, z];
    m.quad(at(ax, 0, az), at(bx, 0, bz), at(bx, 1.4, bz), at(ax, 1.4, az), KICK);
    m.quad(at(ax, 1.4, az), at(bx, 1.4, bz), at(bx, 22, bz), at(ax, 22, az), '#a9b79d', undefined, [0.86, 0.86, 0.95, 0.95]);
    m.quad(at(ax, 22, az), at(bx, 22, bz), at(bx, H, bz), at(ax, H, az), paint, undefined, [0.95, 0.95, 1, 1]);
  };
  wall(-EAST, BACK, EAST, BACK, '#d9cdb2'); wall(EAST, FRONT, -EAST, FRONT, '#d6ccb4'); wall(EAST, BACK, EAST, FRONT, '#d4c8ac'); wall(-EAST, FRONT, -EAST, BACK, '#daceb3');
  const words = (name: string, x: number, z: number, turn: number, paint: string) => m.sheet(x, Y + 62, z, 77, 9, turn, cell(name), 0.985, paint);
  words('LAYAWAY', -300, BACK + 0.5, 0, '#d9cdb2'); words('CATALOG DESK', 300, BACK + 0.5, 0, '#d9cdb2');
  ['SPORTING GOODS', 'AUTOMOTIVE', 'HARDWARE · PAINT'].forEach((w, i) => words(w, EAST - 0.5, -270 + i * 200, -Math.PI / 2, '#d4c8ac'));
  ['FABRICS · NOTIONS', 'APPAREL', 'SHOES'].forEach((w, i) => words(w, -EAST + 0.5, -270 + i * 200, Math.PI / 2, '#daceb3'));
  for (const s of [-1, 1]) for (let i = 0; i < 22; i++) {
    const z = -370 + i * 25;
    for (const y of [8, 20, 32, 44]) { m.box(s * (EAST - 5), Y + y, z, 9, 0.6, 24, { color: ENAMEL, without: s > 0 ? 'r' : 'l' }); stock((['sound', 'home', 'toys'] as const)[Math.floor(i / 8)]!, s * (EAST - 9), Y + y + 0.6, z, 23, 8, (-s * Math.PI) / 2, false); }
  }
  // Customer service, at the back.
  m.box(0, Y, BACK + 14, 128, 17, 10, { color: '#7a5230', top: undefined }); m.box(0, Y + 17, BACK + 14, 131, 0.8, 12, { color: '#d8c6a5' });
  m.quad([-66, Y + 18, BACK + 0.4], [66, Y + 18, BACK + 0.4], [66, Y + 44, BACK + 0.4], [-66, Y + 44, BACK + 0.4], '#5b4632', undefined, [0.8, 0.8, 0.55, 0.55]);
  m.sheet(0, Y + 53, BACK + 1, 90, 16.8, 0, cell('service')); stand(0, BACK + 14, 128, 10, 0.6, 8, true);
  for (const x of [-40, 38]) { m.box(x, Y + 17.8, BACK + 14, 9, 7, 7, { color: '#4a443a' }); m.box(x, Y + 24.8, BACK + 12, 7, 3, 2, { color: '#d9ceb0' }); }
  for (const x of [150, 170]) { m.box(x, Y, BACK + 0.6, 19.4, 44, 0.8, { color: '#8a7a62' }); m.box(x + (x < 160 ? 6 : -6), Y + 20, BACK + 1.2, 0.8, 7, 0.8, { color: '#c9c8c2' }); }
  m.sheet(-177, Y + 48, BACK + 0.8, 34, 6.2, 0, cell('restrooms')); m.box(-170, Y, BACK + 0.6, 18, 42, 0.8, { color: '#8a7a62' });
  m.box(-122, Y, BACK + 8, 20, 40, 14, { front: cell('soda'), color: '#8a2a22' }); stand(-122, BACK + 8, 20, 14, 0.6, 7, true);
  // The front: night in the windows, doors, checkout lanes, and the owner's thanks.
  for (let x = -EAST + 15; x < EAST; x += 30) {
    if (Math.abs(x) < 100) continue;
    m.sheet(x, Y + 27, FRONT - 0.5, 30, 46, Math.PI, cell('night')); m.box(x - 15, Y + 4, FRONT - 1, 1, 46, 1, { color: '#9a9486' });
  }
  for (const x of [-70, 70]) {
    m.sheet(x, Y + 21, FRONT - 0.5, 36, 42, Math.PI, cell('night'));
    for (const e of [-18, 0, 18]) m.box(x + e, Y, FRONT - 1.4, 1.2, 43, 1.2, { color: '#b9b4a6' });
    m.box(x, Y + 42, FRONT - 1.4, 37, 1.4, 1.4, { color: '#b9b4a6' }); m.sheet(x, Y + 48, FRONT - 1.4, 16, 6, Math.PI, cell('exit'));
  }
  m.sheet(0, Y + 59.6, FRONT - 0.6, 120, 43, Math.PI, cell('mural')); m.sheet(0, Y + 24, FRONT - 0.6, 24, 19, Math.PI, cell('hours'));
  for (let n = 0; n < 8; n++) {
    const x = -154 + 44 * n;
    m.box(x, Y, 244, 9, 13, 44, { color: '#8a6a48' }); m.box(x, Y + 13, 244, 10, 0.7, 45, { color: '#3e3a36' }); m.box(x, Y + 13.7, 262, 7, 6, 6, { color: '#5d574c' });
    m.box(x - 6, Y, 224, 1, 48, 1, { color: '#b9b4a6' });
    for (const t of [0, Math.PI]) m.sheet(x - 6, Y + 50, 224 + (t ? -1.6 : 1.6), 6, 6, t, cell(`lane-${n + 1}`));
    m.box(x - 6, Y + 47, 224, 6.4, 6.4, 3, { color: n === 2 ? '#efe6cc' : '#5d574c', without: '+' });
    stand(x, 244, 9, 44, 0.55, 7, true);
  }
  // A stripe of the house colours round the room, high on the wall.
  STRIPES.forEach((c, i) => {
    const y = Y + 74.6 - i * 1.5;
    for (const s of [-1, 1]) m.quad([s * (EAST - 0.3), y, s * BACK], [s * (EAST - 0.3), y, s * (s > 0 ? FRONT : -FRONT)], [s * (EAST - 0.3), y + 1.1, s * (s > 0 ? FRONT : -FRONT)], [s * (EAST - 0.3), y + 1.1, s * BACK], c);
    m.quad([-EAST, y, BACK + 0.3], [EAST, y, BACK + 0.3], [EAST, y + 1.1, BACK + 0.3], [-EAST, y + 1.1, BACK + 0.3], c);
  });

  const shade = painted(1024, 846, (g, w, h) => {
    const k = w / (2 * EAST);
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    for (const f of feet) {
      const x = (f.x + EAST) * k, z = (f.z - BACK) * k;
      // The blur is cast by a rectangle that is itself off the sheet.
      g.shadowOffsetX = 4000; g.fillStyle = '#fff';
      for (const [blur, dark] of [[f.reach * k * 2, 0.7], [4, 0.75]] as const) {
        g.shadowBlur = blur; g.shadowColor = `rgb(${Math.round(255 * f.dark * dark)},0,0)`;
        g.fillRect(x - 4000 - (f.w / 2) * k - 1, z - (f.d / 2) * k - 1, f.w * k + 2, f.d * k + 2);
      }
      if (f.tall) { g.shadowBlur = 6; g.shadowColor = 'rgb(0,255,0)'; g.fillRect(x - 4000 - (f.w / 2) * k, z - (f.d / 2) * k, f.w * k, f.d * k); }
    }
  }, { data: true });
  return { room: m.build(), shade };
}

