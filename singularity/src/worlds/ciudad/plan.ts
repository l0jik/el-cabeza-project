/** Plano's city: the plan round the board, its low blocks standing up from the sheet, its trees and its life. */
import { BackSide, BufferAttribute, BufferGeometry, Color, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicMaterial, MeshLambertMaterial, ShaderMaterial, Sphere, Vector3 } from 'three';
import { seeded } from '../../scene/kit';
import type { Layout } from '../../scene/layout';
import type { Tier } from '../../scene/world';
import { ASIDE, Ink, type Sheet } from './ink';
import { lettering, type Word } from './lettering';
import { Traffic, travelling, type Clock } from './life';
import { Mason } from './massing';

export const PAPER = '#1d4c8a', NAVY = '#0f2a52', INK = '#eef6ff';
const TOP = '#2f64a6', LIT = '#245592', SHADE = '#1a447c', ROAD = '#164076', POND = '#13386b';
const CARS = ['#e8f1fc', '#e8f1fc', '#e8f1fc', '#cfe2f7', '#ffe08a'], PEOPLE = ['#eef6ff', '#eef6ff', '#eef6ff', '#ffd9a0', '#bfe0ff', '#ffb8a8'];
/** Half a carriageway, a walk. */
const RW = 0.5, SW = 0.3;
/** Where cars run: clear of the names lettered down the middle of the streets. */
const LANE = 0.265;

export interface Plan { root: Group; turn(away: boolean): void; dispose(): void }

