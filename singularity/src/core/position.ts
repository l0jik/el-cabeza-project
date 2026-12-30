/**
 * The rules of the game, played out on flat arrays.
 *
 * One Position is both what the live game asks "what may this piece do?" and what
 * the AI walks millions of times, so there is a single implementation of the rules.
 * Moves are made and unmade in place. Lists of moves live in a stack-like arena:
 * remember `mark()`, generate, use, `release()`.
 */
import { CARDINALS, DCOL, DROW, EXIT, PIVOT_CW, PIVOT_HALF, SLIDE } from './directions';
import { GRID, HOLE, MISSING, OFF, cellAt, colOf, offset, rowOf } from './grid';
import { ARCO_ALTO, ARCO_CHICO, CABEZA, OPA, PIECE_TYPES, TURRITO, typeCode } from './pieces';
import { POSES, poseId } from './poses';
import type { Piece, Ruleset } from './types';
import { piecesPerTurn, turnBudget } from './types';

export const DARK = 0, LIGHT = 1;
export const STRIDE = 3;
const NONE = -1, BLOCKED = -2;

const STEP = DROW.map((dr, i) => offset(dr, DCOL[i]!));
const DIAGONALS = [1, 3, 5, 7] as const;

// A move is three ints: [key | cost | teleports | shoves | crush], [pose | cell], [first shove].
export const moveKeyOf = (a: number): number => a & 127;
export const moveCostOf = (a: number): number => (a >> 7) & 7;
export const teleportsOf = (a: number): boolean => (a & 1024) !== 0;
export const shoveCountOf = (a: number): number => (a >> 11) & 63;
export const crushOf = (a: number): number => ((a >> 17) & 255) - 1;
export const poseOf = (b: number): number => b >> 12;
export const cellOf = (b: number): number => b & 4095;

export class Position {
  readonly rules: Ruleset;
  readonly count: number;
  readonly ids: readonly string[];
  readonly type: Uint8Array;
  readonly owner: Uint8Array;
  readonly pose: Int16Array;
  readonly cell: Int16Array;
  readonly alive: Uint8Array;
  /** Which levels are filled on each square, by anyone. */
  readonly occ = new Uint8Array(GRID);
  readonly terrain = new Uint8Array(GRID).fill(OFF);
  readonly budget: number;
  readonly piecesPerTurn: number;
  /** Cabezas still standing, per side. */
  readonly cabezas = [0, 0];
  /** Running position hash (two independent 32-bit lanes). */
  h1 = 0;
  h2 = 0;
  x1 = 0;
  x2 = 0;

  /** Move arena. */
  mb = new Int32Array(3 * 4096);
  mTop = 0;
  /** Shove arena: slot | cell << 8 | dropped-through-a-hole << 20. */
  sb = new Int32Array(1024);
  sTop = 0;

  #odd = 0;
  readonly #exits = new Map<number, readonly number[]>();
  readonly #pastEdge: boolean;
  readonly #undo = new Int32Array(4096);
  #uTop = 0;
  readonly #hits: number[] = [];
  readonly #hit: Uint8Array;

