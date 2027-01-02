/** The board: a district of the city. Every square is a block on its own kerb, the streets between them are the grid. */
import { BoxGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, type BufferGeometry, type Material, type Object3D } from 'three';
import type { Piece, Ruleset, Square } from '../../core/types';
import { painted, seeded } from '../../scene/kit';
import { Q, SLAB, type Layout } from '../../scene/layout';
import type { Tier } from '../../scene/world';
import { glows, pools } from './city';
import { Traffic, type Clock } from './life';
import { lot, type LotKind } from './lots';
import { Mason, type Hour } from './massing';
import { PAINTS, car, craneMast, craneTop, lamp } from './props';

/** Width of a street, and how far the roadway lies below the blocks. */
const ROAD = 0.17, DROP = 0.022, BLOCK = Q - ROAD;
const KINDS: LotKind[] = ['park', 'lawn', 'plaza', 'subway', 'court', 'site', 'frame'];
const BAG: LotKind[] = ['park', 'park', 'park', 'park', 'lawn', 'lawn', 'lawn', 'plaza', 'plaza', 'subway', 'court', 'court', 'site'];
const LINES = ['#e8b81b', '#2f86d6'];

interface Lot { kind: LotKind; at: Square; slot: number; turn: number; crane: number; grown: number; slow: boolean }
interface Crane { x: number; z: number; from: number; to: number; t: number; next: number; high: number }

const same = (a: Square, b: Square) => a.row === b.row && a.col === b.col;
const m4 = new Matrix4(), k4 = new Matrix4();

export class District {
  readonly root = new Group();
  #lots: Lot[] = [];
  #cranes: Crane[] = [];
  #meshes = new Map<LotKind, InstancedMesh>();
  #mast: InstancedMesh | null = null;
  #jib: InstancedMesh | null = null;
  #layout!: Layout;
  #rules!: Ruleset;
  #random = seeded(4242);
  #open: Float32Array;
  #still = true;
  #pieces: readonly Piece[] = [];
  readonly #block: Material[];

  constructor(readonly hour: Hour, readonly stone: Material, readonly traffic: Material, readonly clock: Clock, readonly tier: Tier) {
    this.#open = clock.open.value.map((_, i) => (i === clock.open.value.length - 1 ? 1 : 0));
    const paving = new MeshStandardMaterial({ map: painted(512, 512, pave), roughness: 0.9 }), kerb = new MeshStandardMaterial({ color: 0xb9b6ad, roughness: 0.9 });
    this.#block = [kerb, kerb, paving, kerb, kerb, kerb];
  }

