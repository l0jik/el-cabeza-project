/**
 * The pose table: every orientation any piece can ever reach, each with its
 * geometry and its transitions precomputed once.
 *
 * A pose is a bounding box plus, per footprint square, a bitmask of the levels
 * that hold a cube there (bit 0 rests on the board). Two pieces collide only when
 * they share a cube, i.e. when their level masks intersect on some square; that
 * single rule is what lets small pieces shelter under an overhang.
 *
 * Rolling, pivoting and the "does the swing hit something on the way over" tests
 * are all pure functions of the pose, so they are tabulated instead of being
 * re-derived during play.
 */
import { CARDINALS, E, N, S, W } from './directions';
import { offset } from './grid';

export type Cube = readonly [x: number, y: number, level: number];

/** Squares (relative to the piece's corner) and levels touched part-way through a motion. */
export interface Sweep {
  /** Offsets on the padded board grid (see grid.ts). */
  readonly at: Int16Array;
  readonly mask: Uint8Array;
  /** 1 where the square is on the roller's own side of the edge it tips over. */
  readonly behind: Uint8Array;
}

/** Where a roll or pivot leads: the new pose, and how far its corner moves on the grid. */
export interface Transition { readonly pose: number; readonly by: number }

export interface Pose {
  readonly id: number;
  readonly w: number;
  readonly h: number;
  readonly z: number;
  readonly vox: string | undefined;
  /** Level mask per footprint square, row-major. */
  readonly masks: Uint8Array;
  /** The same without the empty squares: grid offsets and their masks, side by side. */
  readonly at: Int16Array;
  readonly solid: Uint8Array;
  /** The levels of the empty squares inside the pose's own box (an arch's opening). */
  readonly box: number;
  /** How many footprint squares touch the board. */
  readonly groundCount: number;
  readonly cubes: number;
  /** Indexed by direction key 0-7; only the cardinals are filled. */
  readonly rolls: readonly (Transition | null)[];
  /** [clockwise, counter-clockwise], or null unless the pose balances on one cube. */
  readonly pivots: readonly [Transition, Transition] | null;
  rollSweep(dir: number): Sweep;
  pivotSweep(turn: number): Sweep;
}

const parse = (vox: string): Cube[] =>
  vox.split(';').map((s) => s.split(',').map(Number) as unknown as Cube);

export const voxKey = (cubes: readonly Cube[]): string => cubes.map((c) => c.join(',')).sort().join(';');

const cubesOf = (w: number, h: number, z: number, vox?: string): Cube[] => {
  if (vox) return parse(vox);
  const out: Cube[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let l = 0; l < z; l++) out.push([x, y, l]);
  return out;
};

const SAMPLES = 8;
const EPS = 1e-3;
/** Blocks are drawn at this fraction of a square; pivots collide at drawn size, not square size. */
export const PIECE_SCALE = 0.87;
const INSET = (1 - PIECE_SCALE) / 2;

type P2 = [number, number];

/** Separating-axis test: a turned square against the unit square at (ou, ov) drawn in by `inset`. */
function overlaps(q: readonly P2[], ou: number, ov: number, inset = 0): boolean {
  const lo = inset, hi = 1 - inset;
  const box: P2[] = [[ou + lo, ov + lo], [ou + hi, ov + lo], [ou + hi, ov + hi], [ou + lo, ov + hi]];
  const axes: P2[] = [
    [1, 0], [0, 1],
    [q[1]![0] - q[0]![0], q[1]![1] - q[0]![1]],
    [q[3]![0] - q[0]![0], q[3]![1] - q[0]![1]],
  ];
  for (const [ax, ay] of axes) {
    let aLo = Infinity, aHi = -Infinity, bLo = Infinity, bHi = -Infinity;
    for (const [x, y] of q) { const d = x * ax + y * ay; aLo = Math.min(aLo, d); aHi = Math.max(aHi, d); }
    for (const [x, y] of box) { const d = x * ax + y * ay; bLo = Math.min(bLo, d); bHi = Math.max(bHi, d); }
    const pad = 2 * EPS * Math.hypot(ax, ay);
    if (aHi - bLo <= pad || bHi - aLo <= pad) return false;
  }
  return true;
}

