/** Walks: one tap, several steps. What is offered must be what the match itself would allow, all of it and nothing else. */
import { describe, expect, it } from 'vitest';
import { N, E, S } from '../src/core/directions';
import { goalRow, makeLaws, type Laws, type Piece, type Player, type Ruleset } from '../src/core/types';
import { applyMove, Match, sameBoard, type Move } from '../src/game/match';
import { loadMatch, saveMatch } from '../src/game/record';
import { walksOf } from '../src/game/walks';
import { rng, scenario } from './support/original';

const rules = (laws: Partial<Laws> = {}, more: Partial<Ruleset> = {}): Ruleset => ({ rows: 10, cols: 10, laws: makeLaws(laws), blackHoles: [], missing: [], ...more });
const at = (type: Piece['type'], owner: Player, row: number, col: number, more: Partial<Piece> = {}): Piece => ({ id: `${owner}-${type}`, type, owner, row, col, w: 1, h: 1, z: 1, ...more });
const far = at('cabeza', 'dark', 0, 9), place = (p: Piece) => `${p.row},${p.col},${p.w},${p.h}`;
const start = (r: Ruleset, pieces: Piece[]) => new Match({ rules: r, pieces, first: 'light' });
const to = (m: Match, id: string, row: number, col: number) => walksOf(m, id).find((w) => w.to.row === row && w.to.col === col);

describe('walks', () => {
  it('take a Cabeza two squares to the right by the straight way, and everywhere two steps go', () => {
    const m = start(rules(), [at('cabeza', 'light', 6, 4), far]);
    expect(to(m, 'light-cabeza', 6, 6)!.by.map((s) => s.key)).toEqual([E, E]);
    expect(to(m, 'light-cabeza', 4, 4)!.by.map((s) => s.key)).toEqual([N, N]);
    // The ring round the nearest eight squares.
    expect(walksOf(m, 'light-cabeza')).toHaveLength(16);
    expect(to(m, 'light-cabeza', 6, 5)).toBeUndefined();
  });
  it('go round what is in the way, and nowhere there is no way', () => {
    const m = start(rules(), [at('cabeza', 'light', 6, 4), at('turrito', 'dark', 6, 5), far]);
    expect(to(m, 'light-cabeza', 6, 6)!.by.map((s) => [s.to.row, s.to.col])).toEqual([[5, 5], [6, 6]]);
    expect(to(start(rules(), [at('cabeza', 'light', 6, 4), ...[5, 6, 7].map((row) => at('turrito', 'dark', row, 5, { id: `d${row}` })), far]), 'light-cabeza', 6, 6)).toBeUndefined();
  });
  it('have no more in them than the turn has left', () => {
    const m = start(rules({ threeActions: true }), [at('cabeza', 'light', 6, 4), far]);
    expect(to(m, 'light-cabeza', 6, 7)?.cost).toBe(3);
    m.play('light-cabeza', S);
    expect(to(m, 'light-cabeza', 7, 6)?.cost).toBe(2);
    expect(to(m, 'light-cabeza', 7, 7)).toBeUndefined();
    m.play('light-cabeza', S);
    expect(walksOf(m, 'light-cabeza'), 'one action left: nothing but single steps').toEqual([]);
  });
  it('end with a crush or on the far row, but never go through one', () => {
    const m = start(rules(), [at('cabeza', 'light', 9, 0), at('turrito', 'light', 5, 3), at('cabeza', 'dark', 5, 5)]);
    expect(to(m, 'light-turrito', 5, 5)).toMatchObject({ crushes: 'dark-cabeza' });
    const home = start(rules({ threeActions: true }), [at('cabeza', 'light', 1, 4), far]);
    for (const w of walksOf(home, 'light-cabeza')) expect(w.by.slice(0, -1).every((s) => s.to.row > 0)).toBe(true);
  });

  it('are exactly what the match allows, in random games under random rules', () => {
    let walks = 0, ms = 0, asked = 0, slowest = 0;
    for (let seed = 500; seed < 590; seed++) {
      const s = scenario(seed, { maxSize: 9 }), rand = rng(seed), m = new Match({ rules: s.rules, pieces: s.pieces, first: 'light' });
      for (let k = 0; k < 14 && m.playing; k++) {
        const all = m.pieces.flatMap((p) => m.moves(p.id)), id = all[Math.floor(rand() * all.length)]?.id;
        if (!id) { if (!m.endTurn('spent')) break; continue; }
        const t0 = performance.now(), found = walksOf(m, id), took = performance.now() - t0;
        ms += took; asked++; slowest = Math.max(slowest, took);
        const near = new Set([place(m.piece(id)!), ...m.moves(id).map((x) => place(x.to))]), goal = goalRow(m.rules, m.player);
        expect(new Set(found.map((w) => w.key)).size).toBe(found.length);
        for (const w of found) {
          const game = loadMatch(saveMatch(m))!;
          w.by.forEach((step, i) => {
            const played = game.play(id, step.key);
            expect(played, `seed ${seed}: a step the match allows`).toBeTruthy();
            if (i < w.by.length - 1) expect([played!.turnOver && !game.canContinue, game.playing, step.pushes.length, step.crushes]).toEqual([false, true, 0, null]);
          });
          expect(place(game.pieces.find((p) => p.id === id)!)).toBe(place(w.to));
          expect(near.has(place(w.to))).toBe(false);
          walks++;
        }
        // And nothing is missing: every place that the match itself gets to by quiet steps.
        const reach = new Set<string>(), seen = new Set<string>();
        const go = (steps: Move[]) => {
          const game = loadMatch(saveMatch(m))!;
          for (const x of steps) if (game.play(id, x.key)!.refunded) return;
          const key = `${steps.length}|${JSON.stringify(game.piece(id))}|${game.left}`;
          if (seen.has(key)) return;
          seen.add(key);
          for (const x of game.moves(id)) {
            const back = !x.crushes && !x.pushes.length && game.steps.some((s) => sameBoard(s.before, applyMove(game.pieces, x)));
            if (steps.length && !back) reach.add(place(x.to));
            const last = x.crushes || x.pushes.length || x.teleports || (x.to.type === 'cabeza' && x.to.row === goal);
            if (!last && steps.length + 1 < game.budget) go([...steps, x]);
          }
        };
        if (seed % 3 === 0 && k < 6) { go([]); expect(new Set([...found.map((w) => place(w.to))]), `seed ${seed}, step ${k}`).toEqual(new Set([...reach].filter((x) => !near.has(x)))); }
        const pick = all[Math.floor(rand() * all.length)]!;
        if (m.play(pick.id, pick.key)!.turnOver && m.playing) m.endTurn('spent');
      }
    }
    expect(walks).toBeGreaterThan(2000);
    console.log(`walks ${walks}, mean ${(ms / asked).toFixed(2)} ms, slowest ${slowest.toFixed(1)} ms`);
  }, 60_000);
});
