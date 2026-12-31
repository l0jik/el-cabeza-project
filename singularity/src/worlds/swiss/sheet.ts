/**
 * What is printed round the board. The camera goes round the board, but a page is read the
 * right way up: once the reader has come round a corner, the page fades and is set again for them.
 */
import { Group, Mesh, type Object3D, type Ray } from 'three';
import type { Bin } from '../../scene/kit';
import { clamp } from '../../scene/ease';
import { SLAB, type Layout } from '../../scene/layout';
import type { Rig } from '../../scene/rig';
import { flatInk } from './ink';
import { Page, type Glyphs } from './type';

/** The board as this reader sees it. */
export interface Reader {
  /** Quarter turns from Light's side. */
  quarter: number;
  /** A tall screen has its room above and below the board, and so has an open fold, which the board fills from side to side; a wide one beside it. */
  tall: boolean;
  /** Free width beside the board in this reader's own view, level with a point `z` of the board, in scene units. */
  room(z: number): number;
  /** Size of the slab, across and away. */
  w: number;
  d: number;
  /** Names of the files across, left to right, and of the ranks, far to near. */
  across: string[];
  down: string[];
  cols: number;
  rows: number;
  /** The game's name: anything but the classic board and laws is a Cabeza Nova. */
  name: 'El Cabeza' | 'Cabeza Nova';
}
/** `ground` is the page the board lies on, `board` the slab's own top. */
export type Compose = (ground: Page, board: Page, r: Reader) => void;

/** Ranks in two figures, files as they are. */
export const two = (t: string): string => (/^\d$/.test(t) ? `0${t}` : t);

const FADE = 0.16;

export class Sheet {
  readonly root = new Group();
  readonly #inks;
  readonly #parts: Mesh[];
  #set = '';
  #title: Page['title'] = [0, 0, 0, 0];
  #alpha = 1;
  #dim = 1;
  #dimTo = 1;
  /** Told when the page has been turned to a new reader. */
  onTurn: ((quarter: number) => void) | null = null;
  quarter = 0;
  name: Reader['name'] = 'El Cabeza';

  constructor(readonly glyphs: Glyphs, readonly compose: Compose, public layout: Layout, readonly camera: Rig, readonly still: boolean, bin: Bin, readonly fixture?: Object3D) {
    this.#inks = [bin.add(flatInk()), bin.add(flatInk(glyphs.texture))] as const;
    this.#parts = [0, 1, 0, 1].map((i, k) => {
      const m = new Mesh(undefined, this.#inks[i]);
      m.position.y = k < 2 ? -SLAB + 0.004 : 0.004;
      m.renderOrder = -6 + k;
      m.frustumCulled = false;
      this.root.add(m);
      return m;
    });
    if (fixture) this.root.add(fixture);
    this.quarter = this.#facing();
    this.#lay();
  }

  /** Which side the reader is on; they must be well round the corner before the page follows. */
  #facing(): number {
    const turns = this.camera.goal.theta / (Math.PI / 2), off = turns - this.quarter - 4 * Math.round((turns - this.quarter) / 4);
    return Math.abs(off) > 0.62 ? (((this.quarter + Math.round(off)) % 4) + 4) % 4 : this.quarter;
  }

  #room(): Reader['room'] {
    const { camera } = this, { pitch } = camera.limits, side = this.quarter % 2 ? this.layout.slabZ : this.layout.slabX, theta = (this.quarter * Math.PI) / 2;
    // Where the board fills the screen it comes nearer, up to the title and the turn's panel.
    const bars = camera.handheld ? { top: 64, right: 0, bottom: 80, left: 0 } : undefined, at = bars ? camera.fill(theta, pitch, bars) : { radius: camera.fit(theta, pitch, 0.86), z: 0 }, spread = camera.spread(bars);
    return (z) => (at.radius - (z - at.z) * Math.sin(pitch)) * spread - side / 2;
  }

  /** What the page was set for. The screen's shape matters: type is fitted to the room there is. */
  get #key(): string { return `${this.quarter}|${this.camera.upright}|${this.camera.camera.aspect.toFixed(2)}|${this.layout.cols}x${this.layout.rows}|${this.name}`; }

  #lay(): void {
    const { cols, rows, slabX, slabZ } = this.layout, q = this.quarter, side = q % 2 === 1;
    const file = (i: number) => String.fromCharCode(65 + i), rank = (i: number) => String(rows - i);
    const files = Array.from({ length: cols }, (_, i) => file(i)), ranks = Array.from({ length: rows }, (_, i) => rank(i));
    const across = side ? ranks : files, down = side ? files : ranks;
    const ground = new Page(this.glyphs), board = new Page(this.glyphs);
    this.compose(ground, board, {
      quarter: q, tall: this.camera.upright, room: this.#room(), w: side ? slabZ : slabX, d: side ? slabX : slabZ, cols, rows, name: this.name,
      across: q === 1 || q === 2 ? [...across].reverse() : across, down: q >= 2 ? [...down].reverse() : down,
    });
    this.#title = ground.title;
    [...ground.geometries(), ...board.geometries()].forEach((g, i) => { const m = this.#parts[i]!; m.geometry.dispose(); m.geometry = g; m.visible = g.index!.count > 0; });
    this.root.rotation.y = (q * Math.PI) / 2;
    this.#set = this.#key;
    this.onTurn?.(q);
  }

  /** Does the ray meet the page at the game's name, give or take a finger's breadth? */
  onTitle({ origin: o, direction: d }: Ray): boolean {
    if (d.y > -1e-4) return false;
    const far = (-SLAB - o.y) / d.y, x = o.x + d.x * far, z = o.z + d.z * far, a = (this.quarter * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a), u = x * c - z * s, v = x * s + z * c, t = this.#title;
    return u > t[0] - 0.3 && u < t[2] + 0.3 && v > t[1] - 0.3 && v < t[3] + 0.3;
  }

  /** Sets the page again at once, for a new board or name. */
  reset(layout = this.layout): void { this.layout = layout; this.#lay(); }

  dim(on: boolean): void { this.#dimTo = on ? 0.3 : 1; }

  update(dt: number): boolean {
    this.quarter = this.#facing();
    const stale = this.#key !== this.#set, speed = this.still ? 1 : dt / FADE;
    this.#alpha = clamp(this.#alpha + (stale ? -speed : speed));
    this.#dim += clamp(this.#dimTo - this.#dim, -dt * 3, dt * 3);
    if (stale && this.#alpha === 0) this.#lay();
    for (const m of this.#inks) m.opacity = this.#alpha * this.#dim;
    if (this.fixture) this.fixture.visible = this.#alpha > 0.5;
    return stale || this.#alpha < 1 || this.#dim !== this.#dimTo;
  }
}
