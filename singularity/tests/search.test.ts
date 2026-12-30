import { describe, expect, it } from 'vitest';
import { WIN } from '../src/ai/evaluate';
import { keyName } from '../src/core/directions';
import { NO_LAWS, type Piece, type Player, type Ruleset } from '../src/core/types';
import { Match } from '../src/game/match';
import type { Level } from '../src/ai/levels';
import { LEVELS } from '../src/ai/levels';
import { think } from '../src/ai/search';
import { original, overlooking, randomWalk, rng, scenario } from './support/original';

const SHARD = Number(process.env['SHARD'] ?? 0);
const LONG = 1e7;

/** Both engines get all the time they want and the same dice, so any difference is a difference in judgement. */
async function compare(seed: number, level: Level, maxDepth: number, plies: number, classic?: boolean): Promise<[number, number]> {
  const s = scenario(seed, { ...(classic === undefined ? {} : { classic }), maxSize: 10 });
  let n = 0, k = 0;
  const ms = [0, 0];
  for (const pieces of randomWalk(s, plies)) {
    if (k++ % 4 !== seed % 4) continue;
    for (const player of ['dark', 'light'] as const) {
      const rand = rng(seed * 7 + n), streaks = Object.fromEntries(pieces.map((p) => [p.id, Math.floor(rand() * 3)]));
      const recent = Object.fromEntries(pieces.map((p) => [p.id, [{ ...p, row: p.row + Math.floor(rand() * 3) - 1 }]]));
      const recentKeys = Object.fromEntries(Object.entries(recent).map(([id, l]) => [id, l.map((p) => original.ai.placeKey(p))]));
      const c = LEVELS[level], turnIndex = n % 12;
      const conf = { ...original.ai.AI_DIFFICULTY[level], maxDepth, timeBudgetMs: LONG };
      const realRandom = Math.random;
      Math.random = rng(seed + n);
      const t0 = performance.now();
      const theirs = await original.ai.findBestAiTurn(pieces, player, conf, n % 3, turnIndex, streaks, recentKeys);
      const t1 = performance.now();
      Math.random = realRandom;
      const ours = overlooking(s.rules, () => think({
        rules: s.rules, pieces, player, config: { ...c, maxDepth, timeMs: LONG }, turnIndex, gameTurn: 5,
        cabezaStreak: n % 3, pieceStreaks: streaks, recentPlaces: recent,
      }, undefined, rng(seed + n)));
      ms[0]! += t1 - t0; ms[1]! += performance.now() - t1;
      const a = theirs && (theirs.steps ? theirs.steps.map((q: any) => `${q.pieceId}:${q.dir}`) : theirs.dirs.map((d: string) => `${theirs.pieceId}:${d}`)).join(' ');
      const b = ours.steps && ours.steps.map((q) => `${q.id}:${keyName(q.key)}`).join(' ');
      expect(b, `seed ${seed} ${level} depth ${maxDepth} ply ${k} ${player} ${JSON.stringify(s.rules)}`).toBe(a);
      n++;
    }
  }
  return [ms[0]!, ms[1]!];
}

describe('the AI decides what the original decided', () => {
  const run = (name: string, seeds: number[], level: Level, depth: number, plies: number, classic?: boolean) =>
    it(`${name}: ${level}, ${depth} deep`, async () => {
      const total = [0, 0];
      for (const seed of seeds) { const [a, b] = await compare(seed + SHARD * 1000, level, depth, plies, classic); total[0]! += a; total[1]! += b; }
      console.log(`${name} ${level} depth ${depth}: original ${total[0]!.toFixed(0)} ms, ours ${total[1]!.toFixed(0)} ms (${(total[0]! / total[1]!).toFixed(1)}x)`);
    }, 170_000);
  const range = (from: number, n: number) => Array.from({ length: n }, (_, k) => from + k);

  run('classic', range(1, 4), 'easy', 2, 16, true);
  run('classic', range(1, 4), 'medium', 4, 16, true);
  run('classic', range(5, 3), 'hard', 4, 16, true);
  run('any rules', range(100, 12), 'easy', 1, 12);
  run('any rules', range(120, 5), 'medium', 1, 10);
  run('any rules', range(140, 4), 'hard', 1, 8);
  run('any rules', range(160, 3), 'medium', 2, 6);
});

it('knows that a side with no legal move has lost: it shuts the other in', () => {
  // The dark Cabeza's corner has one way out, (1, 1), which the block can reach this turn.
  const rules: Ruleset = { rows: 10, cols: 10, laws: { ...NO_LAWS }, blackHoles: [], missing: [{ row: 0, col: 1 }, { row: 1, col: 0 }] };
  const one = (id: string, type: Piece['type'], owner: Player, row: number, col: number): Piece => ({ id, type, owner, row, col, w: 1, h: 1, z: 1 });
  const pieces = [one('d', 'cabeza', 'dark', 0, 0), one('l', 'cabeza', 'light', 9, 9), one('t', 'turrito', 'light', 3, 1)];
  const reply = think({ rules, pieces, player: 'light', config: { ...LEVELS.medium, timeMs: 1e6 }, turnIndex: 20, gameTurn: 20, cabezaStreak: 0, pieceStreaks: {}, recentPlaces: {} });
  expect(reply.score).toBeGreaterThanOrEqual(WIN);
  const m = new Match({ rules, pieces, first: 'light' });
  for (const s of reply.steps!) m.play(s.id, s.key);
  m.endTurn('spent');
  expect(m.status).toEqual({ kind: 'won', winner: 'light', reason: 'blocked' });
});
