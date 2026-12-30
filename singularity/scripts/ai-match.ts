/**
 * Whole games between two opponents, each with the thinking time its level really has:
 *   node --import ./scripts/engines.mjs scripts/ai-match.ts medium-new medium-old 40 [--out=games.jsonl] [--workers=1] [--from=0]
 * An opponent is easy, medium or hard, and new (src/ai) or old (../engine); medium-new@0.25 has a quarter
 * of the time. Games come in pairs from
 * one opening, colours swapped; every fourth pair has the standard opening, the others a shuffled one.
 * Each game is appended to the file as a line of JSON, and games already there are not played again.
 * `report` instead of two opponents adds up what the file holds.
 */
import { fork } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { fileURLToPath } from 'node:url';
import type { Level } from '../src/ai/levels';
import { LEVELS } from '../src/ai/levels';
import { think } from '../src/ai/search';
import { keyFromName } from '../src/core/directions';
import type { Player } from '../src/core/types';
import { CLASSIC_RULES } from '../src/core/types';
import { Match } from '../src/game/match';
import { CLASSIC_ROSTER, classicOpening, shuffledOpening } from '../src/game/setup';
import { original, rng, useRules } from '../tests/support/original';

/** Turns by both sides together before a game counts as a draw. */
const LONGEST = 120;

interface Tally { turns: number; ms: number; slowest: number; depth: number }
interface Game {
  pair: string; game: number; dark: string; light: string;
  winner: string | null; reason: string; turns: number;
  tally: Record<string, Tally>; load: number;
}
type Side = [level: Level, engine: 'new' | 'old', time: number];

function sideOf(name: string): Side {
  const [who, time = '1'] = name.split('@'), [level, engine] = who!.split('-') as [Level, 'new' | 'old'];
  if (!(level in LEVELS) || (engine !== 'new' && engine !== 'old')) throw new Error(`${name}: want easy, medium or hard, then -new or -old`);
  return [level, engine, Number(time)];
}

/** A level's settings with every time in them cut to the same fraction. */
const hurried = <T extends object>(config: T, time: number): T =>
  Object.fromEntries(Object.entries(config).map(([k, v]) => [k, /Ms$/.test(k) ? v * time : v])) as T;

/** One side's turn, chosen by its engine from exactly the same facts. */
async function choose([level, engine, time]: Side, match: Match, random: () => number): Promise<{ steps: { id: string; key: number }[]; depth: number }> {
  const { rules, pieces, player } = match, habits = match.habits(player);
  if (engine === 'new') {
    const reply = think({ rules, pieces, player, config: hurried(LEVELS[level], time), gameTurn: match.turns.length, ...habits }, undefined, random);
    return { steps: reply.steps ?? [], depth: reply.depth };
  }
  useRules(rules);
  const places = Object.fromEntries(Object.entries(habits.recentPlaces).map(([id, was]) => [id, was.map((p) => original['ai'].placeKey(p))]));
  const chance = Math.random;
  Math.random = random;
  try {
    const turn = await original['ai'].findBestAiTurn(pieces, player, hurried(original['ai'].AI_DIFFICULTY[level], time), habits.cabezaStreak, habits.turnIndex, habits.pieceStreaks, places);
    const steps = turn?.steps ?? turn?.dirs.map((dir: string) => ({ pieceId: turn.pieceId, dir })) ?? [];
    return { steps: steps.map((s: { pieceId: string; dir: string }) => ({ id: s.pieceId, key: keyFromName(s.dir) })), depth: original['ai'].lastSearchInfo.depth };
  } finally { Math.random = chance; }
}

