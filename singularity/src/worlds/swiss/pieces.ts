/** Plain bodies, drawn edges, and what is printed on their tops. */
import { Group, Mesh, type ColorRepresentation, type Material, type MeshBasicMaterial } from 'three';
import type { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { parseVox } from '../../core/poses';
import type { Piece, Player } from '../../core/types';
import type { Bin } from '../../scene/kit';
import { CUBE, DISC } from '../../scene/layout';
import { bodyGeometry, release, shared } from '../../scene/looks';
import { solidEdges } from '../../scene/solids';
import type { PieceLook } from '../../scene/world';
import { drawn, pen, shell, strokes } from './ink';

export interface Line { color: ColorRepresentation; px: number; opacity?: number }
export interface Body { material: Material; line: Line; /** Line when pointed at, and when chosen. */ hover: Line; chosen: Line }
export interface PieceStyle {
  sides: Record<Player, Body>;
  /** Radius of the rounded edges. */
  edge: number;
  /** Shells round a chosen piece, inner first: how far out, and in what colour. */
  halo: readonly [grow: number, color: ColorRepresentation][];
  /** Something printed on the top, made flat at y = 0 and centred, its geometry `shared`. Fades in as the piece comes to rest. */
  mark?: (p: Piece, tile: number) => Mesh | null;
}

/** A disc's outline: how far its shell stands out. */
const OUTLINE = 0.011;

const shapeKey = (p: Piece) => (p.type === 'cabeza' ? 'disc' : `${p.w}x${p.h}x${p.z}|${p.vox ?? ''}`);

function rings(): number[] {
  const out: number[] = [], n = 72, r = DISC.radius + 0.001;
  for (const y of [-DISC.height / 2, DISC.height / 2]) for (let i = 0; i < n; i++) for (const k of [i, i + 1]) {
    const a = (k / n) * 2 * Math.PI;
    out.push(Math.cos(a) * r, y, Math.sin(a) * r);
  }
  return out;
}

/** Where a mark goes: the middle of a plain block, or the nearest of an odd shape's highest cubes. */
export function markPlace(p: Piece): { x: number; z: number; tile: number } {
  if (p.type === 'cabeza') return { x: 0, z: 0, tile: 2 * DISC.radius };
  if (!p.vox) return { x: 0, z: 0, tile: Math.min(p.w, p.h) * CUBE };
  const cells = parseVox(p.vox), top = Math.max(...cells.map((c) => c[2])), [x, y] = cells.filter((c) => c[2] === top).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]!;
  return { x: (x + 0.5 - p.w / 2) * CUBE, z: (y + 0.5 - p.h / 2) * CUBE, tile: CUBE };
}

/** Everything the pieces of one world share. */
export class Pieces {
  readonly #pens: Record<Player, readonly [LineMaterial, LineMaterial, LineMaterial]>;
  readonly #halo: readonly { grow: number; material: Material }[];
  readonly #marks = new Set<{ mesh: Mesh; material: Material; age: number }>();
  #quarter = 0;

  constructor(readonly style: PieceStyle, bin: Bin, readonly still: boolean) {
    const ink = (l: Line) => bin.add(pen(l.color, l.px, l.opacity)), side = (b: Body) => [ink(b.line), ink(b.hover), ink(b.chosen)] as const;
    this.#pens = { dark: side(style.sides.dark), light: side(style.sides.light) };
    this.#halo = style.halo.map(([grow, color]) => ({ grow, material: bin.add(shell(color, grow)) }));
  }

  make(p: Piece): PieceLook {
    const { style } = this, side = style.sides[p.owner], pens = this.#pens[p.owner], mesh = new Group(), opts = { edge: style.edge, detail: 2 };
    const geometry = bodyGeometry(p, opts), wire = shared(`pen|${shapeKey(p)}`, () => strokes(p.type === 'cabeza' ? rings() : solidEdges(p, 0.001)));
    const body = new Mesh(geometry, side.material), lines = drawn(wire as ReturnType<typeof strokes>, pens[0]);
    body.castShadow = body.receiveShadow = true;
    lines.renderOrder = 0.5;
    mesh.add(body, lines);
    const used = [geometry, wire];
    // A disc has no edge down its sides, so its outline is a shell.
    if (p.type === 'cabeza' && (side.line.opacity ?? 1) === 1) {
      const g = bodyGeometry(p, { ...opts, grow: OUTLINE });
      used.push(g);
      mesh.add(new Mesh(g, this.#shellInk(side.line.color)));
    }
    let halo: Group | null = null, mark: { mesh: Mesh; material: Material; age: number } | null = null;
    const place = markPlace(p), print = style.mark?.(p, place.tile);
    if (print) {
      print.position.set(place.x, (p.type === 'cabeza' ? DISC.height : p.z * CUBE) / 2 + 0.003, place.z);
      print.rotation.y = (this.#quarter * Math.PI) / 2;
      const material = print.material as Material;
      used.push(print.geometry);
      mark = { mesh: print, material, age: this.still ? 1 : 0 };
      material.opacity = mark.age;
      this.#marks.add(mark);
      mesh.add(print);
    }
    return {
      mesh, materials: [side.material, ...pens],
      highlight: (level) => {
        lines.material = pens[level];
        if (level === 2 && !halo) {
          halo = new Group();
          for (const h of this.#halo) {
            const g = bodyGeometry(p, { ...opts, grow: h.grow });
            used.push(g);
            halo.add(new Mesh(g, h.material));
          }
          mesh.add(halo);
        }
        if (halo) halo.visible = level === 2;
      },
      dispose: () => {
        used.forEach(release);
        if (mark) { this.#marks.delete(mark); mark.material.dispose(); }
      },
    };
  }

  readonly #shells = new Map<string, MeshBasicMaterial>();
  #shellInk(color: ColorRepresentation): MeshBasicMaterial {
    let m = this.#shells.get(String(color));
    if (!m) this.#shells.set(String(color), (m = shell(color, OUTLINE)));
    return m;
  }

  /** Marks are read by whoever is looking, so they turn with the page. */
  face(quarter: number): void {
    this.#quarter = quarter;
    for (const m of this.#marks) { m.mesh.rotation.y = (quarter * Math.PI) / 2; if (!this.still) m.age = 0; }
  }

  update(dt: number): boolean {
    let busy = false;
    for (const m of this.#marks) {
      if (m.age >= 1) continue;
      m.age = Math.min(1, m.age + dt / 0.22);
      m.material.opacity = m.age;
      if (m.age < 1) busy = true;
    }
    return busy;
  }

  dispose(): void { for (const m of this.#shells.values()) m.dispose(); }
}
