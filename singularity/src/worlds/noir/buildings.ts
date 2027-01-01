/** The pieces: tenements, warehouses and hotels of about 1940, and the round newsstand that is the Cabeza. */
import type { BufferGeometry } from 'three';
import type { Piece, Player } from '../../core/types';
import { hash, seeded } from '../../scene/kit';
import { CUBE } from '../../scene/layout';
import { cubesOf, M, Mason, type V3 } from './mason';
import { PRINT } from './print';

interface Stone { wall: number; kind: number; trim: number; cornice: number; roof: number; frame: number; iron: number }
/** Soot-black brick with pale quoins and courses, so its edges always read; and clean limestone. */
const STONE: Record<Player, Stone> = {
  dark: { wall: 0.021, kind: M.brick, trim: 0.27, cornice: 0.24, roof: 0.016, frame: 0.05, iron: 0.012 },
  light: { wall: 0.4, kind: M.ashlar, trim: 0.56, cornice: 0.7, roof: 0.2, frame: 0.1, iron: 0.03 },
};

const BAYS = 4, BAY = CUBE / BAYS, INSET = 0.014;
/** Where a wall ends at a corner, and a hair before that the awning over its shops. */
const HALF = CUBE / 2 - INSET, AWNING = HALF - 0.005;
/** Outward, and along the wall as seen from the street. */
const SIDES = [
  { n: [0, 0, 1], u: [1, 0, 0] }, { n: [1, 0, 0], u: [0, 0, -1] }, { n: [0, 0, -1], u: [-1, 0, 0] }, { n: [-1, 0, 0], u: [0, 0, 1] },
] as const;

type Face = (u: number, v: number, out: number) => V3;

/** `plain`: the same building, its openings painted on, for its image in the wet street and for boards seen from far off. */
export function building(p: Piece, sign: boolean, plain = false): BufferGeometry {
  const m = new Mason(), s = STONE[p.owner], random = seeded(hash(`${p.id}|${p.type}`)), { list, has } = cubesOf(p);
  const X = (p.w * CUBE) / 2, Y = (p.z * CUBE) / 2, Z = (p.h * CUBE) / 2;
  const busy = 0.26 + random() * 0.14, tall = p.z * CUBE;
  let hung = false;
  m.plain = plain;

  for (const [x, y, z] of list) {
    m.at = [(x + 0.5) * CUBE - X, y * CUBE - Y, (z + 0.5) * CUBE - Z];
    for (const { n, u } of SIDES) {
      if (has(x + n[0], y, z + n[2])) continue;
      const half = HALF, beside = (k: number) => has(x + u[0] * k, y, z + u[2] * k), inner = (k: number) => has(x + u[0] * k + n[0], y, z + u[2] * k + n[2]);
      // Walls stop short at outer corners and run on where they meet another wall.
      const ends = [-1, 1].map((k) => (inner(k) ? CUBE / 2 + INSET : beside(k) ? CUBE / 2 : half)) as [number, number];
      const at: Face = (a, b, out) => [u[0] * a + n[0] * (half + out), b, u[2] * a + n[2] * (half + out)];
      wall(m, s, at, u, n, ends, y === 0, busy, random, [x * n[2] * n[2] + z * n[0] * n[0], y]);
      if (!plain && y === 0) for (const k of [0, 1]) if (ends[k] === half) awningEnd(m, s, at, n, (k * 2 - 1) * AWNING, k * 2 - 1);
      for (const k of [0, 1]) if (!beside(k * 2 - 1) && !inner(k * 2 - 1)) quoins(m, s, at, u, n, (k * 2 - 1) * half, k * 2 - 1);
      const taller = (k: number, out: number) => has(x + u[0] * k + n[0] * out, y + 1, z + u[2] * k + n[2] * out);
      if (!has(x, y + 1, z)) cornice(m, s, at, u, n, [-1, 1].map((k) => (inner(k) ? (taller(k, 1) ? 3 : 0) : !beside(k) ? 2 : taller(k, 0) ? 3 : 1)) as [number, number]);
      if (sign && !hung && n[0] === 1 && !beside(-1) && !inner(-1)) { hung = true; blade(m, at, u, n, 0.04 - half, Math.min(0.8 * tall, 1.05)); }
    }
    /** How far a roof or an underside reaches on each side: to the walls, which stand back from the cubes' own; so beside a part that goes on up, or down, further than its cube. */
    const reach = (on: number) => [[1, 0], [-1, 0], [0, -1], [0, 1]].map(([i, k]) => CUBE / 2 + (!has(x + i!, y, z + k!) ? -INSET : has(x + i!, y + on, z + k!) ? INSET : 0)) as [number, number, number, number];
    if (!has(x, y + 1, z)) { const [e, w, b, f] = reach(1).map((v) => Math.max(v, CUBE / 2)) as [number, number, number, number]; m.quad([-w, CUBE - 0.012, f], [w + e, 0, 0], [0, 0, -b - f], s.roof, M.roof, [x + 0.5 - w / CUBE, z + 0.5 - f / CUBE, x + 0.5 + e / CUBE, z + 0.5 + b / CUBE]); }
    if (!has(x, y - 1, z)) {
      // On the ground too: a roll tips it up into view.
      const [e, w, b, f] = reach(-1), nook = (i: number, k: number) => (has(x + i, y, z) && has(x, y, z + k) && !has(x + i, y, z + k) ? INSET : 0);
      const strip = (z0: number, z1: number, l = 0, r = 0) => m.quad([l - w, 0, z0], [w + e - l - r, 0, 0], [0, 0, z1 - z0], s.trim * 0.4);
      // In an inner corner the walls on both sides stand back from it: there it's cut out.
      const [bl, br, fl, fr] = [nook(-1, -1), nook(1, -1), nook(-1, 1), nook(1, 1)], [b0, f0] = [Math.max(bl!, br!), Math.max(fl!, fr!)];
      if (b0) strip(-b, b0 - b, bl, br);
      strip(b0 - b, f - f0);
      if (f0) strip(f - f0, f, fl, fr);
      if (y) for (const k of [-0.25, 0, 0.25]) m.box(k * CUBE, -0.03, 0, 0.035, 0.03, CUBE - 0.06, s.trim * 0.5, M.plain, true);
    }
  }
  roofs(m, s, p, list.filter(([x, y, z]) => !has(x, y + 1, z)), random, X, Y, Z);
  if (p.z >= 2) escape(m, s, list, has, random, X, Y, Z);
  return m.build();
}

