/** Where things are in the scene. One square is Q; a cube is a little smaller. Row 0 is at -z, the board's top at y = 0. */
import type { Piece, Square } from '../core/types';

export const Q = 1.056;
/** Edge of one cube, and the height of one level. */
export const CUBE = 0.87;
export const MARGIN = 0.42;
export const SLAB = 0.375;
export const DISC = { radius: 0.4328, height: 0.2066 } as const;

export class Layout {
  readonly width: number;
  readonly depth: number;
  /** Outer size, margin included. */
  readonly slabX: number;
  readonly slabZ: number;
  constructor(readonly rows: number, readonly cols: number) {
    this.width = cols * Q;
    this.depth = rows * Q;
    this.slabX = this.width + 2 * MARGIN;
    this.slabZ = this.depth + 2 * MARGIN;
  }
  get span(): number { return Math.max(this.slabX, this.slabZ); }
  /** Scene position of a fractional (row, col) point; whole numbers are square corners. */
  x(col: number): number { return col * Q - this.width / 2; }
  z(row: number): number { return row * Q - this.depth / 2; }
  centre(s: Square): [x: number, z: number] { return [this.x(s.col + 0.5), this.z(s.row + 0.5)]; }
  square(x: number, z: number): { row: number; col: number } { return { row: (z + this.depth / 2) / Q, col: (x + this.width / 2) / Q }; }
  /** Centre of a piece's bounding box when it stands at rest. */
  rest(p: Pick<Piece, 'type' | 'row' | 'col' | 'w' | 'h' | 'z'>): [x: number, y: number, z: number] {
    return [this.x(p.col + p.w / 2), p.type === 'cabeza' ? DISC.height / 2 : (p.z * CUBE) / 2, this.z(p.row + p.h / 2)];
  }
  /** The room it takes up there: its left, foot and back, then its right, top and front. */
  box(p: Pick<Piece, 'type' | 'row' | 'col' | 'w' | 'h' | 'z'>): [number, number, number, number, number, number] {
    const [x, y, z] = this.rest(p), disc = p.type === 'cabeza', a = disc ? DISC.radius : (p.w * CUBE) / 2, b = disc ? DISC.radius : (p.h * CUBE) / 2;
    return [x - a, 0, z - b, x + a, 2 * y, z + b];
  }
}