  setBoard(layout: Layout, rules: Ruleset): void {
    this.clear();
    this.#layout = layout; this.#rules = rules;
    const { slabX: X, slabZ: Z, rows, cols } = layout, { root } = this;
    const px = this.tier === 'low' ? 1024 : 2048, w = Math.round((px * X) / layout.span), h = Math.round((px * Z) / layout.span);
    const roads = new Mesh(new PlaneGeometry(X, Z).rotateX(-Math.PI / 2), new MeshStandardMaterial({
      map: painted(w, h, (g, cw) => this.#streets(g, cw / X), { anisotropy: 16 }), roughness: 0.93, alphaTest: 0.5,
    }));
    roads.position.y = -DROP;
    roads.receiveShadow = true;
    const edge = new Mason();
    edge.box(-X / 2, -SLAB, -Z / 2, X / 2, -DROP, Z / 2, '#4a4c52', 'xXzZ');
    const sides = new Mesh(edge.geometry(), this.stone);
    root.add(roads, sides);

    const off = [...rules.missing, ...rules.blackHoles], blocks = new InstancedMesh(new BoxGeometry(BLOCK, DROP, BLOCK), this.#block, rows * cols), tone = new Color(), random = seeded(2651);
    for (let r = 0, i = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) {
      const [x, z] = layout.centre({ row: r, col: c }), gone = off.some((s) => same(s, { row: r, col: c }));
      blocks.setMatrixAt(i, m4.makeRotationY((Math.floor(random() * 4) * Math.PI) / 2).setPosition(x, -DROP / 2, z).multiply(k4.makeScale(gone ? 0 : 1, 1, gone ? 0 : 1)));
      // Quietly chequered, so that squares can be counted at a glance.
      blocks.setColorAt(i, tone.set((r + c) % 2 ? '#beb9ae' : '#aba79e').multiplyScalar(0.98 + 0.05 * random()));
    }
    blocks.receiveShadow = true;
    blocks.frustumCulled = false;
    root.add(blocks);

    // Lamps along the edge of the slab.
    const at: [number, number, number][] = [], y = -DROP, lx = X / 2 - 0.1, lz = Z / 2 - 0.1;
    for (const [n, side] of [[cols, 0], [rows, 1]] as const) for (let k = 0; k <= n; k += 3) for (const s of [-1, 1]) {
      const p = (Math.min(k, n) - n / 2) * Q;
      if (side) at.push([s * lx, p, s > 0 ? Math.PI : 0]); else if (k > 0 && k < n) at.push([p, s * lz, s > 0 ? Math.PI / 2 : -Math.PI / 2]);
    }
    const post = new Mason();
    lamp(post, 0.4);
    const poles = new InstancedMesh(post.geometry(), this.stone, at.length);
    at.forEach(([x, z, a], i) => poles.setMatrixAt(i, m4.makeRotationY(a).setPosition(x, y, z)));
    poles.frustumCulled = false;
    const inner: [number, number, number, number][] = [];
    for (let r = 1; r < rows; r++) for (let c = 1; c < cols; c++) if ((r + c) % 2 && r % 2) inner.push([layout.x(c), y + 0.024, layout.z(r), 0.72]);
    root.add(poles, pools([...at.map(([x, z, a]): [number, number, number, number] => [x + Math.cos(a) * 0.1, y + 0.004, z - Math.sin(a) * 0.1, 1]), ...inner], this.hour.night),
      glows([...at.map(([x, z, a]) => [x + Math.cos(a) * 0.08, y + 0.38, z - Math.sin(a) * 0.08, 0.3, '#ffbe72'] as const), ...inner.map((p) => [p[0], y + 0.03, p[2], 0.1, '#ffb666'] as const)], this.hour.night));

    // Cars in the board's own streets, a few.
    const cars = new Traffic(random);
    for (const [n, half, alongX] of [[rows, X / 2, true], [cols, Z / 2, false]] as const) for (let i = 0; i <= n; i++) for (const s of [-1, 1]) {
      if (random() > 0.55) continue;
      const line = (i - n / 2) * Q, o = line + s * 0.042 * (alongX ? 1 : -1), a = s > 0 ? -half : half;
      cars.lane({ from: alongX ? [a, o] : [o, a], to: alongX ? [-a, o] : [o, -a], y: -DROP + 0.001, speed: 0.3 + 0.12 * random(), gap: 5.5, street: alongX ? i : 21 + i }, PAINTS);
    }
    if (cars.count) { const b = new Mason(); car(b, 0.86); root.add(cars.mesh(b.geometry(), this.traffic)); }
    this.#lay();
  }

  /** Asphalt, lane marks, crossings, and the letters and numbers of the squares. */
  #streets(g: CanvasRenderingContext2D, k: number): void {
    const l = this.#layout, { rows, cols } = l, W = l.slabX * k, H = l.slabZ * k, random = seeded(11), X = (c: number) => (l.x(c) + l.slabX / 2) * k, Z = (r: number) => (l.z(r) + l.slabZ / 2) * k;
    g.fillStyle = '#31353e'; g.fillRect(0, 0, W, H);
    // The grit is one small sheet of it, laid like tiles: grain by grain it took longer than all the rest.
    const grit = document.createElement('canvas'), n = (grit.width = grit.height = 256), speck = grit.getContext('2d')!;
    for (let i = 0; i < (n * n) / 60; i++) { speck.fillStyle = random() < 0.3 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.14)'; speck.fillRect(random() * n, random() * n, 1.5, 1.5); }
    // (Laid by hand: made into a pattern, it kept Ciudad from opening in Safari on a Mac that couldn't copy a canvas.)
    for (let y = 0; y < H; y += n) for (let x = 0; x < W; x += n) g.drawImage(grit, x, y);
    // Worn wheel tracks and the odd patch.
    for (let i = 0; i < rows * cols * 0.5; i++) { g.fillStyle = `rgba(${random() < 0.5 ? '20,21,25' : '70,72,78'},.22)`; const r = Math.floor(random() * (rows + 1)), c = random() * cols; g.fillRect(X(c), Z(r) - 0.07 * k, 0.3 * k * (0.5 + random()), 0.06 * k); }
    g.fillStyle = '#d8d0c0';
    const dash = 0.12 * k, gap = 0.1 * k, thin = Math.max(1.4, 0.013 * k);
    for (let r = 0; r <= rows; r++) for (let c = 0; c < cols; c++) for (let p = X(c) + 0.17 * k; p < X(c + 1) - 0.17 * k - dash * 0.5; p += dash + gap) g.fillRect(p, Z(r) - thin / 2, dash, thin);
    for (let c = 0; c <= cols; c++) for (let r = 0; r < rows; r++) for (let p = Z(r) + 0.17 * k; p < Z(r + 1) - 0.17 * k - dash * 0.5; p += dash + gap) g.fillRect(X(c) - thin / 2, p, thin, dash);
    g.fillStyle = 'rgba(224,216,200,.82)';
    const bar = (ROAD * k) / 11;
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) for (let i = 0; i < 5; i++) {
      const o = (-ROAD / 2) * k + bar * (1 + i * 2);
      for (const s of [-1, 1]) {
        const d = s > 0 ? 0.1 * k : -0.155 * k;
        if (c + (s - 1) / 2 >= 0 && c + (s - 1) / 2 < cols) g.fillRect(X(c) + d, Z(r) + o, 0.055 * k, bar);
        if (r + (s - 1) / 2 >= 0 && r + (s - 1) / 2 < rows) g.fillRect(X(c) + o, Z(r) + d, bar, 0.055 * k);
      }
    }
    // The goal rows: a broad zebra all along the outer street.
    g.fillStyle = 'rgba(238,234,224,.95)';
    for (const r of [0, rows]) for (let p = X(0); p < X(cols) - 1; p += (Q * k) / 7) g.fillRect(p, Z(r) + (r ? 0.095 : -0.185) * k, (Q * k) / 14, 0.09 * k);
    const size = 0.225 * k, mid = 0.3 * k;
    g.font = `700 ${size}px Overpass, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(240,236,226,.9)';
    const put = (t: string, x: number, y: number, over: boolean) => { g.save(); g.translate(x, y); if (over) g.rotate(Math.PI); g.fillText(t, 0, size * 0.06); g.restore(); };
    for (let c = 0; c < cols; c++) { const t = String.fromCharCode(65 + c); put(t, X(c + 0.5), Z(rows) + mid, false); put(t, X(c + 0.5), Z(0) - mid, true); }
    for (let r = 0; r < rows; r++) { put(`${rows - r}`, X(0) - mid * 0.93, Z(r + 0.5), false); put(`${rows - r}`, X(cols) + mid * 0.93, Z(r + 0.5), true); }
    // Where there is no square there is no road surface either.
    const half = (BLOCK / 2) * k;
    for (const s of this.#rules.missing) g.clearRect(X(s.col + 0.5) - half, Z(s.row + 0.5) - half, 2 * half, 2 * half);
    for (const s of this.#rules.blackHoles) { g.fillStyle = '#c3bfb5'; g.fillRect(X(s.col + 0.5) - half, Z(s.row + 0.5) - half, 2 * half, 2 * half); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(X(s.col + 0.5), Z(s.row + 0.5), 0.395 * k, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over'; }
  }

  // ---------------------------------------------------------------- the lots

  #lay(): void {
    const { rows, cols } = this.#layout, taken = this.#taken(this.#pieces), off = [...this.#rules.missing, ...this.#rules.blackHoles], random = (this.#random = seeded(4242 + rows * 31 + cols));
    this.#lots = []; this.#cranes = [];
    const free: Square[] = [];
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) if (!taken.has(row * 32 + col) && !off.some((s) => same(s, { row, col }))) free.push({ row, col });
    // The cranes and the steel frame go where they are least in the way. (A site with a crane is turned so that its digger isn't where the crane has its foot.)
    const add = (kind: LotKind, at: Square, crane = -1) => this.#lots.push({ kind, at, slot: 0, turn: crane < 0 ? Math.floor(random() * 4) : 1 + Math.floor(random() * 3), crane, grown: 1, slow: crane >= 0 || kind === 'frame' });
    for (const [i, high] of [5, 3.9].entries()) {
      const at = this.#farthest(free, taken);
      if (!at) break;
      add('site', at, i);
      const turn = random() * 6.28;
      this.#cranes.push({ x: 0, z: 0, from: turn, to: turn, t: 1, next: 9 + random() * 20, high });
    }
    const frame = this.#farthest(free, taken);
    if (frame) add('frame', frame);
    let bag: LotKind[] = [];
    // As many as a classic board has, however large this one is.
    const share = Math.min(0.5, 46 / Math.max(1, free.length));
    for (const at of free) {
      if (random() > share || this.#lots.some((l) => same(l.at, at))) continue;
      if (!bag.length) bag = BAG.map((k) => [random(), k] as const).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
      add(bag.pop()!, at);
    }
    this.#build();
  }

  #farthest(free: readonly Square[], taken: ReadonlySet<number>): Square | null {
    let best: Square | null = null, far = -1;
    for (const s of free) {
      if (this.#lots.some((l) => same(l.at, s))) continue;
      let d = 99;
      for (const t of taken) d = Math.min(d, Math.hypot(s.row - (t >> 5), s.col - (t & 31)));
      for (const l of this.#lots) if (l.slow) d = Math.min(d, Math.hypot(s.row - l.at.row, s.col - l.at.col) / 2);
      if (s.col === 0 || s.col === this.#layout.cols - 1) d += 2;
      d += ((s.row * 7 + s.col * 3) % 5) * 1e-3;
      if (d > far) { far = d; best = s; }
    }
    return best;
  }

  #build(): void {
    const random = seeded(31);
    for (const kind of KINDS) {
      const mine = this.#lots.filter((l) => l.kind === kind);
      if (!mine.length) continue;
      const m = new InstancedMesh(lot(kind, random).geometry(), this.stone, mine.length);
      mine.forEach((l, i) => { l.slot = i; });
      this.#meshes.set(kind, m);
      this.#dress(m);
    }
    if (this.#cranes.length) {
      const mast = new Mason(), top = new Mason();
      craneMast(mast, 5);
      craneTop(top, 2.3, 2.1);
      this.#dress((this.#mast = new InstancedMesh(mast.geometry(), this.stone, this.#cranes.length)));
      this.#dress((this.#jib = new InstancedMesh(top.geometry(), this.stone, this.#cranes.length)));
    }
    this.#place();
  }
  #dress(m: InstancedMesh): void {
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    this.root.add(m);
  }

  #place(): void {
    for (const l of this.#lots) {
      const [x, z] = this.#layout.centre(l.at), t = l.grown, up = Math.max(0.001, t * t * (3 - 2 * t));
      // (Never flatter than a tenth: what lies on the ground in layers would be in one place, and flicker as it rises.)
      this.#meshes.get(l.kind)!.setMatrixAt(l.slot, m4.makeRotationY((l.turn * Math.PI) / 2).setPosition(x, 0, z).multiply(k4.makeScale(1, Math.max(0.1, up), 1)));
      const c = this.#cranes[l.crane];
      if (!c) continue;
      c.x = x + 0.2; c.z = z - 0.2;
      const e = c.t * c.t * (3 - 2 * c.t);
      this.#mast!.setMatrixAt(l.crane, m4.makeTranslation(c.x, 0, c.z).multiply(k4.makeScale(1, (c.high / 5) * up, 1)));
      this.#jib!.setMatrixAt(l.crane, m4.makeRotationY(c.from + (c.to - c.from) * e).setPosition(c.x, c.high * up, c.z).multiply(k4.makeScale(1, up, 1)));
    }
    for (const m of [...this.#meshes.values(), this.#mast, this.#jib]) if (m) m.instanceMatrix.needsUpdate = true;
  }

  #taken(pieces: readonly Piece[]): Set<number> {
    const out = new Set<number>();
    for (const p of pieces) for (let r = 0; r < p.h; r++) for (let c = 0; c < p.w; c++) out.add((p.row + r) * 32 + p.col + c);
    return out;
  }

  /** What a building lands on turns up again somewhere else; streets a building stands across are closed. */
  settle(pieces: readonly Piece[]): void {
    this.#pieces = pieces;
    if (!this.#layout) return;
    const taken = this.#taken(pieces), hit = this.#lots.filter((l) => taken.has(l.at.row * 32 + l.at.col)), { rows, cols } = this.#layout;
    if (hit.length > 3) { this.#dropLots(); this.#lay(); } else if (hit.length) {
      const free: Square[] = [];
      for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
        const at = { row, col };
        if (!taken.has(row * 32 + col) && ![...this.#lots.map((l) => l.at), ...this.#rules.missing, ...this.#rules.blackHoles].some((s) => same(s, at))) free.push(at);
      }
      for (const l of hit) {
        const roomy = free.filter((s) => { for (const t of taken) if (Math.max(Math.abs(s.row - (t >> 5)), Math.abs(s.col - (t & 31))) < 2) return false; return true; });
        const from = roomy.length ? roomy : free, at = l.slow ? this.#farthest(free, taken) : from[Math.floor(this.#random() * from.length)];
        l.grown = 0;
        if (at) { l.at = at; free.splice(free.indexOf(at), 1); } else l.at = { row: -99, col: 0 };
      }
      this.#place();
    }
    const shut = new Set<number>();
    for (const p of pieces) { for (let r = 1; r < p.h; r++) shut.add(p.row + r); for (let c = 1; c < p.w; c++) shut.add(21 + p.col + c); }
    for (const s of [...this.#rules.missing, ...this.#rules.blackHoles]) for (const n of [s.row, s.row + 1, 21 + s.col, 22 + s.col]) shut.add(n);
    for (let i = 0; i < 42; i++) this.#open[i] = shut.has(i) ? 0 : 1;
    this.#still = true;
  }
  /** Everyone waits while a building is on the move. */
  hold(): void { this.#still = false; }

  /** True if something that casts a shadow moved. */
  update(dt: number, calm: boolean): boolean {
    const open = this.clock.open.value;
    for (let i = 0; i < 42; i++) { const to = this.#still ? this.#open[i]! : 0, d = to - open[i]!; if (d) open[i] = open[i]! + Math.sign(d) * Math.min(Math.abs(d), dt * (d < 0 ? 5 : 1.6)); }
    let moved = false;
    for (const l of this.#lots) if (l.grown < 1) { l.grown = calm ? 1 : Math.min(1, l.grown + dt / (l.slow ? 2 : 0.9)); moved = true; }
    if (!calm) for (const c of this.#cranes) {
      if (c.t < 1) { c.t = Math.min(1, c.t + dt / 7); moved = true; } else if ((c.next -= dt) < 0) {
        c.from = c.to; c.to += (this.#random() < 0.5 ? -1 : 1) * (0.5 + 0.9 * this.#random()); c.t = 0; c.next = 25 + 35 * this.#random();
      }
    }
    if (moved) this.#place();
    return moved;
  }

  #dropLots(): void {
    for (const m of [...this.#meshes.values(), this.#mast, this.#jib]) if (m) { m.removeFromParent(); m.geometry.dispose(); m.dispose(); }
    this.#meshes.clear();
    this.#mast = this.#jib = null;
  }
  clear(): void {
    this.#dropLots();
    for (const o of [...this.root.children] as Mesh<BufferGeometry, Material>[]) {
      o.removeFromParent(); o.geometry.dispose();
      if (o instanceof InstancedMesh) o.dispose();
      const m = o.material as Material | Material[];
      if (!Array.isArray(m) && m !== this.stone && m !== this.traffic) { (m as MeshStandardMaterial).map?.dispose(); m.dispose(); }
    }
  }
  dispose(): void {
    this.clear();
    for (const m of new Set(this.#block)) { (m as MeshStandardMaterial).map?.dispose(); m.dispose(); }
  }

  // ---------------------------------------------------------------- squares that aren't

  /** An open excavation: sheet piling, water in the bottom, a striped barrier round the edge. */
  pit(): Object3D {
    const b = new Mason(3), h = BLOCK / 2, deep = 1.5, n = 14;
    for (const [sx, sz] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) for (let i = 0; i < n; i++) {
      const a0 = -h + (2 * h * i) / n, a1 = a0 + (2 * h) / n, o = i % 2 ? 0 : 0.02, c = i % 2 ? '#6b5748' : '#57473b', d = h - o;
      const p = (a: number, y: number): [number, number, number] => (sx ? [sx * d, y, a] : [a, y, sz * d]), [l, r] = sx > 0 || sz < 0 ? [a0, a1] : [a1, a0];
      b.quad(p(l, -0.55), p(r, -0.55), p(r, 0), p(l, 0), c);
      b.quad(p(l, -deep), p(r, -deep), p(r, -0.55), p(l, -0.55), i % 2 ? '#2a231f' : '#211b18');
    }
    b.box(-h, -deep, -h, h, -deep + 0.01, h, '#120f0e', 'Y');
    b.box(-h + 0.02, -0.34, -h + 0.02, h - 0.02, -0.3, -h + 0.05, '#c08a2a'); b.box(-h + 0.02, -0.34, h - 0.05, h - 0.02, -0.3, h - 0.02, '#c08a2a');
    b.box(-0.02, -0.34, -h + 0.03, 0.02, -0.3, h - 0.03, '#c08a2a');
    // The barrier: black and yellow boards on short posts.
    const e = h + 0.012, m = 12;
    for (const s of [-1, 1]) for (let i = 0; i < m; i++) {
      const a0 = -e + (2 * e * i) / m, a1 = a0 + (2 * e) / m, c = i % 2 ? '#1b1b1d' : '#f2c11e';
      b.box(a0, 0.045, s * e - 0.006, a1, 0.085, s * e + 0.006, c); b.box(s * e - 0.006, 0.045, a0, s * e + 0.006, 0.085, a1, c);
      if (i % 3 === 0) { b.box(a0, -0.02, s * e - 0.005, a0 + 0.01, 0.045, s * e + 0.005, '#8d9094'); b.box(s * e - 0.005, -0.02, a0, s * e + 0.005, 0.045, a0 + 0.01, '#8d9094'); }
    }
    for (const x of [-e, e]) for (const z of [-e, e]) { b.glow = 3; b.drum(x, 0.085, z, 0.016, 0.016, 0.022, '#ff9a1e', 8); b.glow = 0; }
    return this.#prop(b);
  }

  /** An underground station: down one shaft and up another. Paired by the colour of the line. */
  station(index: number): Object3D {
    const b = new Mason(5), c = LINES[(index >> 1) % 2]!, R = 0.392, n = 40;
    const wall = (r: number, y0: number, y1: number, r1: number, color: string) => {
      for (let i = 0; i < n; i++) { const p = (k: number, q: number, y: number): [number, number, number] => { const a = (k / n) * 2 * Math.PI; return [Math.sin(a) * q, y, Math.cos(a) * q]; }; b.quad(p(i + 1, r, y0), p(i, r, y0), p(i, r1, y1), p(i + 1, r1, y1), color); }
    };
    // Rings of steps going down into the dark.
    for (let i = 0; i < 7; i++) {
      const r = R - i * 0.045, y = -0.02 - i * 0.075, dim = new Color('#c9c3b6').multiplyScalar(0.8 * 0.68 ** i).getStyle();
      wall(r, y - 0.075, y, r, dim);
      wall(r - 0.045, y - 0.075, y - 0.075, r, new Color(dim).multiplyScalar(1.25).getStyle());
    }
    b.drum(0, -2, 0, 0.08, 0.08, 0.02, '#050506', 16); wall(0.08, -2, -0.54, 0.08, '#0b0b0d');
    // The line's colour round the rim, lit; a kerb outside it.
    b.glow = 1.6;
    for (const [r0, r1, y] of [[R + 0.004, R + 0.034, 0.03]] as const) { b.drum(0, 0, 0, r1, r1, y, c, n, null); wall(r0, -0.02, y, r0, c); wall(r0, y, y, r1, c); }
    b.glow = 0;
    const s = 0.355;
    b.drum(s, 0, -s, 0.01, 0.008, 0.5, '#3a3e44', 8);
    for (const a of [0, 1]) {
      const p = (u: number, v: number, o: number): [number, number, number] => (a ? [s - o, 0.52 + v, -s + u] : [s + u, 0.52 + v, -s + o]);
      b.glow = 1.4; for (const f of [1, -1]) { const q = [p(-0.085 * f, -0.06, 0.012 * f), p(0.085 * f, -0.06, 0.012 * f), p(0.085 * f, 0.06, 0.012 * f), p(-0.085 * f, 0.06, 0.012 * f)] as const; b.quad(q[0], q[1], q[2], q[3], c); b.quad(q[3], q[2], q[1], q[0], c); }
      // An M.
      for (const f of [1, -1]) for (const [u0, v0, u1, v1] of [[-0.045, -0.038, -0.045, 0.038], [-0.045, 0.038, 0, -0.01], [0, -0.01, 0.045, 0.038], [0.045, 0.038, 0.045, -0.038]] as const) {
        const len = Math.hypot(u1 - u0, v1 - v0), nx = (-(v1 - v0) / len) * 0.008, ny = ((u1 - u0) / len) * 0.008;
        const q = [p((u0 - nx) * f, v0 - ny, 0.0135 * f), p((u1 - nx) * f, v1 - ny, 0.0135 * f), p((u1 + nx) * f, v1 + ny, 0.0135 * f), p((u0 + nx) * f, v0 + ny, 0.0135 * f)] as const;
        b.quad(q[3], q[2], q[1], q[0], '#ffffff'); b.quad(q[0], q[1], q[2], q[3], '#ffffff');
      }
      b.glow = 0;
    }
    return this.#prop(b);
  }

  #prop(b: Mason): Object3D {
    const m = new Mesh(b.geometry(), this.stone);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}

/** A block's own paving: a pale kerb, flags with fine joints, some wear. */
function pave(g: CanvasRenderingContext2D, w: number): void {
  const random = seeded(5), kerb = w * 0.026, n = 8, s = (w - 2 * kerb) / n;
  g.fillStyle = '#e8e5dc'; g.fillRect(0, 0, w, w);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = Math.round(214 + 14 * random()); g.fillStyle = `rgb(${v},${v - 2},${v - 8})`; g.fillRect(kerb + i * s + 1, kerb + j * s + 1, s - 2, s - 2); }
  g.fillStyle = 'rgba(80,76,68,.55)';
  for (let i = 0; i <= n; i++) { g.fillRect(kerb + i * s - 0.8, kerb, 1.6, w - 2 * kerb); g.fillRect(kerb, kerb + i * s - 0.8, w - 2 * kerb, 1.6); }
  for (let i = 0; i < 420; i++) { g.fillStyle = random() < 0.5 ? 'rgba(60,54,44,.07)' : 'rgba(255,255,255,.12)'; const r = 1 + random() * 5; g.beginPath(); g.arc(random() * w, random() * w, r, 0, 7); g.fill(); }
}