/** One cube's worth of wall: four floors of four bays, every window a real opening with a sill and a lintel. */
function wall(m: Mason, s: Stone, at: Face, u: V3, n: V3, [e0, e1]: [number, number], street: boolean, busy: number, random: () => number, [col, row]: [number, number]): void {
  const w = 0.5 * BAY, x0 = (BAY - w) / 2, deep = m.plain ? 0 : 0.026, up = (v: number): V3 => [0, v, 0], along = (v: number): V3 => [u[0] * v, 0, u[2] * v], inward: V3 = [-n[0] * deep, 0, -n[2] * deep];
  const patch = (a: number, b: number, v0: number, v1: number, tint: number | [number, number] = s.wall, kind = s.kind, out = 0) => {
    if (b - a > 1e-5 && v1 - v0 > 1e-5) m.quad(at(a, v0, out), along(b - a), up(v1 - v0), tint, kind, [col * CUBE + a, row * CUBE + v0, col * CUBE + b, row * CUBE + v1]);
  };
  let from = 0;
  if (street) {
    from = 1;
    // The ground floor: a shop window between piers, a door, and the band that carries the shop's name.
    const door = Math.floor(random() * 3) * BAY - CUBE / 2 + BAY, lit = random() < 0.62 ? 1 : 0, seed = random();
    patch(-e0, e1, 0, 0.022, s.trim * 0.35, M.plain);
    patch(-e0, e1, BAY * 0.86, BAY, s.trim * 0.8, M.plain);
    const [a0, a1] = [e0, e1].map((e) => (e === HALF ? AWNING : e)) as [number, number], run = along(a0 + a1);
    m.quad(at(-a0, BAY * 0.84, 0.03), run, [-n[0] * 0.03, 0.028, -n[2] * 0.03], s.trim * 0.55, M.metal);
    m.quad(at(-a0, BAY * 0.79, 0.03), run, up(BAY * 0.05), s.trim * 0.7, M.metal);
    if (!m.plain) m.quad(at(-a0, BAY * 0.79, 0), run, [n[0] * 0.03, 0, n[2] * 0.03], s.trim * 0.15);
    patch(-e0, -CUBE / 2 + 0.045, 0.022, BAY * 0.86, s.trim * 0.6, M.plain);
    patch(CUBE / 2 - 0.045, e1, 0.022, BAY * 0.86, s.trim * 0.6, M.plain);
    m.quad(at(-CUBE / 2 + 0.045, 0.022, -0.012), along(CUBE - 0.09), up(BAY * 0.86 - 0.022), 0.02, M.shop, [0, 0, 3.6, 1], seed + lit);
    if (!m.plain) {
      const a = -CUBE / 2 + 0.045, h = BAY * 0.86 - 0.022, back: V3 = [-n[0] * 0.012, 0, -n[2] * 0.012], out: V3 = [n[0] * 0.012, 0, n[2] * 0.012];
      m.quad(at(a, 0.022, 0), along(-2 * a), back, s.trim * 0.35);
      m.quad(at(a, BAY * 0.86, -0.012), along(-2 * a), out, s.trim * 0.15);
      m.quad(at(a, 0.022, 0), back, up(h), s.trim * 0.3);
      m.quad(at(-a, 0.022, -0.012), out, up(h), s.trim * 0.4);
    }
    m.quad(at(door, 0.01, -0.008), along(0.075), up(BAY * 0.72), 0.006, M.plain);
  }
  for (let f = from; f < BAYS; f++) {
    const y = f * BAY, v0 = y + 0.2 * BAY, v1 = y + 0.82 * BAY;
    patch(-e0, e1, y, v0); patch(-e0, e1, v1, y + BAY);
    for (let b = 0; b <= BAYS; b++) patch(b ? b * BAY - CUBE / 2 - x0 : -e0, b < BAYS ? b * BAY - CUBE / 2 + x0 : e1, v0, v1);
    for (let b = 0; b < BAYS; b++) {
      const a = b * BAY - CUBE / 2 + x0, c = a + w, h = v1 - v0, r = random(), lit = r < busy ? 1 : 0;
      m.quad([...at(a, v0, 0)].map((v, i) => v + inward[i]!) as unknown as V3, along(w), up(h), s.frame, M.window, [0, 0, 1, 1], random() * 0.999 + lit);
      if (!m.plain) {
        m.quad(at(a, v0, 0), inward, up(h), s.wall * 0.45);
        m.quad(at(c, v0, -deep), [-inward[0], 0, -inward[2]], up(h), s.wall * 0.6);
        m.quad(at(a, v1, -deep), along(w), [-inward[0], 0, -inward[2]], s.wall * 0.2);
        m.quad(at(a, v0, 0), along(w), inward, s.trim * 0.8);
      }
      ledge(m, at, u, n, a - 0.012, c + 0.012, v0 - 0.016, 0.016, 0.016, s.trim);
      ledge(m, at, u, n, a - 0.018, c + 0.018, v1, 0.024, 0.006, s.trim * 0.86);
    }
  }
  // A stone course over the shops, and one half way up.
  // A hair past the corner: it hangs a little below the cube, and its end would lie in the plane of a wall down there.
  for (const f of street ? [1] : [0]) ledge(m, at, u, n, -e0 - 0.002, e1 + 0.002, f * BAY - 0.006, 0.018, 0.012, s.trim, f ? 0 : 0.006);
}