export function drawPlan(layout: Layout, tier: Tier, s: Sheet, pen: ShaderMaterial, clock: Clock): Plan {
  const root = new Group(), random = seeded(4141), rr = (a: number, b: number) => a + (b - a) * random(), EX = layout.slabX / 2, EZ = layout.slabZ / 2, low = tier === 'low';
  const xR = EX + SW + RW, zR = EZ + SW + RW, xO = EX + 8.8, zO = EZ + 8.8, NS = [-xO, -xR, xR, xO], EW = [-zO, -zR, zR, zO], TRAM = -zR, RX = xO + 4.5, RZ = zO + 4.5;
  const ink = new Ink(), fill = new Mason(), words: Word[] = [], y = -0.002, yf = -0.005;
  const flat = (x0: number, z0: number, x1: number, z1: number, c: string, h = yf) => fill.quad([x0, h, z1], [x1, h, z1], [x1, h, z0], [x0, h, z0], c);
  const word = (text: string, x: number, z: number, size: number, o: Partial<Word> = {}) => words.push({ text, x, z, size, ...o });

  word('AV. DE LA CABEZA', xR, EZ * 0.55, 0.32, { hand: true, turn: -Math.PI / 2, spacing: 0.08 });
  word('CALLE DEL OPA', -xR, EZ * 0.55, 0.32, { hand: true, turn: Math.PI / 2, spacing: 0.08 });
  word('PASEO DEL FLACO', -EX * 0.45, zR, 0.32, { hand: true, spacing: 0.08 });
  const names = [...words];

  // -------------------------------------------------------------- the streets
  for (const c of NS) flat(c - RW, -RZ, c + RW, RZ, ROAD);
  for (const c of EW) { let a = -RX; for (const e of [...NS, RX + RW]) { flat(a, c - RW, e - RW, c + RW, ROAD); a = e + RW; } }
  const spans = (cross: number[], end: number) => { const out: [number, number][] = []; let a = -end; for (const e of cross) { out.push([a, e - RW]); a = e + RW; } out.push([a, end]); return out; };
  for (const [lines, cross, end, ns] of [[NS, EW, RZ, true], [EW, NS, RX, false]] as const) for (const c of lines) {
    const p = (along: number, off: number): [number, number, number] => (ns ? [c + off, y, along] : [along, y, c + off]), tram = !ns && c === TRAM;
    for (const [a, b] of spans(cross, end)) {
      for (const e of [-1, 1]) {
        ink.line(p(a, e * RW), p(b, e * RW), 0.026);
        ink.line(p(a, e * (RW + SW)), p(b, e * (RW + SW)), 0.01, 0.6);
        if (!tram) ink.dashed(p(a + 0.5, e * (RW - 0.12)), p(b - 0.5, e * (RW - 0.12)), 0.13, 0.09, 0.011, 0.6);
      }
      if (tram || b - a < 2) continue;
      // The lane line stops for the street's name.
      const n = names.find((w) => (ns ? w.x === c && w.z > a && w.z < b : w.z === c && w.x > a && w.x < b)), at = n && (ns ? n.z : n.x), half = n ? n.text.length * n.size * 0.36 + 0.25 : 0;
      for (const [f, t] of at === undefined ? [[a + 0.9, b - 0.9]] : [[a + 0.9, at - half], [at + half, b - 0.9]]) if (t! - f! > 0.4) ink.dashed(p(f!, 0), p(t!, 0), 0.3, 0.22, 0.02);
    }
    if (tram) {
      for (const e of [-0.08, 0.08]) ink.line(p(-end, e), p(end, e), 0.02);
      for (let a = -end; a < end; a += low ? 0.24 : 0.12) ink.line(p(a, -0.125), p(a, 0.125), 0.009, 0.4);
    }
    // Bicycles painted in their lanes.
    if (!tram) for (let a = -end + 2.2; a < end; a += 4.2) if (!cross.some((e) => Math.abs(a - e) < 1.3)) for (const e of [-1, 1]) {
      for (const d of [-0.055, 0.055]) ink.ellipse(...p(a + d, e * (RW - 0.06)), 0.034, 0.034, 12, 0.008);
      ink.line(p(a - 0.055, e * (RW - 0.06)), p(a + 0.055, e * (RW - 0.06)), 0.008);
    }
  }
  // Crossings on every arm, stop lines, and arrows that point the way the traffic runs: it keeps to the right.
  for (const x of NS) for (const z of EW) for (const e of [-1, 1]) {
    for (let k = -RW + 0.06; k < RW - 0.04; k += 0.13) {
      flat(x + k, z + (e > 0 ? RW + 0.08 : -RW - 0.42), x + k + 0.07, z + (e > 0 ? RW + 0.42 : -RW - 0.08), INK, y);
      flat(x + (e > 0 ? RW + 0.08 : -RW - 0.42), z + k, x + (e > 0 ? RW + 0.42 : -RW - 0.08), z + k + 0.07, INK, y);
    }
    ink.line([x + e * 0.02, y, z + e * (RW + 0.5)], [x + e * RW, y, z + e * (RW + 0.5)], 0.028);
    arrow(x + e * LANE, z + e * (RW + 1), 0, -e);
    if (z === TRAM) continue;
    ink.line([x + e * (RW + 0.5), y, z - e * 0.02], [x + e * (RW + 0.5), y, z - e * RW], 0.028);
    arrow(x + e * (RW + 1), z - e * LANE, -e, 0);
  }
  function arrow(x: number, z: number, dx: number, dz: number): void {
    const nx = -dz, nz = dx, p = (a: number, b: number): [number, number, number] => [x + dx * a + nx * b, y, z + dz * a + nz * b];
    ink.line(p(-0.18, 0), p(0.06, 0), 0.03);
    // A quad with two corners in one place: wound so that it faces up whichever way it points.
    fill.quad(p(0.05, 0.075), p(0.05, 0.075), p(0.2, 0), p(0.05, -0.075), INK);
    fill.quad(p(0.05, 0.075), p(0.2, 0), p(0.2, 0), p(0.05, -0.075), INK);
  }

  // --------------------------------------------------------------- the plots
  const BX0 = xR + RW + SW, BX1 = xO - RW - SW, BZ0 = zR + RW + SW, BZ1 = zO - RW - SW, bw = BX1 - BX0, bd = BZ1 - BZ0, midX = (BX0 + BX1) / 2, midZ = (BZ0 + BZ1) / 2;
  for (const [x0, x1] of [[-BX1, -BX0], [-EX, EX], [BX0, BX1]] as const) for (const [z0, z1] of [[-BZ1, -BZ0], [-EZ, EZ], [BZ0, BZ1]] as const) if (x0 !== -EX || z0 !== -EZ) ink.rect(x0, z0, x1, z1, y, 0.013, 0.7);

  // The park: a pond with a path round it, and one that leads there.
  const px = -EX * 0.2, pz = midZ, prx = Math.min(EX * 0.4, 2.3), prz = Math.min(1.35, (zO - zR) * 0.2);
  for (let i = 0; i < 48; i++) {
    const p = (k: number): [number, number, number] => { const a = (k / 48) * 2 * Math.PI; return [px + Math.sin(a) * prx, yf + 0.001, pz + Math.cos(a) * prz]; };
    fill.quad([px, yf + 0.001, pz], p(i), p(i + 1), [px, yf + 0.001, pz], POND);
  }
  ink.ellipse(px, y, pz, prx, prz, 72, 0.026);
  for (const [k, a] of [[0.82, 0.3], [0.6, 0.22]] as const) ink.ellipse(px, y, pz, prx * k, prz * k, 64, 0.01, a, true);
  for (const o of [-0.09, 0.09]) ink.ellipse(px, y, pz, prx + 0.55 + o, prz + 0.45 + o, 72, 0.014, 0.75);
  for (const o of [-0.08, 0.08]) ink.path([[-EX, y, BZ0 + 1.4 + o], [-EX * 0.5, y, BZ0 + 2.1 + o], [px - prx - 0.42, y, pz - prz * 0.2 + o]], 0.013, 0.75);
  word('PARQUE DEL TURRITO', px, pz + prz + 1.05, 0.4, { hand: true, spacing: 0.06 });
  // The school's court, the market, the café.
  const cx = midX + 0.4, cz = -EZ * 0.22;
  ink.rect(cx - 1.6, cz - 1.1, cx + 1.6, cz + 1.1, y, 0.022); ink.line([cx, y, cz - 1.1], [cx, y, cz + 1.1]); ink.ellipse(cx, y, cz, 0.36, 0.36, 32);
  for (const e of [-1, 1]) { ink.rect(cx + e * 1.6, cz - 0.42, cx + e * 1.05, cz + 0.42, y); ink.ellipse(cx + e * 1.05, y, cz, 0.2, 0.2, 20, 0.01, 0.6, true); }
  word('ESCUELA', midX + 0.2, cz - 1.5, 0.4, { hand: true, spacing: 0.06 });
  word('MERCADO', -midX, EZ * 0.8, 0.4, { hand: true, spacing: 0.06 });
  word('RAMBLA DEL TRAM', EX * 0.25, TRAM - 0.32, 0.27, { hand: true, spacing: 0.08 });
  word('TRAM ONLY', EX * 0.62, TRAM + 0.33, 0.17, { spacing: 0.06 });
  word('PLAZA DE LA CABEZA', 0, EZ + 0.11, 0.17, { spacing: 0.1 });

  // Dimension strings, as on any plan: the board across and down, a street.
  const dim = (ax: number, az: number, bx: number, bz: number, off: number, text: string) => {
    const len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len, nx = -dz * off, nz = dx * off, a: [number, number, number] = [ax + nx, y, az + nz], b: [number, number, number] = [bx + nx, y, bz + nz];
    ink.line(a, b, 0.011);
    for (const p of [a, b]) { ink.line([p[0] - (dx - dz) * 0.07, y, p[2] - (dz + dx) * 0.07], [p[0] + (dx - dz) * 0.07, y, p[2] + (dz + dx) * 0.07], 0.022); ink.line([p[0] - nx * 0.3, y, p[2] - nz * 0.3], [p[0] + (nx / Math.abs(off)) * 0.1, y, p[2] + (nz / Math.abs(off)) * 0.1], 0.009, 0.7); }
    word(text, (a[0] + b[0]) / 2 + (nx / Math.abs(off)) * 0.14, (a[2] + b[2]) / 2 + (nz / Math.abs(off)) * 0.14, 0.17, { turn: dz ? -Math.PI / 2 : 0 });
  };
  dim(-layout.width / 2, BZ0, layout.width / 2, BZ0, 0.5, (layout.width * 20).toFixed(2));
  dim(BX0, -layout.depth / 2, BX0, layout.depth / 2, -0.4, (layout.depth * 20).toFixed(2));

  // -------------------------------------------------------------- the blocks
  const taken: [number, number, number, number][] = [], solid: number[] = [], tone: number[] = [], owner: number[] = [], shades = { top: new Color(TOP), lit: new Color(LIT), shade: new Color(SHADE) };
  const face = (c: Color, block: readonly number[], ...p: readonly (readonly [number, number, number])[]) => { for (const i of p.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) { solid.push(...p[i]!); tone.push(c.r, c.g, c.b); owner.push(...block); } };
  function building(x: number, z: number, w: number, h: number, d: number, o: { storeys?: boolean; saw?: boolean; base?: number } = {}): void {
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, b0 = o.base ?? 0, block = [x, z, h, Math.max(w, d) / 2] as const, { top, lit, shade } = shades;
    face(lit, block, [x0, b0, z1], [x1, b0, z1], [x1, h, z1], [x0, h, z1]); face(shade, block, [x1, b0, z1], [x1, b0, z0], [x1, h, z0], [x1, h, z1]);
    face(lit, block, [x1, b0, z0], [x0, b0, z0], [x0, h, z0], [x1, h, z0]); face(shade, block, [x0, b0, z0], [x0, b0, z1], [x0, h, z1], [x0, h, z0]);
    ink.block = block;
    for (const [a, c] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as const) ink.line([a, b0, c], [a, h, c], 0.016, 0.8);
    ink.rect(x0, z0, x1, z1, b0 + 0.002, 0.016, 0.8);
    if (o.saw) {
      const n = Math.max(4, Math.round(w / 0.55)), s = w / n;
      for (let i = 0; i < n; i++) {
        const a = x0 + i * s, c = a + s, up = h + 0.24;
        face(top, block, [a, h, z1], [c, up, z1], [c, up, z0], [a, h, z0]); face(shade, block, [c, up, z1], [c, h, z1], [c, h, z0], [c, up, z0]);
        face(lit, block, [a, h, z1], [c, h, z1], [c, up, z1]); face(lit, block, [c, h, z0], [a, h, z0], [c, up, z0]);
        for (const q of [z0, z1]) ink.path([[a, h, q], [c, up, q], [c, h, q]], 0.014, 0.8);
        ink.line([c, up, z0], [c, up, z1], 0.014, 0.8); ink.line([c, h, z0], [c, h, z1], 0.01, 0.6);
      }
    } else {
      face(top, block, [x0, h, z1], [x1, h, z1], [x1, h, z0], [x0, h, z0]);
      ink.rect(x0, z0, x1, z1, h, 0.018, 0.85);
      const i = 0.06;
      if (w > 0.8 && d > 0.8) {
        ink.rect(x0 + i, z0 + i, x1 - i, z1 - i, h + 0.001, 0.009, 0.45);
        // A stair head on the roof, crossed as plans cross a void.
        const a = x0 + w * 0.3, c = z0 + d * 0.35, e = 0.16; ink.rect(a - e, c - e, a + e, c + e, h + 0.001, 0.009, 0.45); ink.line([a - e, h + 0.001, c - e], [a + e, h + 0.001, c + e], 0.008, 0.4); ink.line([a + e, h + 0.001, c - e], [a - e, h + 0.001, c + e], 0.008, 0.4);
      }
    }
    if (o.storeys !== false) {
      const n = Math.max(1, Math.round((h - b0) / 0.29));
      for (let f = 1; f < n; f++) ink.rect(x0 - 0.002, z0 - 0.002, x1 + 0.002, z1 + 0.002, b0 + (f * (h - b0)) / n, 0.01, 0.55);
    }
    ink.block = [0, 0, 0, 0];
    taken.push([x0, z0, x1, z1]);
  }
  const W = 2 * EX;
  building(-W * 0.32, -BZ1 + 0.7, W * 0.3, 1.5, 1.4); building(0, -BZ1 + 0.7, W * 0.3, 1.25, 1.4); building(W * 0.32, -BZ1 + 0.7, W * 0.3, 1.8, 1.4);
  building(-EX + 0.7, -midZ, 1.4, 1.2, bd * 0.5); building(EX - 0.7, -midZ, 1.4, 1.35, bd * 0.5);
  building(-W * 0.22, -BZ0 - 0.7, W * 0.32, 0.95, 1.2); building(W * 0.22, -BZ0 - 0.7, W * 0.32, 1.05, 1.2);
  building(-midX, -midZ, bw * 0.6, 0.45, bd * 0.6); building(-midX - bw * 0.1, -midZ - bd * 0.1, bw * 0.3, 3.6, bd * 0.3, { base: 0.45 });
  building(BX1 - bw * 0.25, -midZ - bd * 0.1, bw * 0.45, 1.6, bd * 0.75); building(BX0 + bw * 0.24, -BZ1 + bd * 0.18, bw * 0.3, 1.25, bd * 0.25);
  building(-midX, -EZ * 0.18, bw * 0.68, 0.62, Math.min(2.2, EZ * 0.42), { storeys: false, saw: true });
  for (let k = 0; k < 6; k++) building(-midX - bw * 0.3 + k * bw * 0.11, EZ * 0.42, bw * 0.075, 0.18, 0.4, { storeys: false });
  building(midX + 0.6, EZ * 0.42, bw * 0.66, 0.85, 1.6); building(BX0 + 0.9, EZ * 0.08, 1.4, 0.85, 1.6);
  building(-midX, BZ0 + 0.9, bw * 0.72, 1.2, 1.4); building(-BX1 + 0.9, midZ + 0.9, 1.6, 1, bd * 0.42); building(-BX0 - 1, BZ1 - 1.2, 1.8, 1.4, 2.2);
  building(midX, BZ0 + 0.85, bw * 0.62, 1.5, 1.4); building(BX1 - 0.95, midZ + 0.8, 1.8, 2.2, bd * 0.36); building(BX0 + 1.1, BZ1 - 1.1, 2, 1.1, 2);
  building(-EX * 0.4, -EZ - 0.22, 1.6, 0.16, 0.14, { storeys: false });

  // ---------------------------------------------------------------- the trees
  const trees: number[] = [], free = (x: number, z: number, pad: number) => !taken.some(([a, b, c, d]) => x > a - pad && x < c + pad && z > b - pad && z < d + pad) && (Math.abs(x) > EX + 0.1 || Math.abs(z) > EZ + 0.1);
  const tree = (x: number, z: number, k: number) => {
    if (!free(x, z, k * 0.7)) return;
    trees.push(x, z, k, random());
    ink.ellipse(x, y, z, k * 0.72, k * 0.72, 20, 0.009, 0.42, true);
  };
  // No tree on the plaza's name.
  taken.push([-1.5, EZ, 1.5, EZ + 0.18]);
  const gap = low ? 2.2 : 1.6;
  for (const c of NS) for (let z = -RZ + 0.6; z < RZ; z += gap) if (!EW.some((e) => Math.abs(z - e) < RW + SW + 0.2)) for (const e of [-1, 1]) tree(c + e * (RW + SW - 0.08), z, 0.22);
  for (const c of EW) for (let x = -RX + 0.6; x < RX; x += gap) if (!NS.some((e) => Math.abs(x - e) < RW + SW + 0.2)) for (const e of [-1, 1]) tree(x, c + e * (RW + SW - 0.08), 0.22);
  for (let i = 0; i < (low ? 26 : 46); i++) {
    const x = rr(-EX + 0.3, EX - 0.3), z = rr(BZ0 + 0.7, BZ1 - 0.3), from = Math.hypot((x - px) / (prx + 0.8), (z - pz) / (prz + 0.7));
    if (from > 1 && (x > -EX * 0.4 || Math.abs(z - BZ0 - 1.75) > 0.6) && Math.hypot((x - px) / 2.6, z - pz - prz - 1.05) > 1) tree(x, z, rr(0.24, 0.36));
  }
  for (let i = 0; i < 14; i++) tree(rr(-EX * 0.6, EX * 0.6), rr(-BZ1 + 1.8, -BZ0 - 1.7), rr(0.26, 0.36));

  // ----------------------------------------------------------------- the life
  const cars = new Traffic(random), vans = new Traffic(random), bikes = new Traffic(random), people = new Traffic(random), thin = low ? 2 : tier === 'mid' ? 1.4 : 1;
  for (const [lines, end, ns] of [[NS, RZ, true], [EW, RX, false]] as const) for (const c of lines) for (const e of [-1, 1]) {
    // e = 1 travels towards +z or +x, on the right-hand side of the street.
    const side = ns ? -e : e, at = (off: number): { from: [number, number]; to: [number, number] } => (ns ? { from: [c + side * off, -e * end], to: [c + side * off, e * end] } : { from: [-e * end, c + side * off], to: [e * end, c + side * off] });
    const tram = !ns && c === TRAM;
    if (!tram) { const speed = rr(0.55, 0.75); cars.lane({ ...at(LANE), y: 0, speed, gap: 2.7 * thin }, CARS); if (random() < 0.7) vans.lane({ ...at(LANE), y: 0, speed, gap: 17 }, CARS); }
    bikes.lane({ ...at(tram ? 0.46 : 0.44), y: 0, speed: rr(0.2, 0.28), gap: 2 * thin }, PEOPLE);
    people.lane({ ...at(RW + 0.09), y: 0, speed: rr(0.055, 0.08), gap: 0.62 * thin }, PEOPLE);
    people.lane({ ...at(-RW - 0.035), y: 0, speed: rr(0.055, 0.08), gap: 0.62 * thin }, PEOPLE);
  }
  people.ring(px, pz, prx + 0.55, prz + 0.45, 0, 0.26, 9, PEOPLE); people.ring(px, pz, prx + 0.48, prz + 0.38, 0, -0.2, 6, PEOPLE);
  const still = (x: number, z: number) => { if (free(x, z, 0.03)) people.still(x, z, 0, random() * 6.28, PEOPLE); };
  for (let i = 0; i < 10; i++) still(rr(-EX * 0.4 - 0.8, -EX * 0.4 + 0.8), -EZ - rr(0.32, 0.42));
  for (let i = 0; i < 26 / thin; i++) still(rr(-BX1 + 0.4, -BX0 - 0.4), rr(EZ * 0.5, EZ * 0.68));
  for (let i = 0; i < 20 / thin; i++) still(rr(cx - 1.5, cx + 1.5), rr(cz - 1, cz + 1));
  for (let i = 0; i < 14 / thin; i++) still(rr(-EX + 0.4, EX - 0.4), rr(BZ0 + 0.3, BZ0 + 1.6));
  // The café's umbrellas; the tram at its stop; the bus in its bay.
  const drawn = new Mason(), box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: string) => {
    drawn.box(x0, y0, z0, x1, y1, z1, c, 'xXYzZ');
    ink.color = NAVY;
    for (const h of [y0, y1]) ink.rect(x0, z0, x1, z1, h, 0.01, 0.9);
    for (const [a, b] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as const) ink.line([a, y0, b], [a, y1, b], 0.01, 0.9);
    ink.color = INK;
  };
  for (let i = 0; i < 8; i++) {
    const x = BX0 + 0.35 + (i % 4) * 0.46, z = -BZ0 - 0.4 - Math.floor(i / 4) * 0.52, p = (k: number): [number, number, number] => { const a = (k / 8) * 2 * Math.PI; return [x + Math.sin(a) * 0.17, 0.215, z + Math.cos(a) * 0.17]; };
    for (let k = 0; k < 8; k++) { drawn.quad(p(k), p(k + 1), [x, 0.285, z], [x, 0.285, z], k % 2 ? '#dbe9f8' : '#7fa9d8'); ink.line(p(k), p(k + 1), 0.009); }
    ink.line([x, 0, z], [x, 0.215, z], 0.012);
    for (let k = 0; k < 2 + (i % 2); k++) { const a = k * 2.4 + i; people.still(x + Math.cos(a) * 0.11, z + Math.sin(a) * 0.11, 0, a, PEOPLE); }
  }
  for (let k = 0; k < 3; k++) {
    const x = -EX * 0.4 - 1.07 + k * 0.72;
    box(x, 0.03, TRAM - 0.1, x + 0.68, 0.2, TRAM + 0.1, '#e8f1fc');
    for (let i = 0; i < 5; i++) for (const e of [-1, 1]) { ink.color = NAVY; const a = x + 0.06 + i * 0.12, q = TRAM + e * 0.102; ink.path([[a, 0.11, q], [a + 0.08, 0.11, q], [a + 0.08, 0.165, q], [a, 0.165, q], [a, 0.11, q]], 0.007, 0.8); ink.color = INK; }
  }
  const busX = xR + RW + 0.1, busZ = -EZ * 0.39;
  ink.path([[xR + RW, y, busZ - 0.75], [xR + RW + 0.21, y, busZ - 0.5], [xR + RW + 0.21, y, busZ + 0.5], [xR + RW, y, busZ + 0.75]], 0.022);
  box(busX - 0.085, 0.02, busZ - 0.32, busX + 0.085, 0.21, busZ + 0.32, '#ffe08a');
  word('BUS', xR + RW + 0.14, busZ + 1.1, 0.13, { turn: -Math.PI / 2 });
  for (let i = 0; i < 6; i++) still(xR + RW + 0.27, busZ - 0.3 + i * 0.12);

  // --------------------------------------------------------------- the meshes
  const plain = new MeshBasicMaterial({ vertexColors: true }), lit = new MeshLambertMaterial({ vertexColors: true });
  const ground = new Mesh(fill.geometry(), plain), furniture = new Mesh(drawn.geometry(), lit);
  ground.renderOrder = -5;
  root.add(ground, furniture);

  const g = new BufferGeometry(), put = (name: string, list: number[], n: number) => g.setAttribute(name, new BufferAttribute(new Float32Array(list), n));
  put('position', solid, 3); put('color', tone, 3); put('block', owner, 4);
  const masses = new Mesh(g, blockMaterial(s));
  masses.renderOrder = 0;
  root.add(masses, ink.mesh(pen), canopies(trees, s));
  const text = lettering(words, s, y + 0.001);
  root.add(text);

  const moving = travelling(new MeshLambertMaterial({ vertexColors: true }), clock), rim = travelling(new MeshBasicMaterial({ color: NAVY, vertexColors: false, side: BackSide }), clock, 0.009);
  const shape = (make: (b: Mason) => void) => { const b = new Mason(); make(b); return b.geometry(); };
  const kinds: [Traffic, (b: Mason) => void, boolean][] = [
    [cars, (b) => { b.box(-0.12, 0.018, -0.06, 0.12, 0.072, 0.06, '#ffffff'); b.box(-0.075, 0.072, -0.054, 0.05, 0.118, 0.054, '#ffffff'); }, true],
    [vans, (b) => { b.box(-0.15, 0.018, -0.065, 0.12, 0.12, 0.065, '#ffffff'); b.box(0.12, 0.018, -0.062, 0.17, 0.082, 0.062, '#ffffff'); }, true],
    [bikes, (b) => { for (const x of [-0.045, 0.045]) b.box(x - 0.026, 0, -0.004, x + 0.026, 0.05, 0.004, '#ffffff'); b.box(-0.012, 0.045, -0.012, 0.014, 0.1, 0.012, '#ffffff'); b.box(-0.004, 0.102, -0.012, 0.02, 0.126, 0.012, '#ffffff'); }, false],
    [people, (b) => { b.drum(0, 0, 0, 0.019, 0.013, 0.055, '#ffffff', 6, null); b.drum(0, 0.058, 0, 0.0145, 0.0115, 0.026, '#ffffff', 6); }, false],
  ];
  for (const [t, make, lined] of kinds) {
    if (!t.count) continue;
    if (lined) { const o = t.mesh(shape(make), rim); o.renderOrder = -1; root.add(o); }
    root.add(t.mesh(shape(make), moving));
  }
  const owned = [plain, lit, moving, rim, masses.material];
  return {
    root, turn: (away) => text.face(away),
    dispose() {
      root.traverse((o) => { const m = o as Mesh; m.geometry?.dispose(); if ('isInstancedMesh' in m) (m as unknown as { dispose(): void }).dispose(); });
      text.material.uniforms['map']!.value.dispose(); text.material.dispose();
      (root.getObjectByName('canopies') as Mesh<BufferGeometry, ShaderMaterial>).material.dispose();
      for (const m of owned) m.dispose();
    },
  };
}