async function playGame(a: string, b: string, game: number): Promise<Game> {
  const pair = game >> 1, rules = CLASSIC_RULES, dice = rng(7919 * pair + 17), dark = game & 1 ? b : a, light = game & 1 ? a : b;
  const pieces = pair % 4 ? shuffledOpening(rules, CLASSIC_ROSTER, { random: dice }) : classicOpening(rules.rows, rules.cols);
  const match = new Match({ rules, pieces, first: 'dark' }), random = rng(104729 * game + 5);
  const names: Record<Player, string> = { dark, light }, load = loadavg()[0]!;
  const tally: Record<string, Tally> = { [dark]: { turns: 0, ms: 0, slowest: 0, depth: 0 }, [light]: { turns: 0, ms: 0, slowest: 0, depth: 0 } };
  while (match.playing && match.turns.length < LONGEST) {
    if (match.pass()) continue;
    const name = names[match.player], t = tally[name]!, from = performance.now();
    let { steps, depth } = await choose(sideOf(name), match, random);
    // Both engines answer nothing if the machine stalls past the whole time limit before they begin: ask again.
    if (!steps.length) ({ steps, depth } = await choose(sideOf(name), match, random));
    const ms = performance.now() - from;
    t.turns++; t.ms += ms; t.depth += depth;
    t.slowest = Math.max(t.slowest, ms);
    for (const { id, key } of steps) if (!match.play(id, key, { refund: false })) throw new Error(`${name} made an illegal move in game ${game}`);
    if (match.playing && !match.endTurn('spent')) throw new Error(`${name} did not move in game ${game}`);
  }
  const { status } = match;
  return {
    pair: `${a} ${b}`, game, dark, light, winner: status.kind === 'won' ? names[status.winner] : null,
    reason: status.kind === 'won' ? status.reason : status.kind === 'stuck' ? 'stuck' : 'too long', turns: match.turns.length, tally, load,
  };
}

const gamesIn = (file: string): Game[] =>
  existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as Game) : [];

/** How sure the result makes us that the first is the better one: how rarely even players do as well, draws left out. */
function chanceOf(wins: number, losses: number): number {
  const n = wins + losses;
  let p = 0, choose = 1;
  for (let k = n; k >= wins; k--) { p += choose; choose = (choose * k) / (n - k + 1); }
  return p / 2 ** n;
}

function report(file: string): void {
  const all = gamesIn(file);
  for (const pair of new Set(all.map((g) => g.pair))) {
    const games = all.filter((g) => g.pair === pair), names = pair.split(' ');
    const won = (name: string, as?: 'dark' | 'light') => games.filter((g) => g.winner === name && (!as || g[as] === name)).length;
    const mean = (name: string, of: 'ms' | 'depth') => games.reduce((n, g) => n + g.tally[name]![of], 0) / games.reduce((n, g) => n + g.tally[name]!.turns, 0);
    const [a, b] = names as [string, string], draws = games.filter((g) => !g.winner).length;
    console.log(`${a} against ${b}: ${games.length} games, ${won(a)} won, ${won(b)} lost, ${draws} drawn; even players do as well ${(100 * chanceOf(won(a), won(b))).toFixed(2)}% of the time`);
    console.log(`  goal ${games.filter((g) => g.reason === 'goal').length}, crush ${games.filter((g) => g.reason === 'crush').length}; ${(games.reduce((n, g) => n + g.turns, 0) / games.length).toFixed(1)} turns a game; load ${(games.reduce((n, g) => n + g.load, 0) / games.length).toFixed(1)}`);
    for (const name of names) console.log(`  ${name}: ${won(name, 'dark')} won as Dark, ${won(name, 'light')} as Light; ${mean(name, 'ms').toFixed(0)} ms a turn, slowest ${Math.max(...games.map((g) => g.tally[name]!.slowest)).toFixed(0)}; depth ${mean(name, 'depth').toFixed(2)}`);
  }
}

const words = process.argv.slice(2).filter((w) => !w.startsWith('--'));
const flag = (name: string, or: string) => process.argv.find((w) => w.startsWith(`--${name}=`))?.slice(name.length + 3) ?? or;
const [a = '', b = '', count = '2'] = words, out = flag('out', 'games.jsonl');

if (process.send) {
  process.on('message', (game: number) => {
    playGame(a, b, game).then((g) => process.send!(g), (e: unknown) => { console.error(e); process.exit(1); });
  });
} else if (a === 'report') report(out);
else {
  sideOf(a); sideOf(b);
  const done = new Set(gamesIn(out).filter((g) => g.pair === `${a} ${b}`).map((g) => g.game)), from = Number(flag('from', '0'));
  const todo = Array.from({ length: Number(count) }, (_, k) => from + k).filter((g) => !done.has(g));
  for (let w = 0; w < Math.min(Number(flag('workers', '1')), todo.length); w++) {
    const worker = fork(fileURLToPath(import.meta.url), [a, b]);
    const next = () => { const g = todo.shift(); if (g === undefined) worker.disconnect(); else worker.send(g); };
    worker.on('message', (m) => {
      const g = m as Game;
      appendFileSync(out, `${JSON.stringify(g)}\n`);
      console.log(`game ${g.game}: ${g.winner ?? 'nobody'} (${g.reason}), ${g.turns} turns`);
      next();
    });
    worker.on('exit', (code) => { if (code) process.exitCode = code; });
    next();
  }
}