/** A stone standing out from the wall: front, top, underside and ends; and its back, as far as it `hangs` below the wall, which shows from below where a part stands out over nothing. */
function ledge(m: Mason, at: Face, u: V3, n: V3, a: number, b: number, v: number, h: number, out: number, tint: number, hangs = 0): void {
  const along: V3 = [u[0] * (b - a), 0, u[2] * (b - a)], back: V3 = [-n[0] * out, 0, -n[2] * out], front: V3 = [n[0] * out, 0, n[2] * out];
  m.quad(at(a, v, out), along, [0, h, 0], tint);
  if (m.plain) return;
  m.quad(at(a, v + h, out), along, back, tint);
  m.quad(at(a, v, 0), along, front, tint * 0.3);
  m.quad(at(a, v, 0), front, [0, h, 0], tint * 0.8);
  m.quad(at(b, v, out), back, [0, h, 0], tint * 0.8);
  if (hangs) m.quad(at(b, v, 0), [-along[0], 0, -along[2]], [0, hangs, 0], tint * 0.3);
}

/** What closes the awning over the shops where it ends at a corner. */
function awningEnd(m: Mason, s: Stone, at: Face, n: V3, a: number, way: number): void {
  const lo = BAY * 0.79, hi = BAY * 0.84, t = s.trim * 0.5, side: V3 = [n[2] * way, 0, -n[0] * way], [p, q, r] = [at(a, hi, 0), at(a, hi, 0.03), at(a, hi + 0.028, 0)];
  m.quad(at(a, lo, way > 0 ? 0.03 : 0), [-n[0] * 0.03 * way, 0, -n[2] * 0.03 * way], [0, hi - lo, 0], t, M.metal);
  for (const v of way > 0 ? [p, r, q] : [p, q, r]) m.vertex(v, side, t, 0, 0, M.metal, 0);
}