class PoseImpl implements Pose {
  readonly masks: Uint8Array;
  readonly at: Int16Array;
  readonly solid: Uint8Array;
  readonly box: number;
  readonly groundCount: number;
  readonly cubes: number;
  rolls: (Transition | null)[] = [];
  pivots: [Transition, Transition] | null = null;
  readonly #cubes: Cube[];
  readonly #rollSweeps: (Sweep | undefined)[] = [];
  readonly #pivotSweeps: (Sweep | undefined)[] = [];

  constructor(
    readonly id: number, readonly w: number, readonly h: number, readonly z: number, readonly vox: string | undefined,
  ) {
    this.#cubes = cubesOf(w, h, z, vox);
    this.masks = new Uint8Array(w * h);
    for (const [x, y, l] of this.#cubes) this.masks[y * w + x]! |= 1 << l;
    this.groundCount = this.masks.reduce((n, m) => n + (m & 1), 0);
    this.cubes = this.#cubes.length;
    const used = [...this.masks.keys()].filter((i) => this.masks[i]);
    this.at = Int16Array.from(used, (i) => offset((i / w) | 0, i % w));
    this.solid = Uint8Array.from(used, (i) => this.masks[i]!);
    this.box = (1 << z) - 1;
  }

  link(): void {
    const { w, h, z } = this;
    this.rolls = new Array<Transition | null>(8).fill(null);
    for (const dir of CARDINALS) {
      const alongCols = dir === E || dir === W;
      const vox = !this.vox ? undefined : voxKey(this.#cubes.map(([x, y, l]): Cube => {
        switch (dir) {
          case E: return [l, y, w - 1 - x];
          case W: return [z - 1 - l, y, x];
          case S: return [x, l, h - 1 - y];
          default: return [x, z - 1 - l, y];
        }
      }));
      this.rolls[dir] = {
        pose: alongCols ? poseId(z, h, w, vox) : poseId(w, z, h, vox),
        by: offset(dir === S ? h : dir === N ? -z : 0, dir === E ? w : dir === W ? -z : 0),
      };
    }
    if (this.vox && this.groundCount === 1) this.pivots = [this.#pivot(true), this.#pivot(false)];
  }

  #foot(): P2 {
    const i = this.masks.findIndex((m) => (m & 1) !== 0);
    return [i % this.w, (i / this.w) | 0];
  }

  #pivot(cw: boolean): Transition {
    const [px, py] = this.#foot();
    const turned = this.#cubes.map(([x, y, l]): Cube =>
      cw ? [px - (y - py), py + (x - px), l] : [px + (y - py), py - (x - px), l]);
    const x0 = Math.min(...turned.map((c) => c[0])), y0 = Math.min(...turned.map((c) => c[1]));
    const w = Math.max(...turned.map((c) => c[0])) - x0 + 1, h = Math.max(...turned.map((c) => c[1])) - y0 + 1;
    return { pose: poseId(w, h, this.z, voxKey(turned.map(([x, y, l]) => [x - x0, y - y0, l]))), by: offset(y0, x0) };
  }

  /**
   * A roll turns each cube about the bottom edge it tips over. Every square and
   * level it passes through between the two rest poses goes into the table.
   */
  rollSweep(dir: number): Sweep {
    return (this.#rollSweeps[dir] ??= (() => {
      const alongCols = dir === E || dir === W;
      const pivot = dir === E ? this.w : dir === S ? this.h : 0;
      const sign = dir === E || dir === S ? -1 : 1;
      const hit = new Map<number, number>();
      for (const [x, y, l] of this.#cubes) {
        const lane = alongCols ? y : x, u0 = alongCols ? x : y;
        for (let k = 1; k < SAMPLES; k++) {
          const a = (sign * (Math.PI / 2) * k) / SAMPLES, cs = Math.cos(a), sn = Math.sin(a);
          const q = ([[u0, l], [u0 + 1, l], [u0 + 1, l + 1], [u0, l + 1]] as P2[]).map(([u, v]): P2 =>
            [pivot + (u - pivot) * cs - v * sn, (u - pivot) * sn + v * cs]);
          for (let u = -8; u < 12; u++) for (let v = 0; v < 6; v++) {
            if (!overlaps(q, u, v)) continue;
            const key = alongCols ? (lane + 16) * 64 + u + 16 : (u + 16) * 64 + lane + 16;
            hit.set(key, (hit.get(key) ?? 0) | (1 << v));
          }
        }
      }
      return pack(hit, (r, c) => { const u = alongCols ? c : r; return sign < 0 ? u < pivot : u >= pivot; });
    })());
  }

  /** The same for a pivot: every cube off the planted column sweeps a quarter circle at its own level. */
  pivotSweep(turn: number): Sweep {
    return (this.#pivotSweeps[turn] ??= (() => {
      const [px, py] = this.#foot();
      const cu = px + 0.5, cv = py + 0.5, sign = turn === 0 ? 1 : -1;
      const hit = new Map<number, number>();
      for (const [x, y, l] of this.#cubes) {
        if (x === px && y === py) continue;
        for (let k = 1; k < SAMPLES; k++) {
          const a = (sign * (Math.PI / 2) * k) / SAMPLES, cs = Math.cos(a), sn = Math.sin(a);
          const q = ([[x + INSET, y + INSET], [x + 1 - INSET, y + INSET], [x + 1 - INSET, y + 1 - INSET], [x + INSET, y + 1 - INSET]] as P2[]).map(([u, v]): P2 =>
            [cu + (u - cu) * cs - (v - cv) * sn, cv + (u - cu) * sn + (v - cv) * cs]);
          for (let r = -6; r < 10; r++) for (let c = -6; c < 10; c++) {
            if (!overlaps(q, c, r, INSET)) continue;
            const key = (r + 16) * 64 + c + 16;
            hit.set(key, (hit.get(key) ?? 0) | (1 << l));
          }
        }
      }
      return pack(hit);
    })());
  }
}