  constructor(rules: Ruleset, pieces: readonly Piece[]) {
    this.rules = rules;
    const n = (this.count = pieces.length);
    this.ids = pieces.map((p) => p.id);
    this.type = Uint8Array.from(pieces, (p) => typeCode(p.type));
    this.owner = Uint8Array.from(pieces, (p) => (p.owner === 'dark' ? DARK : LIGHT));
    this.pose = new Int16Array(n);
    this.cell = new Int16Array(n);
    this.alive = new Uint8Array(n);
    this.#hit = new Uint8Array(n);
    this.budget = turnBudget(rules.laws);
    this.piecesPerTurn = piecesPerTurn(rules.laws);
    this.#pastEdge = rules.laws.cantileverPivot && rules.laws.pivotStopPastEdge;
    for (let r = 0; r < rules.rows; r++) for (let c = 0; c < rules.cols; c++) this.terrain[cellAt(r, c)] = 0;
    for (const m of rules.missing) this.terrain[cellAt(m.row, m.col)]! |= MISSING;
    for (const h of rules.blackHoles) this.terrain[cellAt(h.row, h.col)]! |= HOLE;
    for (const h of rules.blackHoles) this.#exits.set(cellAt(h.row, h.col), holeExits(rules, h).map((e) => cellAt(e.row, e.col)));
    pieces.forEach((p, i) => this.#enter(i, poseId(p.w, p.h, p.z, p.vox), cellAt(p.row, p.col)));
  }

  /** The pieces as the live game stores them. */
  toPieces(): Piece[] {
    const out: Piece[] = [];
    for (let i = 0; i < this.count; i++) if (this.alive[i]) out.push(this.pieceAt(i));
    return out;
  }

  pieceAt(i: number, pose = this.pose[i]!, cell = this.cell[i]!): Piece {
    const { w, h, z, vox } = POSES[pose]!;
    const base = {
      id: this.ids[i]!, type: PIECE_TYPES[this.type[i]!]!, owner: this.owner[i] === DARK ? 'dark' as const : 'light' as const,
      row: rowOf(cell), col: colOf(cell), w, h, z,
    };
    return vox ? { ...base, vox } : base;
  }

  slotOf(id: string): number {
    const i = this.ids.indexOf(id);
    return i >= 0 && this.alive[i] ? i : -1;
  }

  holeExitsAt(cell: number): readonly number[] { return this.#exits.get(cell) ?? []; }

  goalRow(side: number): number { return side === DARK ? this.rules.rows - 1 : 0; }

  // ---------------------------------------------------------------- arenas

  release(mark: number, sMark: number): void { this.mTop = mark; this.sTop = sMark; }

  #emit(key: number, cost: number, pose: number, cell: number, crush: number, teleports: boolean, shoves: number, first: number): void {
    if (this.mTop + STRIDE > this.mb.length) this.mb = grown(this.mb);
    const { mb } = this;
    mb[this.mTop++] = key | (cost << 7) | (teleports ? 1024 : 0) | (shoves << 11) | ((crush + 1) << 17);
    mb[this.mTop++] = (pose << 12) | cell;
    mb[this.mTop++] = first;
  }

  // ------------------------------------------------------------- occupancy

  #enter(i: number, pose: number, cell: number): void {
    this.pose[i] = pose;
    this.cell[i] = cell;
    this.alive[i] = 1;
    this.#fill(pose, cell);
    this.#mix(i, pose, cell);
    if (POSES[pose]!.vox) this.#odd++;
    if (this.type[i] === CABEZA) this.cabezas[this.owner[i]!]!++;
  }