/** Long and short corner stones. */
function quoins(m: Mason, s: Stone, at: Face, u: V3, n: V3, corner: number, way: number): void {
  const n6 = 9, h = CUBE / n6;
  for (let i = 0; i < n6; i++) {
    // A hair short of the corner, in whose plane the ends of ledges and awnings lie.
    const l = (i % 2 ? 0.036 : 0.06) - 0.002, end = corner - 0.002 * way, a = way > 0 ? end - l : end;
    m.quad(at(a, i * h + 0.004, 0.004), [u[0] * l, 0, u[2] * l], [0, h - 0.008, 0], s.trim * (s.kind === M.brick ? 0.95 : 1.05));
    const edge = way > 0 ? a : a + l;
    if (m.plain) continue;
    m.quad(at(edge, i * h + 0.004, way > 0 ? 0 : 0.004), [n[0] * 0.004 * way, 0, n[2] * 0.004 * way], [0, h - 0.008, 0], s.trim * 0.4);
    // And at the corner itself: from the next wall one looked in behind them.
    m.quad(at(end, i * h + 0.004, way > 0 ? 0.004 : 0), [-n[0] * 0.004 * way, 0, -n[2] * 0.004 * way], [0, h - 0.008, 0], s.trim * 0.7);
    m.quad(at(a, (i + 1) * h - 0.004, 0.004), [u[0] * l, 0, u[2] * l], [-n[0] * 0.004, 0, -n[2] * 0.004], s.trim);
    m.quad(at(a, i * h + 0.004, 0), [u[0] * l, 0, u[2] * l], [n[0] * 0.004, 0, n[2] * 0.004], s.trim * 0.3);
  }
}

