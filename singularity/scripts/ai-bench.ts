/**
 * The old and the new opponent on the same fixed positions, first with each level's real
 * thinking time, then with all the time they want to one fixed depth:
 *   node --import ./scripts/engines.mjs scripts/ai-bench.ts [--rules=classic,rich] [--levels=easy,medium,hard] [--positions=8]
 * Prints Markdown tables. "Positions scored" are calls to the evaluation; the new one also
 * remembers scores, and those it looks up again are not counted.
 */
import { loadavg } from 'node:os';
import type { Level, LevelConfig } from '../src/ai/levels';
import { LEVELS } from '../src/ai/levels';
import { think } from '../src/ai/search';
import type { Piece, Ruleset } from '../src/core/types';
import { CLASSIC_RULES, makeLaws } from '../src/core/types';
import { classicOpening, shuffledOpening } from '../src/game/setup';
import { original, randomWalk, rng, useRules } from '../tests/support/original';

interface Result { depth: number; scored: number; ms: number }

const RICH: Ruleset = {
  ...CLASSIC_RULES, laws: makeLaws({ threeActions: true, splitMovement: true, slide: true, cantileverPivot: true, shoving: true }),
};
const RICH_ROSTER = (['rayo', 'block2x3', 'chato', 'turrito', 'cabeza', 'block1x3'] as const).map((type) => ({ type, count: 1 }));

/** One position from each of several games played at random, later in each. */
function positions(name: string, count: number): { rules: Ruleset; pieces: Piece[] }[] {
  const rules = name === 'classic' ? CLASSIC_RULES : RICH;
  return Array.from({ length: count }, (_, k) => {
    const pieces = name === 'classic' ? classicOpening(10, 10) : shuffledOpening(rules, RICH_ROSTER, { random: rng(k + 1) });
    let at = pieces, n = 0;
    useRules(rules);
    for (at of randomWalk({ rules, pieces, seed: k + 1 }, 40)) if (n++ === 4 * k) break;
    return { rules, pieces: at };
  });
}

async function old(rules: Ruleset, pieces: Piece[], level: Level, seed: number, limits: { maxDepth?: number; timeBudgetMs?: number } = {}): Promise<Result> {
  const { ai } = original, tally = globalThis as unknown as { scoredByOriginal: number }, chance = Math.random;
  useRules(rules);
  tally.scoredByOriginal = 0;
  Math.random = rng(seed);
  const from = performance.now();
  await ai.findBestAiTurn(pieces, 'dark', { ...ai.AI_DIFFICULTY[level], ...limits }, 0, 10, {}, {});
  const ms = performance.now() - from;
  Math.random = chance;
  return { depth: ai.lastSearchInfo.depth, scored: tally.scoredByOriginal, ms };
}

const now = (rules: Ruleset, pieces: Piece[], level: Level, seed: number, limits: Partial<LevelConfig> = {}): Result =>
  think({ rules, pieces, player: 'dark', config: { ...LEVELS[level], ...limits }, turnIndex: 10, gameTurn: 10, cabezaStreak: 0, pieceStreaks: {}, recentPlaces: {} }, undefined, rng(seed));

const flag = (name: string, or: string) => process.argv.find((w) => w.startsWith(`--${name}=`))?.slice(name.length + 3) ?? or;
const mean = (all: readonly Result[], of: (r: Result) => number) => all.reduce((n, r) => n + of(r), 0) / all.length;
const speed = (all: readonly Result[]) => (1000 * mean(all, (r) => r.scored)) / mean(all, (r) => r.ms);
const show = (n: number) => Math.round(n).toLocaleString('en');

const levels = flag('levels', 'easy,medium,hard').split(',') as Level[], count = Number(flag('positions', '8'));
const free = { easy: 2, medium: 4, hard: 4 }, warm = positions('classic', 1)[0]!;
for (let k = 0; k < 3; k++) { await old(warm.rules, warm.pieces, 'medium', k); now(warm.rules, warm.pieces, 'medium', k); }

console.log(`Load ${loadavg()[0]!.toFixed(1)}, ${count} positions each\n`);
for (const name of flag('rules', 'classic,rich').split(',')) {
  const boards = positions(name, count);
  console.log(`| ${name}, real time | engine | turns ahead | positions scored | per second | answer after, ms | slowest |\n|---|---|--:|--:|--:|--:|--:|`);
  for (const level of levels) {
    const was: Result[] = [], is: Result[] = [];
    for (const [k, b] of boards.entries()) { was.push(await old(b.rules, b.pieces, level, k)); is.push(now(b.rules, b.pieces, level, k)); }
    for (const [engine, all] of [['old', was], ['new', is]] as const) {
      console.log(`| ${level} | ${engine} | ${mean(all, (r) => r.depth).toFixed(1)} | ${show(mean(all, (r) => r.scored))} | ${show(speed(all))} | ${show(mean(all, (r) => r.ms))} | ${show(Math.max(...all.map((r) => r.ms)))} |`);
    }
  }
  console.log(`\n| ${name}, no clock | turns ahead | old, ms | new, ms | times faster |\n|---|--:|--:|--:|--:|`);
  for (const level of levels) {
    const maxDepth = name === 'classic' ? free[level] : 1, was: Result[] = [], is: Result[] = [];
    for (const [k, b] of boards.entries()) {
      was.push(await old(b.rules, b.pieces, level, k, { maxDepth, timeBudgetMs: 1e7 }));
      is.push(now(b.rules, b.pieces, level, k, { maxDepth, timeMs: 1e7 }));
    }
    const a = mean(was, (r) => r.ms), b = mean(is, (r) => r.ms);
    console.log(`| ${level} | ${maxDepth} | ${show(a)} | ${show(b)} | ${(a / b).toFixed(1)} |`);
  }
  console.log(`\nLoad ${loadavg()[0]!.toFixed(1)}\n`);
}
