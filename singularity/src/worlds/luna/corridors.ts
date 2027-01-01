/** Each side's corridors: ribbed inflatable tubes that go down as a building moves and rise again along their new way. */
import {
  BoxGeometry, CircleGeometry, CylinderGeometry, Group, InstancedMesh, LatheGeometry, Matrix4, Quaternion, SphereGeometry, Vector2, Vector3, type BufferGeometry, type MeshStandardMaterial,
} from 'three';
import type { Piece, Player, Ruleset } from '../../core/types';
import { CUBE, DISC, Q, type Layout } from '../../scene/layout';
import { PAINT } from './buildings';
import { Parts } from './parts';
import { route, signature, WAYS, type Plan } from './router';

const R = 0.09, BULGE = Q / 8, DRUM = R * 2.1, TALL = R * 2 + 0.078, RISE = R + 0.026, FLAT = 0.11;
type Group3 = Player | 'cross';
const GROUPS: readonly Group3[] = ['light', 'dark', 'cross'];

/** One bulge of tube along +z, a rib at its pinch, the side's stripe along the top. */
function bulge(side: Player): BufferGeometry {
  const p = PAINT[side], n = 5, profile = Array.from({ length: n + 1 }, (_, i) => new Vector2(R * (0.86 + 0.16 * Math.sin((i / n) * Math.PI) ** 0.6), (i / n - 0.5) * BULGE));
  // Closed at both ends: where it runs into the low deck of a garden, its end stands free.
  return new Parts().add(new CircleGeometry(R * 0.86, 14), p.metal, [0, 0, BULGE / 2]).add(new CircleGeometry(R * 0.86, 14), p.metal, [0, 0, -BULGE / 2], [0, Math.PI, 0])
    .add(new LatheGeometry(profile, 14).rotateX(Math.PI / 2), side === 'light' ? 0xdfe2e6 : 0x3a404b)
    .add(new LatheGeometry([new Vector2(R * 0.86, -0.009), new Vector2(R * 0.98, -0.006), new Vector2(R * 0.98, 0.006), new Vector2(R * 0.86, 0.009)], 14).rotateX(Math.PI / 2), p.metal, [0, 0, BULGE / 2])
    .add(new BoxGeometry(0.026, 0.01, BULGE * 0.98), p.accent, [0, R * 0.99, 0]).done();
}
function drum(body: number, bands: readonly [number, number][]): BufferGeometry {
  const out = new Parts().add(new CylinderGeometry(DRUM, DRUM, TALL, 28, 1, true), body, [0, TALL / 2, 0]).add(new SphereGeometry(DRUM, 28, 6, 0, 2 * Math.PI, 0, Math.PI / 2), body, [0, TALL, 0], undefined, [1, 0.4, 1]);
  for (const [y, color] of bands) out.add(new CylinderGeometry(DRUM + 0.006, DRUM + 0.006, 0.03, 28), color, [0, TALL * y, 0]);
  return out.add(new SphereGeometry(0.024, 10, 6), 0xffc46a, [0, TALL + DRUM * 0.4 + 0.008, 0], undefined, undefined, 2.4).done();
}
const collar = (side: Player): BufferGeometry => new Parts().add(new CylinderGeometry(R * 1.3, R * 1.3, 0.055, 20).rotateX(Math.PI / 2), PAINT[side].accent).done();