/** Frieze, dentils and a projecting cornice, with the parapet behind it. Ends: 0 inner corner, 1 runs on, 2 outer corner, 3 stops at a part that goes on up, beside it or in front. */
function cornice(m: Mason, s: Stone, at: Face, u: V3, n: V3, ends: [number, number]): void {
  const out = 0.034, reach = (k: 0 | 1, o: number) => (ends[k] === 2 ? CUBE / 2 - INSET + o : ends[k] === 1 ? CUBE / 2 : CUBE / 2 + INSET - (ends[k] ? 0 : o));
  const top = CUBE + 0.03, run = (v: number, h: number, o: number, tint: number) => {
    const a = -reach(0, o), b = reach(1, o), along: V3 = [u[0] * (b - a), 0, u[2] * (b - a)];
    m.quad(at(a, v, o), along, [0, h, 0], tint);
    return { a, along };
  };
  /** From end to end for whatever reaches from one depth to another: in an inner corner the one further in runs on the longest. */
  const span = (o0: number, o1: number) => { const a = -Math.max(reach(0, o0), reach(0, o1)), b = Math.max(reach(1, o0), reach(1, o1)); return { a, along: [u[0] * (b - a), 0, u[2] * (b - a)] as V3 }; };
  run(CUBE - 0.064, 0.026, 0.008, s.trim * 0.75);
  if (!m.plain) { const low = span(0, 0.008); m.quad(at(low.a, CUBE - 0.064, 0), low.along, [n[0] * 0.008, 0, n[2] * 0.008], s.trim * 0.25); }
  for (let i = 0; i < 12; i++) {
    // At a corner the last one ends with the frieze it stands on.
    const at0 = ((i + 0.25) / 12) * CUBE - CUBE / 2, a = ends[0] === 2 ? Math.max(at0, -reach(0, 0.008)) : at0, b = ends[1] === 2 ? Math.min(at0 + 0.036, reach(1, 0.008)) : at0 + 0.036, w: V3 = [u[0] * (b - a), 0, u[2] * (b - a)];
    m.quad(at(a, CUBE - 0.038, 0.02), w, [0, 0.02, 0], s.trim);
    if (m.plain) continue;
    m.quad(at(a, CUBE - 0.038, 0.008), w, [n[0] * 0.012, 0, n[2] * 0.012], s.trim * 0.4);
    if (i === 0 && ends[0] === 2) m.quad(at(a, CUBE - 0.038, 0.008), [n[0] * 0.012, 0, n[2] * 0.012], [0, 0.02, 0], s.trim * 0.7);
    if (i === 11 && ends[1] === 2) m.quad(at(b, CUBE - 0.038, 0.02), [-n[0] * 0.012, 0, -n[2] * 0.012], [0, 0.02, 0], s.trim * 0.7);
  }
  run(CUBE - 0.038, 0.02, 0.008, s.trim * 0.18);
  run(CUBE - 0.018, 0.022, out, s.cornice);
  const under = span(0.008, out), over = span(out, -0.03);
  m.quad(at(under.a, CUBE - 0.018, 0.008), under.along, [n[0] * (out - 0.008), 0, n[2] * (out - 0.008)], s.cornice * 0.35);
  m.quad(at(over.a, CUBE + 0.004, out), over.along, [-n[0] * (out + 0.03), 0, -n[2] * (out + 0.03)], s.cornice);
  // Where the next part goes on up it ends in the open, in front of that one's wall or beside it: frieze, cornice and parapet.
  const thick = 0.022;
  if (!m.plain) for (const k of [0, 1] as const) if (ends[k] === 3) for (const [v, h, o0, o1] of [[CUBE - 0.064, 0.046, 0, 0.008], [CUBE - 0.018, 0.022, 0, out], [CUBE - 0.012, 0.042, -thick, 0]] as const) {
    const way = k * 2 - 1, d = (o0 - o1) * way; m.quad(at(way * reach(k, 0), v, k ? o1 : o0), [n[0] * d, 0, n[2] * d], [0, h, 0], s.trim * 0.6);
  }
  // The parapet: outside, coping, and the inner face you see across the roof.
  const coping = span(0, -thick);
  run(CUBE, top - CUBE, 0, s.wall * 1.1 + s.trim * 0.15);
  m.quad(at(coping.a, top, 0), coping.along, [-n[0] * thick, 0, -n[2] * thick], s.cornice);
  const i0 = -reach(0, -thick), i1 = reach(1, -thick);
  m.quad(at(i1, CUBE - 0.012, -thick), [u[0] * (i0 - i1), 0, u[2] * (i0 - i1)], [0, top - CUBE + 0.012, 0], s.wall * 0.8 + s.roof * 0.4);
}

