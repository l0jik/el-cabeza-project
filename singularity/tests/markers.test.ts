import { describe, expect, it } from 'vitest';
import { isPivot, isSlide } from '../src/core/directions';
import { NO_LAWS, type Piece, type PieceType } from '../src/core/types';
import { ORIENTATIONS } from '../src/core/pieces';
import { walksOf } from '../src/game/walks';
import { Match } from '../src/game/match';
import { arcOf, lightOf, reachOf, silhouette } from '../src/scene/markers';
import { CUBE, Layout } from '../src/scene/layout';
import { allTurns, parseVox } from '../src/core/poses';
import { Rig } from '../src/scene/rig';
import { Markers, PLAIN_MARKER } from '../src/scene/markers';
import { moveOn, pick } from '../src/scene/picker';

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
  it('an arrow for a turn runs from where the arm is to where it will be', () => {
    let looked = 0, halves = 0;
    for (const [type, ways] of Object.entries(ORIENTATIONS) as [PieceType, readonly { w: number; h: number; z: number; vox?: string }[]][]) for (const way of ways) for (const [row, col] of [[5, 5], [0, 5], [5, 0], [11 - way.h, 5], [5, 11 - way.w]] as const) {
      const p: Piece = { id: 'a', owner: 'light', type, row, col, ...way };
      const rules = { rows: 11, cols: 11, laws: { ...NO_LAWS, cantileverPivot: true, pivotPastEdge: true }, blackHoles: [], missing: [] }, layout = new Layout(11, 11);
      const m = new Match({ rules, pieces: [p, { id: 'l', owner: 'light', type: 'cabeza', row: 10, col: 0, w: 1, h: 1, z: 1 }, { id: 'd', owner: 'dark', type: 'cabeza', row: 0, col: 10, w: 1, h: 1, z: 1 }], first: 'light' });
      for (const t of m.moves('a').filter((x) => isPivot(x.key))) {
        const arc = arcOf(t, layout), [x, , z] = layout.rest(t.to), cells = parseVox(t.to.vox!), foot = cells.find((c) => c[2] === 0)!;
        const arm = cells.filter((c) => c[0] !== foot[0] || c[1] !== foot[1]), mean = (i: 0 | 1) => arm.reduce((n, c) => n + c[i] - foot[i], 0) / arm.length, want = Math.atan2(mean(1), mean(0));
        const why = `${type} ${JSON.stringify(way)} ${row},${col} ${t.key}`;
        expect(Math.cos(arc.to - want), why).toBeCloseTo(1, 5);
        // Round the cube it goes on standing on; a long piece, a little shorter than its squares, shifts as it turns.
        expect(Math.hypot(arc.x - x - (foot[0] + 0.5 - t.to.w / 2) * CUBE, arc.z - z - (foot[1] + 0.5 - t.to.h / 2) * CUBE), why).toBeLessThan(CUBE / 2);
        looked++; if (Math.abs(arc.to - arc.from) > 2) halves++;
      }
    }
    expect(looked).toBeGreaterThan(40); expect(halves).toBeGreaterThan(5);
  });
  it('an arrow is played where it is drawn, and takes no tap meant for the arm or for a landing', () => {
    const layout = new Layout(11, 11), rules = { rows: 11, cols: 11, laws: { ...NO_LAWS, cantileverPivot: true }, blackHoles: [], missing: [] }, rig = new Rig(layout);
    rig.resize(756, 605);
    let landings = 0, wrong = 0, heads = 0, arms = 0;
    for (const [type, ways] of [...Object.entries(ORIENTATIONS), ['codo', allTurns('0,0,0;0,1,0;1,1,0').map(({ w, h, z, vox }) => ({ w, h, z, vox }))]] as [PieceType, readonly { w: number; h: number; z: number; vox?: string }[]][]) for (const way of ways) {
      const p: Piece = { id: 'a', owner: 'light', type, row: 5, col: 5, ...way };
      const m = new Match({ rules, pieces: [p, { id: 'l', owner: 'light', type: 'cabeza', row: 10, col: 0, w: 1, h: 1, z: 1 }, { id: 'd', owner: 'dark', type: 'cabeza', row: 0, col: 10, w: 1, h: 1, z: 1 }], first: 'light' }), moves = m.moves('a'), turns = moves.filter((x) => isPivot(x.key));
      if (!turns.length) continue;
      const markers = new Markers(PLAIN_MARKER);
      markers.show(moves, layout, true);
      for (const phi of [0.012, 0.86]) for (const theta of [0, Math.PI / 4]) {
        rig.go({ theta, phi, radius: 20, x: 0, y: 0, z: 0 }, 'cut');
        const tap = (x: number, y: number, z: number) => { const s = rig.toScreen(x, y, z)!; return pick(rig.ray(s.x, s.y), m.pieces, layout, markers, 'a'); };
        for (const t of turns) { const a = arcOf(t, layout), at = a.from + (a.to - a.from) * 0.6, hit = tap(a.x + Math.cos(at) * a.r, a.y, a.z + Math.sin(at) * a.r); expect(hit?.kind === 'move' && hit.move, `${type} ${JSON.stringify(way)}`).toBe(t); heads++; }
        for (const r of moves.filter((x) => !isPivot(x.key))) { const x = layout.x(r.to.col + r.to.w / 2), z = layout.z(r.to.row + r.to.h / 2), hit = tap(x, 0, z), s = rig.toScreen(x, 0, z)!; landings++;
          // Only where the arrow is drawn across that very spot may it win.
          if (hit?.kind === 'move' && isPivot(hit.move.key) && markers.arrowAt(rig.ray(s.x, s.y))!.off > CUBE * 0.15) wrong++; }
        // The middle of a Codo's arm, seen from above, lies between the two arrows.
        if (type === 'codo' && phi < 0.1) { const a = arcOf(turns[0]!, layout), hit = tap(a.x + Math.cos(a.from) * a.r, p.z * CUBE, a.z + Math.sin(a.from) * a.r); expect(hit?.kind, JSON.stringify(way)).toBe('piece'); arms++; }
      }
      markers.dispose();
    }
    expect(heads).toBeGreaterThan(100); expect(arms).toBeGreaterThan(3); expect(landings).toBeGreaterThan(200); expect(wrong).toBe(0);
  });
  it('light every square within reach, fainter by the same factor with each step', () => {
    const m = new Match({ rules: { rows: 11, cols: 11, laws: { ...NO_LAWS, threeActions: true }, blackHoles: [], missing: [] }, pieces: [{ id: 'l', owner: 'light', type: 'cabeza', row: 5, col: 5, w: 1, h: 1, z: 1 }, { id: 'd', owner: 'dark', type: 'cabeza', row: 0, col: 0, w: 1, h: 1, z: 1 }], first: 'light' });
    const lit = [...reachOf([...m.moves('l'), ...walksOf(m, 'l')]).values()], ring = (n: number) => lit.filter((s) => s.steps === n);
    expect([1, 2, 3].map((n) => ring(n).length)).toEqual([8, 16, 24]);
    for (const s of lit) expect(Math.max(Math.abs(s.row - 5), Math.abs(s.col - 5))).toBe(s.steps);
    expect(lightOf(2) / lightOf(1)).toBeCloseTo(lightOf(3) / lightOf(2)); expect(lightOf(2)).toBeLessThan(lightOf(1));
  });
});
