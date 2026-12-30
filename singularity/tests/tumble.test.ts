/** The drawings in How to play: a roll must look like a roll and a slide like a slide. */
import { expect, it } from 'vitest';
import { isPivot, isSlide } from '../src/core/directions';
import { parseVox } from '../src/core/poses';
import type { Piece } from '../src/core/types';
import { Match } from '../src/game/match';
import { courseOf, type Point } from '../src/ui/tumble';
import { rng, scenario } from './support/original';

const cubes = (p: Piece): Point[] => (p.vox ? parseVox(p.vox).map(([x, y, z]): Point => [x, y, z]) : Array.from({ length: p.w * p.h * p.z }, (_, i): Point => [i % p.w, Math.floor(i / p.w) % p.h, Math.floor(i / (p.w * p.h))])).map(([x, y, z]) => [p.col + x + 0.5, p.row + y + 0.5, z + 0.5]);
const set = (l: Point[]) => l.map((p) => p.map((v) => (Math.round(v * 1000) / 1000 + 0).toFixed(3)).join()).sort();
const corners = (l: Point[]) => l.flatMap(([x, y, z]) => [-0.5, 0.5].flatMap((a) => [-0.5, 0.5].flatMap((b) => [-0.5, 0.5].map((c): Point => [x + a, y + b, z + c]))));

it('every kind of move starts where the piece stands, ends where the rules put it, and goes there its own way', () => {
  const seen = { roll: 0, slide: 0, pivot: 0, step: 0, hole: 0 };
  for (let seed = 1; seed < 160; seed++) {
    const s = scenario(seed, { maxSize: 9 }), rand = rng(seed), m = new Match({ rules: s.rules, pieces: s.pieces, first: 'light' });
    for (let k = 0; k < 10 && m.playing; k++) {
      const all = m.pieces.flatMap((p) => m.moves(p.id));
      if (!all.length) break;
      for (const x of all) {
        const from = cubes(x.from), go = (t: number) => from.map((p) => courseOf(x, t)(...p)), lowest = (t: number) => Math.min(...corners(from).map((p) => courseOf(x, t)(...p)[2])), highest = (t: number) => Math.max(...corners(from).map((p) => courseOf(x, t)(...p)[2]));
        expect(set(go(0))).toEqual(set(from));
        expect(set(go(1)), `seed ${seed}, ${x.id} by ${x.key}`).toEqual(set(cubes(x.to)));
        if (x.teleports) { seen.hole++; continue; }
        // Never through the board and never off it.
        if (!x.from.vox) for (const t of [0.25, 0.5, 0.75]) expect(lowest(t)).toBeCloseTo(0);
        if (isPivot(x.key)) seen.pivot++;
        else if (isSlide(x.key) || x.from.type === 'cabeza') { seen[isSlide(x.key) ? 'slide' : 'step']++; expect(highest(0.5)).toBeCloseTo(x.from.z); }
        else { seen.roll++; if (!x.from.vox) expect(highest(0.5), 'stands on its edge halfway').toBeCloseTo((x.from.z + (x.from.col === x.to.col ? x.from.h : x.from.w)) * Math.SQRT1_2); }
      }
      const pick = all[Math.floor(rand() * all.length)]!;
      if (m.play(pick.id, pick.key)!.turnOver && m.playing) m.endTurn('spent');
    }
  }
  for (const [kind, n] of Object.entries(seen)) expect(n, kind).toBeGreaterThan(20);
});