const pack = (hit: Map<number, number>, behind: (r: number, c: number) => boolean = () => false): Sweep => ({
  at: Int16Array.from(hit.keys(), (k) => offset((k >> 6) - 16, (k & 63) - 16)),
  mask: Uint8Array.from(hit.values()),
  behind: Uint8Array.from(hit.keys(), (k) => +behind((k >> 6) - 16, (k & 63) - 16)),
});

/** Every pose met so far. Ids are dense, so the search can store them in small typed arrays. */
export const POSES: Pose[] = [];
const ids = new Map<string, number>();

/** The id of a pose, registering it (and everything reachable from it) on first sight. */
export function poseId(w: number, h: number, z: number, vox?: string): number {
  const key = `${w},${h},${z}|${vox ?? ''}`;
  const known = ids.get(key);
  if (known !== undefined) return known;
  const pose = new PoseImpl(POSES.length, w, h, z, vox || undefined);
  ids.set(key, pose.id);
  POSES.push(pose);
  pose.link();
  return pose.id;
}

/** The same shape turned half-way round about the vertical axis. */
export const mirrorVox = (w: number, h: number, vox: string): string =>
  voxKey(parse(vox).map(([x, y, l]) => [w - 1 - x, h - 1 - y, l]));

export const parseVox = parse;

/** Every distinct way a cube-built shape can be turned (never mirrored), with its board contact. */
export function allTurns(vox: string): { w: number; h: number; z: number; vox: string; ground: number }[] {
  const turns: ((c: Cube) => Cube)[] = [([x, y, l]) => [-y, x, l], ([x, y, l]) => [x, -l, y], ([x, y, l]) => [l, y, -x]];
  const out = new Map<string, { w: number; h: number; z: number; vox: string; ground: number }>();
  const queue = [parse(vox)];
  for (let cubes = queue.shift(); cubes; cubes = queue.shift()) {
    const lo = [0, 1, 2].map((a) => Math.min(...cubes!.map((c) => c[a]!)));
    const at = cubes.map(([x, y, l]): Cube => [x - lo[0]!, y - lo[1]!, l - lo[2]!]);
    const key = voxKey(at);
    if (out.has(key)) continue;
    const size = (a: number) => Math.max(...at.map((c) => c[a]!)) + 1;
    out.set(key, { w: size(0), h: size(1), z: size(2), vox: key, ground: at.filter((c) => c[2] === 0).length });
    for (const t of turns) queue.push(cubes.map(t));
  }
  return [...out.values()];
}