/** What stands on the roofs: stair heads, chimneys, a skylight, and on the taller ones the wooden tank on its legs. */
function roofs(m: Mason, s: Stone, p: Piece, tops: readonly [number, number, number][], random: () => number, X: number, Y: number, Z: number): void {
  const high = Math.max(...tops.map((c) => c[1])), best = tops.filter((c) => c[1] === high), tank = best[Math.floor(random() * best.length)]!;
  for (const c of tops) {
    m.at = [(c[0] + 0.5) * CUBE - X, (c[1] + 1) * CUBE - Y - 0.012, (c[2] + 0.5) * CUBE - Z];
    const side = random() < 0.5 ? -1 : 1, end = random() < 0.5 ? -1 : 1, r = random();
    if (c === tank && (p.z > 1 || p.w * p.h > 1 || p.owner === 'light')) waterTank(m, side * 0.13, end * 0.12, 1, s, !m.plain);
    else if (r < 0.55) {
      m.box(side * 0.2, 0, end * 0.16, 0.2, 0.13, 0.15, s.wall * 1.1, s.kind, false, s.roof * 1.3, M.plain);
      m.box(side * 0.2, 0.13, end * 0.16, 0.22, 0.012, 0.17, s.trim * 0.8, M.plain, true);
      m.quad([side * 0.2 - 0.03, 0, end * 0.16 + 0.076], [0.055, 0, 0], [0, 0.095, 0], 0.008);
    } else {
      // A skylight with someone still at work under it, its gables of iron.
      const x = side * 0.12, z = end * 0.1;
      m.box(x, 0, z, 0.24, 0.03, 0.17, s.trim * 0.5, M.metal);
      m.quad([x - 0.105, 0.03, z + 0.07], [0.21, 0, 0], [0, 0.036, -0.07], 0.02, M.shop, [0, 0, 1.4, 1], random() + (r < 0.8 ? 1 : 0));
      m.quad([x + 0.105, 0.03, z - 0.07], [-0.21, 0, 0], [0, 0.036, 0.07], 0.02, M.shop, [0, 0, 1.4, 1], random());
      for (const way of [-1, 1]) for (const [y, d] of [[0.03, 0.07], [0.03, -0.07], [0.066, 0]] as const) m.vertex([x + way * 0.105, y, z + d * way], [way, 0, 0], s.trim * 0.4, 0, 0, M.metal, 0);
    }
    const cx = -side * 0.27, cz = -end * 0.24;
    m.box(cx, 0, cz, 0.075, 0.1, 0.05, s.wall * 0.9, s.kind);
    m.box(cx, 0.1, cz, 0.088, 0.012, 0.062, s.trim, M.plain, true);
    for (const d of [-0.018, 0.018]) m.turned(cx + d, cz, [[0.01, 0.112], [0.008, 0.14], [0, 0.14]], 6, 0.09);
  }
}

export function waterTank(m: Mason, x: number, z: number, k: number, s: { iron: number }, fine = true): void {
  const r = 0.115 * k, leg = 0.13 * k, h = 0.19 * k, y = leg + 0.012 * k;
  for (const a of [-1, 1]) for (const b of [-1, 1]) m.bar([x + a * r * 0.78, 0, z + b * r * 0.78], [x + a * r * 0.66, leg, z + b * r * 0.66], 0.013 * k, s.iron);
  if (fine) for (const a of [-1, 1]) { m.bar([x + a * r * 0.75, 0.02 * k, z - r * 0.75], [x + a * r * 0.68, leg, z + r * 0.68], 0.006 * k, s.iron); m.bar([x - r * 0.75, 0.02 * k, z + a * r * 0.75], [x + r * 0.68, leg, z + a * r * 0.68], 0.006 * k, s.iron); }
  const n = fine ? 14 : 9;
  m.turned(x, z, [[0, leg], [r * 1.02, leg], [r * 1.02, y], [r * 0.9, y]], n, s.iron);
  m.turned(x, z, [[r, y, 0.045], [r * 0.95, y + h, 0.09]], n, 0.06);
  if (fine) for (const v of [0.18, 0.5, 0.8]) m.turned(x, z, [[r * 0.94, y + h * v], [r * 1.02, y + h * v], [r * 1.02, y + h * v + 0.007 * k], [r * 0.94, y + h * v + 0.007 * k]], 14, s.iron * 0.5);
  m.turned(x, z, [[r * 0.9, y + h - 0.006 * k, 0.01], [r * 1.12, y + h - 0.006 * k, 0.02], [r * 1.12, y + h, 0.16], [0, y + h + 0.095 * k, 0.24]], n, 0.16);
}

