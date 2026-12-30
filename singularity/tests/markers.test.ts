import { describe, expect, it } from 'vitest';
import { isPivot, isSlide } from '../src/core/directions';
import { NO_LAWS, type Piece, type PieceType } from '../src/core/types';
import { ORIENTATIONS } from '../src/core/pieces';
import { Match } from '../src/game/match';
import { silhouette } from '../src/scene/markers';
import { moveOn } from '../src/scene/picker';

const cells = (p: Piece) => Array.from({ length: p.w * p.h }, (_, i) => `${p.row + Math.floor(i / p.w)},${p.col + (i % p.w)}`);
describe('landing marks', () => {
  it('never cross one another, for any piece lying any way', () => {
    let looked = 0;
    for (const [type, ways] of Object.entries(ORIENTATIONS) as [PieceType, readonly { w: number; h: number; z: number; vox?: string }[]][]) for (const way of ways) {
      const p: Piece = { id: 'a', owner: 'light', type, row: 5, col: 5, ...way };
      const m = new Match({ rules: { rows: 14, cols: 14, laws: { ...NO_LAWS, slide: true, diagonalSlide: true, threeActions: true }, blackHoles: [], missing: [] }, pieces: [p, { id: 'l', owner: 'light', type: 'cabeza', row: 13, col: 0, w: 1, h: 1, z: 1 }, { id: 'd', owner: 'dark', type: 'cabeza', row: 0, col: 13, w: 1, h: 1, z: 1 }], first: 'light' });
      const all = m.moves('a').filter((x) => !isPivot(x.key)), rolls = all.filter((x) => !isSlide(x.key)), seen = new Set(cells(p));
      for (const r of rolls) for (const c of cells(r.to)) { expect(seen.has(c), `${type} ${JSON.stringify(way)}`).toBe(false); seen.add(c); }
      // The middle of every outline rolls the piece there, whatever slides there are.
      for (const r of rolls) expect(moveOn(all, r.to.row + r.to.h / 2, r.to.col + r.to.w / 2)).toBe(r);
      looked++;
    }
    expect(looked).toBeGreaterThan(40);
  });
  it('follow the shape of the piece', () => {
    expect(silhouette({ id: 'a', owner: 'light', type: 'turrito', row: 0, col: 0, w: 2, h: 2, z: 1 })).toBe(0);
    expect(silhouette({ id: 'a', owner: 'light', type: 'codo', row: 0, col: 0, w: 2, h: 2, z: 1, vox: '0,0,0;0,1,0;1,1,0' })).toBe(0b1101);
  });
});