  #leave(i: number): void {
    this.alive[i] = 0;
    this.#clear(this.pose[i]!, this.cell[i]!);
    this.#mix(i, this.pose[i]!, this.cell[i]!);
    if (POSES[this.pose[i]!]!.vox) this.#odd--;
    if (this.type[i] === CABEZA) this.cabezas[this.owner[i]!]!--;
  }

  #move(i: number, pose: number, cell: number): void {
    this.#clear(this.pose[i]!, this.cell[i]!);
    this.#mix(i, this.pose[i]!, this.cell[i]!);
    this.pose[i] = pose;
    this.cell[i] = cell;
    this.#fill(pose, cell);
    this.#mix(i, pose, cell);
  }

  #fill(pose: number, cell: number): void {
    const { at, solid } = POSES[pose]!, { occ } = this;
    for (let k = 0; k < at.length; k++) occ[cell + at[k]!]! |= solid[k]!;
  }

  #clear(pose: number, cell: number): void {
    const { at, solid } = POSES[pose]!, { occ } = this;
    for (let k = 0; k < at.length; k++) occ[cell + at[k]!]! &= ~solid[k]!;
  }

  #mix(i: number, pose: number, cell: number): void {
    this.mix(i, pose, cell);
    this.h1 ^= this.x1;
    this.h2 ^= this.x2;
  }

  /** The hash contribution of piece i standing in `pose` at `cell`, left in x1 / x2. */
  mix(i: number, pose: number, cell: number): void {
    let x = Math.imul((i << 22) ^ (pose << 12) ^ cell ^ 0x5bd1e995, 0x9e3779b1);
    x = Math.imul(x ^ (x >>> 15), 0x85ebca6b);
    this.x1 = x ^ (x >>> 13);
    x = Math.imul(x ^ (x >>> 16) ^ 0x27d4eb2f, 0xc2b2ae35);
    x = Math.imul(x ^ (x >>> 13) ^ cell, 0x165667b1);
    this.x2 = x ^ (x >>> 16);
  }

  /** Takes a piece off the board so its own cubes do not get in its way; pair with `drop`. */
  lift(i: number): void { this.#clear(this.pose[i]!, this.cell[i]!); }
  drop(i: number): void { this.#fill(this.pose[i]!, this.cell[i]!); }

  #free(pose: number, cell: number): boolean {
    const { at, solid } = POSES[pose]!, { occ } = this;
    for (let k = 0; k < at.length; k++) if (occ[cell + at[k]!]! & solid[k]!) return false;
    return true;
  }

  /** NONE if the landing is clear, the slot of a lone enemy Cabeza it would crush, or BLOCKED. */
  #landing(i: number, type: number, pose: number, cell: number): number {
    if (this.#free(pose, cell)) return NONE;
    if (type === CABEZA) return BLOCKED;
    const { at, solid } = POSES[pose]!, { occ } = this;
    // A Cabeza is one ground cube: anything else in the way blocks.
    let where = -1;
    for (let k = 0; k < at.length; k++) {
      const m = occ[cell + at[k]!]! & solid[k]!;
      if (!m) continue;
      if (m !== 1 || where >= 0) return BLOCKED;
      where = cell + at[k]!;
    }
    for (let j = 0; j < this.count; j++) {
      if (j !== i && this.alive[j] && this.type[j] === CABEZA && this.cell[j] === where) {
        return this.owner[j] !== this.owner[i] ? j : BLOCKED;
      }
    }
    return BLOCKED;
  }

  /** 0: may rest here. HOLE: a one-square piece exactly on a black hole. OFF: may not. */
  #ground(pose: number, cell: number): number {
    const p = POSES[pose]!, { terrain } = this, { at, solid } = p;
    let hole = false;
    for (let k = 0; k < at.length; k++) {
      const t = terrain[cell + at[k]!]!;
      if (!t) continue;
      if (solid[k]! & 1) {
        if (t !== HOLE) return OFF;
        hole = true;
      } else if (t & OFF && !this.#pastEdge) return OFF;
    }
    if (!hole) return 0;
    return p.w === 1 && p.h === 1 && this.#exits.get(cell)!.length ? HOLE : OFF;
  }

  #onBoard(pose: number, cell: number): boolean {
    const { at, solid } = POSES[pose]!, { terrain } = this;
    for (let k = 0; k < at.length; k++) {
      if (terrain[cell + at[k]!]! & OFF && (solid[k]! & 1 || !this.#pastEdge)) return false;
    }
    return true;
  }

  // ------------------------------------------------------- moves of a piece

  /**
   * Every legal move of piece `i` with `left` points to spend, appended to the arena
   * in a fixed order: rolls, pivots, slides. Returns where the list starts.
   */
  moves(i: number, left: number): number {
    this.lift(i);
    const start = this.movesFrom(i, this.pose[i]!, this.cell[i]!, left);
    this.drop(i);
    return start;
  }

  /** The same for a piece already lifted, as if it stood in `pose` at `cell`. */
  movesFrom(i: number, pose: number, cell: number, left: number): number {
    const start = this.mTop, type = this.type[i]!, { laws } = this.rules;
    if (type === CABEZA) { this.#steps(cell, pose); return start; }
    if (type === OPA && left < 2) return start;
    this.rollsFrom(i, pose, cell, left);
    if (laws.cantileverPivot && POSES[pose]!.pivots) this.#pivots(i, pose, cell, left);
    if (left >= 2) {
      if (laws.slide) for (const dir of CARDINALS) this.#slide(i, pose, cell, dir, left, true);
      if (laws.diagonalSlide) for (const dir of DIAGONALS) this.#slide(i, pose, cell, dir, left, false);
    }
    return start;
  }

  rollsFrom(i: number, pose: number, cell: number, left: number): void {
    const type = this.type[i]!, { laws } = this.rules, { rolls } = POSES[pose]!;
    const cost = type === OPA ? 2 : 1, odd = this.#odd > 0;
    for (const dir of CARDINALS) {
      const t = rolls[dir]!, to = cell + t.by, ground = this.#ground(t.pose, to);
      if (ground === HOLE) {
        this.#throughHole(i, type, t.pose, to, dir, dir, cost, odd ? pose : -1, cell);
        continue;
      }
      if (ground) continue;
      const hit = this.#landing(i, type, t.pose, to);
      if (hit !== BLOCKED) {
        if (!(odd && this.#sweeps(i, pose, cell, dir))) this.#emit(dir, cost, t.pose, to, hit, false, 0, 0);
      } else if (laws.shoving && laws.shoveOnRolls && cost < left) {
        const first = this.sTop, n = this.#shove(i, t.pose, to, dir, true);
        if (!n) continue;
        if (odd) {
          for (const j of this.#hits) this.#hit[j] = 1;
          const clash = this.#sweeps(i, pose, cell, dir);
          this.#hit.fill(0);
          if (clash) { this.sTop = first; continue; }
        }
        this.#emit(dir, cost + 1, t.pose, to, NONE, false, n, first);
      }
    }
  }

  /** A one-square piece dropping into a hole comes out one square past another, still travelling. */
  #throughHole(i: number, type: number, pose: number, cell: number, dir: number, key: number, cost: number, sweepPose: number, from: number): void {
    const ways = this.#exits.get(cell)!;
    for (let e = 0; e < ways.length; e++) {
      const out = ways[e]! - STEP[dir]!;
      if (this.terrain[out]) continue;
      const hit = this.#landing(i, type, pose, out);
      if (hit === BLOCKED || (sweepPose >= 0 && this.#sweeps(i, sweepPose, from, dir))) continue;
      this.#emit(key + e * EXIT, cost, pose, out, hit, true, 0, 0);
    }
  }

  #steps(cell: number, pose: number): void {
    const { occ, terrain } = this, closed = this.rules.laws.closedCorners;
    for (let dir = 0; dir < 8; dir++) {
      if (closed && dir & 1 && occ[cell + STEP[dir - 1]!]! & occ[cell + STEP[(dir + 1) & 7]!]! & 1) continue;
      const to = cell + STEP[dir]!, t = terrain[to]!;
      if (t === HOLE) {
        const ways = this.#exits.get(to)!;
        for (let e = 0; e < ways.length; e++) {
          const out = ways[e]! - STEP[dir]!;
          if (!terrain[out] && !(occ[out]! & 1)) this.#emit(dir + e * EXIT, 1, pose, out, NONE, true, 0, 0);
        }
      } else if (!t && !(occ[to]! & 1)) this.#emit(dir, 1, pose, to, NONE, false, 0, 0);
    }
  }

  #slide(i: number, pose: number, cell: number, dir: number, left: number, straight: boolean): void {
    const to = cell + STEP[dir]!, ground = this.#ground(pose, to);
    if (ground === HOLE) this.#throughHole(i, this.type[i]!, pose, to, dir, SLIDE + dir, 2, -1, 0);
    else if (ground) return;
    else if (this.#free(pose, to)) this.#emit(SLIDE + dir, 2, pose, to, NONE, false, 0, 0);
    else if (straight && left >= 3 && this.rules.laws.shoving) {
      const first = this.sTop, n = this.#shove(i, pose, to, dir, false);
      if (n) this.#emit(SLIDE + dir, 3, pose, to, NONE, false, n, first);
    }
  }

  #pivots(i: number, pose: number, cell: number, left: number): void {
    if (this.#caught(i, pose, cell)) return;
    for (let turn = 0; turn < 2; turn++) {
      const t = POSES[pose]!.pivots![turn]!, to = cell + t.by;
      if (this.#onBoard(t.pose, to)) {
        if (this.#free(t.pose, to) && !this.#swings(pose, cell, turn)) this.#emit(PIVOT_CW + turn, 1, t.pose, to, NONE, false, 0, 0);
      } else if (this.rules.laws.pivotPastEdge && left >= 2) {
        const u = POSES[t.pose]!.pivots![turn]!, end = to + u.by;
        if (!this.#onBoard(u.pose, end) || (u.pose === pose && end === cell)) continue;
        if (!this.#free(u.pose, end) || !this.#free(t.pose, to)) continue;
        if (this.#swings(pose, cell, turn) || this.#swings(t.pose, to, turn)) continue;
        this.#emit(PIVOT_CW + PIVOT_HALF + turn, 2, u.pose, end, NONE, false, 0, 0);
      }
    }
  }

  #swings(pose: number, cell: number, turn: number): boolean {
    const { at, mask } = POSES[pose]!.pivotSweep(turn), { occ } = this;
    for (let k = 0; k < at.length; k++) if (occ[cell + at[k]!]! & mask[k]!) return true;
    return false;
  }

  /** A cube of the piece stands in the opening of a narrow arch, whose legs hold it. */
  #caught(i: number, pose: number, cell: number): boolean {
    const { at, solid } = POSES[pose]!;
    for (let j = 0; j < this.count; j++) {
      if (j === i || !this.alive[j] || (this.type[j] !== ARCO_CHICO && this.type[j] !== ARCO_ALTO)) continue;
      const a = POSES[this.pose[j]!]!, r0 = this.cell[j]! >> 6, c0 = this.cell[j]! & 63;
      for (let k = 0; k < at.length; k++) {
        const c = cell + at[k]!, dr = (c >> 6) - r0, dc = (c & 63) - c0;
        if (dr >= 0 && dr < a.h && dc >= 0 && dc < a.w && solid[k]! & a.box & ~a.masks[dr * a.w + dc]!) return true;
      }
    }
    return false;
  }

  #maskAt(j: number, c: number): number {
    const p = POSES[this.pose[j]!]!, dr = (c >> 6) - (this.cell[j]! >> 6), dc = (c & 63) - (this.cell[j]! & 63);
    return dr >= 0 && dr < p.h && dc >= 0 && dc < p.w ? p.masks[dr * p.w + dc]! : 0;
  }

  /**
   * Would the roll carry a cube through another piece on its way over? Only matters
   * with odd shapes about: boxes cannot meet mid-roll without the landing clashing.
   */
  #sweeps(i: number, pose: number, cell: number, dir: number): boolean {
    const { at, mask, behind } = POSES[pose]!.rollSweep(dir), { occ } = this;
    let near = false;
    for (let k = 0; k < at.length && !near; k++) near = (occ[cell + at[k]!]! & mask[k]!) !== 0;
    if (!near) return false;
    const box = !POSES[pose]!.vox;
    for (let j = 0; j < this.count; j++) {
      // A Cabeza is lower than a cube: every swing passes over it.
      if (j === i || !this.alive[j] || this.type[j] === CABEZA || this.#hit[j]) continue;
      const other = POSES[this.pose[j]!]!;
      if (box && !other.vox) continue;
      // Something one cube tall on the roller's own side is risen over.
      const low = other.z === 1;
      let hits = false;
      for (let k = 0; k < at.length && !hits; k++) {
        hits = (this.#maskAt(j, cell + at[k]!) & mask[k]!) !== 0 && !(low && behind[k]);
      }
      if (hits && !this.#clears(pose, cell, j)) return true;
    }
    return false;
  }

  /** Piece j sits wholly beneath the mover without reaching its underside anywhere. */
  #clears(pose: number, cell: number, j: number): boolean {
    const p = POSES[pose]!, o = POSES[this.pose[j]!]!, r0 = cell >> 6, c0 = cell & 63;
    for (let k = 0; k < o.at.length; k++) {
      const c = this.cell[j]! + o.at[k]!, dr = (c >> 6) - r0, dc = (c & 63) - c0;
      const roof = dr >= 0 && dr < p.h && dc >= 0 && dc < p.w ? p.masks[dr * p.w + dc]! : 0;
      if (!roof || 32 - Math.clz32(o.solid[k]!) >= 31 - Math.clz32(roof & -roof)) return false;
    }
    return true;
  }

  // -------------------------------------------------------------- shoving

  /**
   * Piece i (lifted) lands on lighter pieces and pushes them. Appends one entry per
   * pushed piece to the shove arena and returns how many, or 0 if it cannot.
   */
  #shove(i: number, pose: number, cell: number, dir: number, roll: boolean): number {
    const hits = this.#hits, { laws } = this.rules, land = POSES[pose]!;
    hits.length = 0;
    for (let j = 0; j < this.count; j++) {
      if (j !== i && this.alive[j] && this.#clash(pose, cell, this.pose[j]!, this.cell[j]!)) hits.push(j);
    }
    if (!laws.shoveOwn) for (const j of hits) if (this.owner[j] === this.owner[i]) return 0;
    // A slide pushes one square; a roll pushes just clear of where it lands.
    const reach = roll ? (DCOL[dir] ? land.w : land.h) : 1;
    if (laws.shoveChain) return this.#shoveLine(i, pose, cell, dir, reach);
    let mass = 0;
    for (const j of hits) mass += POSES[this.pose[j]!]!.cubes;
    if (land.cubes <= mass) return 0;
    const first = this.sTop;
    for (const j of hits) {
      const qp = this.pose[j]!, from = this.cell[j]!;
      let end = -1, through = false;
      this.lift(j);
      for (let k = 1; k <= reach && end < 0; k++) {
        const to = from + STEP[dir]! * k, ground = this.#ground(qp, to);
        if (ground === HOLE) { end = this.#pushedThrough(j, to, dir); through = true; break; }
        if (ground || !this.#free(qp, to)) break;
        if (!roll || !this.#clash(qp, to, pose, cell)) end = to;
      }
      this.drop(j);
      if (end < 0) { this.sTop = first; return 0; }
      this.#pushShove(j, end, through);
    }
    return this.#settled(i, pose, cell, first) ? this.sTop - first : ((this.sTop = first), 0);
  }

  /** Pieces behind a pushed one go along too, nearest first, as long as all together are lighter. */
  #shoveLine(i: number, pose: number, cell: number, dir: number, reach: number): number {
    const limit = POSES[pose]!.cubes, first = this.sTop, step = STEP[dir]!, hits = new Set(this.#hits);
    const near = (j: number): number => {
      const p = POSES[this.pose[j]!]!, r = this.cell[j]! >> 6, c = this.cell[j]! & 63;
      return DCOL[dir]! > 0 ? c : DCOL[dir]! < 0 ? -(c + p.w) : DROW[dir]! > 0 ? r : -(r + p.h);
    };
    const order: number[] = [];
    for (let j = 0; j < this.count; j++) if (j !== i && this.alive[j]) order.push(j);
    order.sort((a, b) => near(a) - near(b));
    const at: [number, number][] = [[pose, cell]];
    const touches = (qp: number, to: number) => at.some(([p, c]) => this.#clash(qp, to, p, c));
    const paths: [number, number][] = [], pushed = new Set<number>();
    const fail = () => { this.sTop = first; return 0; };
    let mass = 0;
    for (let more = true; more;) {
      more = false;
      for (const j of order) {
        const qp = this.pose[j]!, from = this.cell[j]!;
        if (pushed.has(j) || (!hits.has(j) && !touches(qp, from))) continue;
        if (!this.rules.laws.shoveOwn && this.owner[j] === this.owner[i]) return fail();
        if ((mass += POSES[qp]!.cubes) >= limit) return fail();
        let end = -1, through = false;
        for (let k = 1; k <= reach && end < 0; k++) {
          const to = from + step * k, ground = this.#ground(qp, to);
          if (ground === HOLE) { end = this.#pushedThrough(j, to, dir); through = true; break; }
          if (ground) break;
          if (!touches(qp, to)) end = to;
          else paths.push([qp, to]);
        }
        if (end < 0) return fail();
        this.#pushShove(j, end, through);
        pushed.add(j);
        more = true;
        if (!through) at.push([qp, end]);
      }
    }
    // Nothing that stays put may be passed over on the way.
    for (const j of order) {
      if (!pushed.has(j) && paths.some(([p, c]) => this.#clash(p, c, this.pose[j]!, this.cell[j]!))) return fail();
    }
    return this.#settled(i, pose, cell, first) ? this.sTop - first : fail();
  }

  /** Only a Turrito or a Cabeza can be pushed down a hole; it comes out past the hole's partner. */
  #pushedThrough(j: number, hole: number, dir: number): number {
    if (this.type[j] !== TURRITO && this.type[j] !== CABEZA) return -1;
    const out = this.#exits.get(hole)![0]! - STEP[dir]!;
    return this.terrain[out] ? -1 : out;
  }

  #pushShove(j: number, cell: number, through: boolean): void {
    if (this.sTop === this.sb.length) this.sb = grown(this.sb);
    this.sb[this.sTop++] = j | (cell << 8) | (through ? 1 << 20 : 0);
  }

  /** Everything pushed ends clear of the landing, of what was not pushed, and of each other. */
  #settled(i: number, pose: number, cell: number, first: number): boolean {
    const { sb } = this;
    const pushed = (j: number) => { for (let k = first; k < this.sTop; k++) if ((sb[k]! & 255) === j) return true; return false; };
    for (let k = first; k < this.sTop; k++) {
      const qp = this.pose[sb[k]! & 255]!, to = (sb[k]! >> 8) & 4095;
      if (this.#clash(qp, to, pose, cell)) return false;
      for (let j = 0; j < this.count; j++) {
        if (j !== i && this.alive[j] && !pushed(j) && this.#clash(qp, to, this.pose[j]!, this.cell[j]!)) return false;
      }
      for (let m = k + 1; m < this.sTop; m++) if (this.#clash(qp, to, this.pose[sb[m]! & 255]!, (sb[m]! >> 8) & 4095)) return false;
    }
    return true;
  }

  #clash(pa: number, ca: number, pb: number, cb: number): boolean {
    const { at, solid } = POSES[pa]!, b = POSES[pb]!, r0 = cb >> 6, c0 = cb & 63;
    for (let k = 0; k < at.length; k++) {
      const c = ca + at[k]!, dr = (c >> 6) - r0, dc = (c & 63) - c0;
      if (dr >= 0 && dr < b.h && dc >= 0 && dc < b.w && b.masks[dr * b.w + dc]! & solid[k]!) return true;
    }
    return false;
  }

  // ---------------------------------------------------------- make / unmake

  /** Plays the move at arena offset `m` with piece `i`. Undo in reverse order with `unmake`. */
  make(i: number, m: number): void {
    const a = this.mb[m]!, b = this.mb[m + 1]!, first = this.mb[m + 2]!, u = this.#undo;
    u[this.#uTop++] = this.pose[i]!;
    u[this.#uTop++] = this.cell[i]!;
    const crush = crushOf(a), n = shoveCountOf(a);
    if (crush >= 0) this.#leave(crush);
    if (n) {
      // Clear everything first: a pushed line overlaps its own old squares.
      for (let k = first; k < first + n; k++) { const j = this.sb[k]! & 255; u[this.#uTop++] = this.cell[j]!; this.#leave(j); }
      this.#move(i, poseOf(b), cellOf(b));
      for (let k = first; k < first + n; k++) { const j = this.sb[k]! & 255; this.#enter(j, this.pose[j]!, (this.sb[k]! >> 8) & 4095); }
    } else this.#move(i, poseOf(b), cellOf(b));
  }

  unmake(i: number, m: number): void {
    const a = this.mb[m]!, first = this.mb[m + 2]!, u = this.#undo;
    const crush = crushOf(a), n = shoveCountOf(a);
    if (n) for (let k = first; k < first + n; k++) this.#leave(this.sb[k]! & 255);
    const base = this.#uTop - n - 2;
    this.#move(i, u[base]!, u[base + 1]!);
    if (n) for (let k = 0; k < n; k++) { const j = this.sb[first + k]! & 255; this.#enter(j, this.pose[j]!, u[base + 2 + k]!); }
    this.#uTop = base;
    if (crush >= 0) this.#enter(crush, this.pose[crush]!, this.cell[crush]!);
  }

  /** Does the move at `m` finish the game: a Cabeza home by its own step, or the last one crushed? */
  ends(i: number, m: number): boolean {
    const crush = crushOf(this.mb[m]!);
    if (crush >= 0) return this.cabezas[this.owner[crush]!] === 1;
    return this.reachesGoal(i, m);
  }

  reachesGoal(i: number, m: number): boolean {
    return this.type[i] === CABEZA && crushOf(this.mb[m]!) < 0 && rowOf(cellOf(this.mb[m + 1]!)) === this.goalRow(this.owner[i]!);
  }
}

function grown(a: Int32Array): Int32Array<ArrayBuffer> {
  const b = new Int32Array(a.length * 2);
  b.set(a);
  return b;
}

/** The holes a piece dropping into `hole` may leave by, its own mirror partner first. */
function holeExits(rules: Ruleset, hole: { row: number; col: number }): { row: number; col: number }[] {
  const { rows, cols, blackHoles } = rules;
  const others = blackHoles.filter((b) => b.row !== hole.row || b.col !== hole.col);
  if (blackHoles.length <= 2) return others;
  const half = (s: { row: number; col: number }) => Math.sign(2 * s.row - rows + 1) || Math.sign(2 * s.col - cols + 1);
  const far = others.filter((b) => half(b) !== half(hole));
  const isMate = (b: { row: number; col: number }) => b.row === rows - 1 - hole.row && b.col === cols - 1 - hole.col;
  const ways = [...far.filter(isMate), ...far.filter((b) => !isMate(b))];
  return rules.laws.holeAnyExit ? [...ways, ...others.filter((b) => !far.includes(b))] : ways;
}