/** Iron landings and switchback stairs down one wall that is clear from top to street. */
function escape(m: Mason, s: Stone, list: readonly [number, number, number][], has: (x: number, y: number, z: number) => boolean, random: () => number, X: number, Y: number, Z: number): void {
  const levels = Math.max(...list.map((c) => c[1])) + 1, spots = [];
  for (const [x, y, z] of list) for (const side of SIDES) {
    if (y || has(x + side.n[0], 0, z + side.n[2])) continue;
    let clear = true;
    for (let l = 0; l < levels; l++) clear &&= has(x, l, z) && !has(x + side.n[0], l, z + side.n[2]);
    if (clear) spots.push({ x, z, side });
  }
  const spot = spots[Math.floor(random() * spots.length)];
  if (!spot) return;
  m.at = [(spot.x + 0.5) * CUBE - X, -Y, (spot.z + 0.5) * CUBE - Z];
  const { n, u } = spot.side, half = HALF, w = 0.2, d = 0.062, t = 0.006, iron = s.iron;
  const at: Face = (a, b, out) => [u[0] * a + n[0] * (half + out), b, u[2] * a + n[2] * (half + out)];
  const floors = levels * BAYS;
  for (let f = 1; f < floors; f++) {
    const y = f * BAY + 0.022, way = f % 2 ? 1 : -1;
    m.quad(at(-w, y, d), [u[0] * 2 * w, 0, u[2] * 2 * w], [-n[0] * d, 0, -n[2] * d], iron);
    m.quad(at(-w, y - 0.006, 0), [u[0] * 2 * w, 0, u[2] * 2 * w], [n[0] * d, 0, n[2] * d], iron);
    m.quad(at(-w, y - 0.006, d), [u[0] * 2 * w, 0, u[2] * 2 * w], [0, 0.008, 0], iron * 2);
    if (!m.plain) { m.quad(at(-w, y - 0.006, 0), [n[0] * d, 0, n[2] * d], [0, 0.006, 0], iron * 2); m.quad(at(w, y - 0.006, d), [-n[0] * d, 0, -n[2] * d], [0, 0.006, 0], iron * 2); }
    m.bar(at(-w, y + 0.06, d), at(w, y + 0.06, d), t, iron * 2);
    if (!m.plain) for (let i = 0; i <= 6; i++) m.bar(at(-w + (i * w) / 3, y, d), at(-w + (i * w) / 3, y + 0.06, d), t * 0.7, iron * 2);
    for (const e of [-w, w]) m.bar(at(e, y + 0.06, 0), at(e, y + 0.06, d), t, iron * 2);
    if (f < floors - 1) m.bar(at(-way * w * 0.8, y, d * 0.6), at(way * w * 0.8, y + BAY, d * 0.6), 0.012, iron * 1.5);
  }
  for (const e of [-0.02, 0.02]) m.bar(at(w * 0.6 + e, 0.06, d), at(w * 0.6 + e, BAY + 0.02, d), t, iron * 2);
}

/** HOTEL, in red neon down the corner of one building: the only colour in the city. */
function blade(m: Mason, at: Face, u: V3, n: V3, x: number, h: number): void {
  const w = h * 0.19, t = 0.03, o = (a: number, b: number, d: number) => at(x + a, 0.16 + b, 0.02 + d);
  const out: V3 = [n[0] * w, 0, n[2] * w], back: V3 = [-n[0] * w, 0, -n[2] * w], wide: V3 = [u[0] * t, 0, u[2] * t];
  m.quad(o(-t / 2, 0, 0), out, [0, h, 0], 1, M.neon, PRINT.hotel);
  m.quad(o(t / 2, 0, w), back, [0, h, 0], 1, M.neon, PRINT.hotel);
  m.quad(o(-t / 2, 0, w), wide, [0, h, 0], 1, M.metal);
  m.quad(o(t / 2, 0, 0), [-wide[0], 0, -wide[2]], [0, h, 0], 0.02, M.metal);
  m.quad(o(-t / 2, h, w), wide, back, 0.06, M.metal);
  m.quad(o(-t / 2, 0, 0), wide, out, 0.01, M.metal);
}