/** Flat tones; a block in the way of the board thins out to hatching and then to its lines alone. */
function blockMaterial(s: Sheet): ShaderMaterial {
  return new ShaderMaterial({
    vertexColors: true, toneMapped: false, uniforms: { ...s }, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2,
    vertexShader: `attribute vec4 block; uniform vec3 focus; varying vec3 vC; varying float vFar, vIn; ${ASIDE}
      void main() { vC = color; vIn = aside(block, cameraPosition, focus); vec4 p = modelViewMatrix * vec4(position, 1.); vFar = -p.z; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform vec3 paper; uniform vec2 haze; varying vec3 vC; varying float vFar, vIn;
      void main() {
        if (vIn < .995 && fract((gl_FragCoord.x + gl_FragCoord.y) / 7.) >= vIn) discard;
        gl_FragColor = vec4(mix(vC, paper, smoothstep(haze.x, haze.y, vFar)), 1.);
        #include <colorspace_fragment>
      }`,
  });
}

/** Trees as an architect draws them: a stem and a scalloped ring that always faces you. */
function canopies(list: readonly number[], s: Sheet): Mesh<InstancedBufferGeometry, ShaderMaterial> {
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('tree', new InstancedBufferAttribute(new Float32Array(list), 4));
  g.instanceCount = list.length / 4;
  g.boundingSphere = new Sphere(new Vector3(), 1e3);
  const m = new Mesh(g, new ShaderMaterial({
    transparent: true, toneMapped: false, uniforms: { ...s },
    vertexShader: `attribute vec4 tree; varying vec2 vP; varying float vFar, vS;
      void main() {
        vP = position.xy * vec2(1., 1.55) + vec2(0., -.55); vS = tree.w;
        vec4 p = modelViewMatrix * vec4(tree.x, tree.z * 1.55, tree.y, 1.); vFar = -p.z;
        p.xy += vP * tree.z * .82; gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `uniform vec3 paper; uniform vec2 haze; varying vec2 vP; varying float vFar, vS;
      void main() {
        float r = length(vP), a = atan(vP.y, vP.x) + vS * 6.28, rim = .74 + .13 * abs(sin(a * 4.)), w = fwidth(r) + 1e-4;
        float line = 1. - smoothstep(.035, .035 + w, abs(r - rim)), body = 1. - smoothstep(rim, rim + w, r);
        vec2 q = abs(vP); float cross = (1. - smoothstep(.02, .02 + w, min(q.x, q.y))) * step(r, .42) * .7;
        float stem = (1. - smoothstep(.028, .028 + w, q.x)) * step(vP.y, -.8) * step(-1.9, vP.y) * .85;
        float ink = max(max(line, cross) , stem), a2 = max(ink * .92, body * .55);
        if (a2 < .02) discard;
        gl_FragColor = vec4(mix(paper * 1.12, vec3(.855, .925, 1.), ink), a2 * (1. - smoothstep(haze.x, haze.y, vFar)));
        #include <colorspace_fragment>
      }`,
  }));
  m.material.depthWrite = false;
  m.frustumCulled = false;
  m.renderOrder = 3;
  m.name = 'canopies';
  return m;
}