/** A fixed supply of one part, handed out afresh for each plan. */
class Stock {
  readonly mesh: InstancedMesh;
  readonly #at: Matrix4[] = [];
  constructor(g: BufferGeometry, m: MeshStandardMaterial, most: number, readonly radial: boolean) {
    this.mesh = new InstancedMesh(g, m, most);
    this.mesh.count = 0;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }
  clear(): void { this.#at.length = 0; }
  put(m: Matrix4): void { if (this.#at.length < this.mesh.instanceMatrix.count) this.#at.push(m); }
  /** Tubes swell about their own line, rising off the ground as they do; drums as a whole. */
  inflate(s: number): void {
    this.mesh.count = s > FLAT + 0.005 ? this.#at.length : 0;
    this.#at.forEach((m, i) => { scaled.copy(m).scale(size.set(s, s, this.radial ? 1 : s)); if (this.radial) scaled.elements[13]! -= RISE * Math.max(0, 1 - s); this.mesh.setMatrixAt(i, scaled); });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose(): void { this.mesh.geometry.dispose(); this.mesh.dispose(); }
}
const scaled = new Matrix4(), size = new Vector3(), dir = new Vector3(), up = new Vector3(), side3 = new Vector3(), mid = new Vector3(), basis = new Matrix4(), turn = new Quaternion();

interface Net { parts: Stock[]; key: string; s: number; from: number; to: number; t: number; seconds: number; next: (() => void) | null }

export class Corridors {
  readonly root = new Group();
  readonly #tube: Record<Player, Stock>;
  readonly #node: Record<Player, Stock>;
  readonly #collar: Record<Player, Stock>;
  readonly #hub: Stock;
  readonly #nets: Record<Group3, Net>;
  plan: Plan | null = null;

  constructor(paint: MeshStandardMaterial, readonly reduced: boolean) {
    const per = <T>(make: (side: Player) => T): Record<Player, T> => ({ light: make('light'), dark: make('dark') });
    this.#tube = per((s) => new Stock(bulge(s), paint, 1600, true));
    this.#node = per((s) => new Stock(drum(s === 'light' ? 0xdfe2e6 : 0x3a404b, [[0.6, PAINT[s].accent]]), paint, 80, false));
    this.#collar = per((s) => new Stock(collar(s), paint, 260, true));
    this.#hub = new Stock(drum(0x9aa0a7, [[0.4, PAINT.light.accent], [0.72, PAINT.dark.accent]]), paint, 24, false);
    const net = (...parts: Stock[]): Net => ({ parts, key: '', s: FLAT, from: FLAT, to: FLAT, t: 1, seconds: 1, next: null });
    this.#nets = { light: net(this.#tube.light, this.#node.light, this.#collar.light), dark: net(this.#tube.dark, this.#node.dark, this.#collar.dark), cross: net(this.#hub) };
    for (const g of GROUPS) this.root.add(...this.#nets[g].parts.map((p) => p.mesh));
  }

  #go(n: Net, to: number, seconds: number): void { if (n.to !== to || n.t >= 1) Object.assign(n, { from: n.s, to, t: Math.abs(n.s - to) < 1e-3 ? 1 : 0, seconds: this.reduced ? 0.001 : seconds }); }

  /** A building is about to move: its side's tubes, and the shared crossings, go down. */
  deflate(side: Player): void { for (const g of [side, 'cross'] as const) this.#go(this.#nets[g], FLAT, 0.24); }

  /** Lays both networks for where the pieces stand now. One that has not changed stays as it is. */
  lay(pieces: readonly Piece[], rules: Ruleset, layout: Layout, ground: (x: number, z: number) => number, at_once = false): void {
    const plan = (this.plan = route(pieces, rules)), keys = { light: signature(plan, 'light'), dark: signature(plan, 'dark') };
    const all: Record<Group3, string> = { ...keys, cross: [...plan.crossings].sort().join() };
    for (const g of GROUPS) {
      const n = this.#nets[g], build = () => { n.parts.forEach((p) => p.clear()); if (g === 'cross') this.#hubs(plan, layout, ground); else this.#side(g, plan, pieces, layout, ground); };
      if (n.key === all[g] && n.to === 1) continue;
      const rise = () => { build(); n.s = FLAT; this.#go(n, 1, 0.65); };
      n.key = all[g];
      if (at_once) { build(); n.next = null; Object.assign(n, { s: 1, from: 1, to: 1, t: 1 }); n.parts.forEach((p) => p.inflate(1)); }
      else if (n.s <= FLAT + 0.01) rise();
      else { n.next = rise; this.#go(n, FLAT, 0.22); }
    }
  }

  /** True while anything is going up or down. */
  update(dt: number): boolean {
    let busy = false;
    for (const g of GROUPS) {
      const n = this.#nets[g];
      if (n.t >= 1 && !n.next) continue;
      busy = true;
      n.t = Math.min(1, n.t + dt / n.seconds);
      // Up: a little past round, then settling. Down: slowly, then all at once.
      const u = n.t, e = n.to > n.from ? 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2 : u * u;
      n.s = n.t >= 1 ? n.to : n.from + (n.to - n.from) * e;
      if (n.t >= 1 && n.next) { const next = n.next; n.next = null; next(); }
      n.parts.forEach((p) => p.inflate(n.s));
    }
    return busy;
  }

  #frame(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Matrix4 {
    dir.set(x1 - x0, y1 - y0, z1 - z0).normalize();
    side3.crossVectors(up.set(0, 1, 0), dir).normalize();
    up.crossVectors(dir, side3);
    turn.setFromRotationMatrix(basis.makeBasis(side3, up, dir));
    return new Matrix4().compose(mid.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), turn, size.setScalar(1));
  }

  #side(side: Player, plan: Plan, pieces: readonly Piece[], l: Layout, ground: (x: number, z: number) => number): void {
    const tube = this.#tube[side], rings = this.#collar[side], y = (x: number, z: number) => ground(x, z) + RISE;
    const arm = (x0: number, z0: number, x1: number, z1: number) => {
      const length = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(length / BULGE));
      if (length < 0.02) return;
      for (let i = 0; i < n; i++) {
        const a = i / n, b = (i + 1) / n, ax = x0 + (x1 - x0) * a, az = z0 + (z1 - z0) * a, bx = x0 + (x1 - x0) * b, bz = z0 + (z1 - z0) * b;
        tube.put(this.#frame(ax, y(ax, az), az, bx, y(bx, bz), bz).scale(size.set(1, 1, length / n / BULGE)));
      }
    };
    const ring = (x: number, z: number, d: number) => { const [dz, dx] = WAYS[d]!; rings.put(this.#frame(x - dx * 0.03, y(x, z), z - dz * 0.03, x + dx * 0.03, y(x, z), z + dz * 0.03)); };
    /** How far from a square's middle its building's wall stands, on the side a corridor comes in. */
    const wall = (r: number, c: number, d: number): number => {
      const p = pieces.find((q) => r >= q.row && r < q.row + q.h && c >= q.col && c < q.col + q.w && q.owner === side);
      if (p?.type === 'cabeza') return DISC.radius * 1.02;
      // Pieces are a little smaller than the squares they stand on, so their walls draw in from the outer squares.
      const [dr, dc] = WAYS[d]!, cx = p ? l.x(p.col + p.w / 2) + (c + 0.5 - p.col - p.w / 2) * CUBE : l.x(c + 0.5), cz = p ? l.z(p.row + p.h / 2) + (r + 0.5 - p.row - p.h / 2) * CUBE : l.z(r + 0.5);
      return -((cx - l.x(c + 0.5)) * dc + (cz - l.z(r + 0.5)) * dr) + CUBE / 2 - 0.02;
    };
    const cols = l.cols;
    for (const [k, mask] of plan.net[side]) {
      const r = Math.floor(k / cols), c = k % cols, [x, z] = l.centre({ row: r, col: c }), cross = plan.crossings.has(k), ways = [0, 1, 2, 3].filter((d) => mask & (1 << d));
      const straight = ways.length === 2 && (ways[0]! ^ 1) === ways[1]!, stop = cross || !straight ? DRUM * 0.92 : 0;
      for (const d of ways) {
        const [dr, dc] = WAYS[d]!, nr = r + dr, nc = c + dc, open = plan.net[side].has(nr * cols + nc) && nr >= 0 && nc >= 0 && nr < l.rows && nc < cols;
        const reach = open ? Q / 2 : Q - wall(nr, nc, d);
        arm(x + dc * stop, z + dr * stop, x + dc * (reach + (open ? 0 : 0.05)), z + dr * (reach + (open ? 0 : 0.05)));
        if (!open) ring(x + dc * reach, z + dr * reach, d);
        if (stop) ring(x + dc * (DRUM + 0.02), z + dr * (DRUM + 0.02), d);
      }
      if (!straight && !cross) this.#node[side].put(new Matrix4().makeTranslation(x, ground(x, z), z));
    }
    for (const n of plan.necks) {
      if (n.side !== side) continue;
      const [ax, az] = l.centre(n.from), [bx, bz] = l.centre(n.to), [dr, dc] = WAYS[n.way]!, a = wall(n.from.row, n.from.col, n.way ^ 1), b = wall(n.to.row, n.to.col, n.way);
      const x0 = ax + dc * a, z0 = az + dr * a, x1 = bx - dc * b, z1 = bz - dr * b;
      if ((x1 - x0) * dc + (z1 - z0) * dr < 0.03) continue;
      arm(x0 - dc * 0.04, z0 - dr * 0.04, x1 + dc * 0.04, z1 + dr * 0.04);
      ring(x0, z0, n.way); ring(x1, z1, n.way);
    }
  }

  #hubs(plan: Plan, l: Layout, ground: (x: number, z: number) => number): void {
    for (const k of plan.crossings) { const [x, z] = l.centre({ row: Math.floor(k / l.cols), col: k % l.cols }); this.#hub.put(new Matrix4().makeTranslation(x, ground(x, z), z)); }
  }

  dispose(): void { for (const g of GROUPS) this.#nets[g].parts.forEach((p) => p.dispose()); }
}