/** The Cabeza: a newsstand on its corner, papers racked round the drum, a dome, and a street clock at ten to midnight. */
export function newsstand(owner: Player): BufferGeometry {
  const m = new Mason(), dark = owner === 'dark', body = dark ? 0.014 : 0.72, trim = dark ? 0.5 : 0.95, dome = dark ? 0.018 : 0.66, r = 0.262, y0 = -0.1033;
  m.at = [0, y0, 0];
  m.turned(0, 0, [[0, 0], [0.433, 0], [0.433, 0.03], [0.424, 0.038], [0, 0.038]], 48, dark ? 0.32 : 0.8);
  m.turned(0, 0, [[0.36, 0.038], [0.36, 0.05], [0, 0.05]], 40, dark ? 0.03 : 0.5);
  m.turned(0, 0, [[r + 0.012, 0.05], [r + 0.012, 0.085], [r, 0.09], [r, 0.1]], 36, body, M.metal);
  // Eight bays: racks of papers, and a lit counter front and back.
  for (let i = 0; i < 12; i++) {
    const a0 = ((i - 0.5) / 12) * 2 * Math.PI, a1 = ((i + 0.5) / 12) * 2 * Math.PI, p: V3 = [Math.sin(a0) * r, 0.1, Math.cos(a0) * r], q: V3 = [Math.sin(a1) * r, 0.1, Math.cos(a1) * r];
    const open = i % 6 === 0, sheet = PRINT.sheets[i % PRINT.sheets.length]!;
    m.quad(p, [q[0] - p[0], 0, q[2] - p[2]], [0, 0.15, 0], open ? 0.9 : 0.6, open ? M.glow : M.print, open ? [0, 0, 1, 1] : sheet);
    m.bar(p, [p[0], 0.25, p[2]], 0.014, trim, M.metal);
  }
  m.turned(0, 0, [[r - 0.02, 0.246], [0.345, 0.236], [0.345, 0.246], [r + 0.02, 0.268], [r - 0.01, 0.272]], 36, body * 1.2, M.metal);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), w = 0.26, o = 0.288;
    m.quad([s * o - (c * w) / 2, 0.262, c * o + (s * w) / 2], [c * w, 0, -s * w], [0, 0.062, 0], 1, M.print, PRINT.news);
    m.quad([s * o + (c * w) / 2, 0.262, c * o - (s * w) / 2], [-c * w, 0, s * w], [0, 0.062, 0], trim * 0.35, M.metal);
  }
  const rise = (k: number, d = 0): [number, number] => [(r + d) * Math.cos((k * Math.PI) / 2), 0.268 + 0.2 * Math.sin((k * Math.PI) / 2) + d * k];
  m.turned(0, 0, Array.from({ length: 9 }, (_, k) => rise(k / 8)), 36, dome, M.metal);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 2 * Math.PI;
    for (let k = 0; k < 7; k++) { const [ra, ya] = rise(k / 7.6, 0.002), [rb, yb] = rise((k + 1) / 7.6, 0.002); m.bar([Math.cos(a) * ra, ya, Math.sin(a) * ra], [Math.cos(a) * rb, yb, Math.sin(a) * rb], 0.011, trim, M.metal); }
  }
  m.turned(0, 0, [[0.05, 0.458], [0.05, 0.478], [0.022, 0.49], [0.026, 0.512], [0, 0.545]], 12, trim, M.metal);
  // The clock.
  const x = 0.32, z = 0.2;
  m.turned(x, z, [[0.026, 0.038], [0.022, 0.07], [0.009, 0.085], [0.008, 0.46]], 8, body * 1.5, M.metal);
  for (const s of [1, -1]) m.quad([x - 0.062 * s, 0.46, z + 0.021 * s], [0.124 * s, 0, 0], [0, 0.124, 0], 1, M.clock);
  m.box(x, 0.455, z, 0.134, 0.134, 0.04, trim * 0.6, M.metal, true);
  return m.build();
}
