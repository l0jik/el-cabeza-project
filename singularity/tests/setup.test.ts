import { describe, expect, it } from 'vitest';
// @ts-expect-error untyped original source
import * as placement from '../../engine/placement.js';
import { PIECE_TYPES } from '../src/core/pieces';
import { parseVox, voxKey } from '../src/core/poses';
import type { Laws, Piece, PieceType, Player, Ruleset, Square } from '../src/core/types';
import { makeLaws } from '../src/core/types';
import * as setout from '../src/game/setout';
import type { SetOut } from '../src/game/setout';
import * as setup from '../src/game/setup';
import { original, rng, useRules } from './support/original';

/** The 1×4 came after the original. */
const KNOWN = PIECE_TYPES.filter((t) => t !== 'block1x4');

type Rand = () => number;
const int = (rand: Rand, n: number) => Math.floor(rand() * n);
const pick = <T>(rand: Rand, list: readonly T[]): T => list[int(rand, list.length)]!;

/** Runs the original with its global dice loaded, and says where the dice stand afterwards. */
function withDice<T>(seed: number, run: () => T): { result: T; next: number } {
  const real = Math.random, dice = rng(seed);
  Math.random = dice;
  try { return { result: run(), next: dice() }; } finally { Math.random = real; }
}
function ownDice<T>(seed: number, run: (random: Rand) => T): { result: T; next: number } {
  const dice = rng(seed);
  return { result: run(dice), next: dice() };
}

/** The original lists one Cruce pose's cubes in an order of its own; the shape is the same. */
const tidy = <T extends { vox?: string }>(list: T[]): T[] => list.map((p) => (p.vox ? { ...p, vox: voxKey(parseVox(p.vox)) } : p));

const LAW_NAMES = Object.keys(makeLaws({})) as (keyof Laws)[];
const randomLaws = (rand: Rand): Laws => makeLaws(Object.fromEntries(LAW_NAMES.map((k) => [k, rand() < 0.4])));

function randomRules(rand: Rand, smallest = 6): Ruleset {
  const size = () => smallest + int(rand, 15 - smallest);
  return { rows: size(), cols: size(), laws: rand() < 0.2 ? makeLaws({}) : randomLaws(rand), blackHoles: [], missing: [] };
}

/** A short board and long turns, where a first-turn win is hard to rule out. */
const cramped = (r: Ruleset): Ruleset => ({ ...r, rows: 6, cols: 6 + (r.cols % 3), laws: makeLaws({ ...r.laws, threeActions: true }) });

function randomRoster(rand: Rand, most: number): setup.RosterEntry[] {
  const kinds = new Map<PieceType, number>([['cabeza', 1 + +(rand() < 0.3)]]);
  for (let n = int(rand, most + 1); n > 0; n--) { const t = pick(rand, KNOWN.slice(1)); kinds.set(t, (kinds.get(t) ?? 0) + 1); }
  return [...kinds].map(([type, count]) => ({ type, count }));
}

const randomSquares = (rand: Rand, r: Ruleset, n: number): Square[] =>
  Array.from({ length: n }, () => ({ row: int(rand, r.rows), col: int(rand, r.cols) }));

const isMirrored = (pieces: readonly Piece[], r: Ruleset) =>
  pieces.every((p) => { const m = setup.mirrorPiece(p, r.rows, r.cols); return pieces.some((q) => JSON.stringify(sorted(q)) === JSON.stringify(sorted(m))); });
const sorted = (o: object) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)));

describe('openings', () => {
  it('sets out the standard pieces as the original does, on every board size', () => {
    for (let rows = 6; rows <= 20; rows++) for (let cols = 6; cols <= 20; cols++) {
      expect(setup.classicOpening(rows, cols)).toEqual(original.rules.initialPiecesFor(rows, cols));
    }
  });

  it('shuffles to the same opening from the same dice', () => {
    const seen = { deep: 0, blocked: 0, retried: 0, unsafe: 0, packed: 0, gaveUp: 0 };
    for (let seed = 1; seed <= 500; seed++) {
      const rand = rng(seed * 31), any = randomRules(rand), rules = seed % 4 ? any : cramped(any);
      const roster = rand() < 0.1 ? null : randomRoster(rand, rand() < 0.2 ? 14 : 6);
      const blocked = rand() < 0.4 ? randomSquares(rand, rules, 1 + int(rand, 4)) : [];
      const depth = rand() < 0.5 ? 2 : 1 + int(rand, 7);
      useRules(rules);
      const a = withDice(seed, () => original.anomaly.generateAnomalySetup(roster ?? undefined, blocked, { depth }) as Piece[]);
      let rolls = 0;
      const b = ownDice(seed, (dice) => setup.shuffledOpening(rules, roster, { blocked, depth, random: () => { rolls++; return dice(); } }));
      const note = `seed ${seed} ${JSON.stringify({ rules, roster, blocked, depth })}`;
      expect(b.result, note).toEqual(tidy(a.result));
      expect(b.next, note).toBe(a.next);
      expect(isMirrored(b.result, rules), note).toBe(true);
      const size = b.result.length / 2, asked = roster?.reduce((n, q) => n + q.count, 0) ?? 5;
      const danger = setup.cabezaInDanger(rules, b.result, 'light');
      expect(setup.cabezaInDanger(rules, b.result, 'dark'), note).toBe(danger);
      if (depth > 2) seen.deep++;
      if (blocked.length) seen.blocked++;
      if (rolls > 40 * size) seen.retried++;
      if (danger) seen.unsafe++;
      if (size !== asked) seen.gaveUp++;
      const packed = roster && setup.packHomeBand(roster, rules.cols, [], Math.min(depth, rules.rows >> 1));
      if (packed && !blocked.length && packed.every((p) => b.result.some((q) => q.id.startsWith('dark-') && q.type === p.type && q.row === p.row && q.col === p.col))) seen.packed++;
    }
    console.log('shuffles, of note:', seen);
    for (const [k, n] of Object.entries(seen)) expect(n, k).toBeGreaterThan(0);
  }, 90_000);

  it('packs a tight band the same way, or agrees that it cannot', () => {
    let fits = 0, not = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const rand = rng(seed * 17), cols = 6 + int(rand, 9), depth = 1 + int(rand, 3), roster = randomRoster(rand, 9);
      const blocked = Array.from({ length: int(rand, 5) }, () => int(rand, 6 * cols));
      const packed = original.anomaly.packHomeBand(roster, cols, blocked, depth), theirs = packed && tidy(packed);
      expect(setup.packHomeBand(roster, cols, blocked, depth), `seed ${seed}`).toEqual(theirs);
      if (theirs) fits++; else not++;
    }
    expect(Math.min(fits, not)).toBeGreaterThan(40);
  }, 30_000);

  it('never lets either side win a shuffled game with its first turn, when a safe layout exists', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const rules: Ruleset = { rows: 10, cols: 10, laws: makeLaws({ threeActions: true, splitMovement: seed % 2 === 0 }), blackHoles: [], missing: [] };
      const pieces = setup.shuffledOpening(rules, null, { depth: 4, random: rng(seed) });
      for (const side of ['dark', 'light'] as const) expect(setup.winningMovers(rules, pieces, side), `seed ${seed}`).toBeNull();
    }
  });
});

describe('special squares', () => {
  it('picks the same black holes and missing squares from the same dice', () => {
    let full = 0, short = 0;
    for (let seed = 1; seed <= 600; seed++) {
      const rand = rng(seed * 13), rules = randomRules(rand), { rows, cols } = rules;
      const pieces = setup.classicOpening(rows, cols), count = 1 + int(rand, 5);
      const pairOf = (s: Square): Square[] => [s, setup.mirrorSquare(s, rows, cols)];
      const existing = rand() < 0.4 ? pairOf(randomSquares(rand, rules, 1)[0]!) : [];
      const avoid = rand() < 0.5 ? randomSquares(rand, rules, pick(rand, [3, 60])).flatMap(pairOf) : [];
      const sets = 1 + int(rand, 2);
      const a = withDice(seed, () => [
        original.rules.pickBlackHoleSets(pieces, rows, cols, sets, avoid, existing),
        original.rules.pickMissingSquarePairs(pieces, rows, cols, count, avoid, existing),
      ]);
      const b = ownDice(seed, (random) => [
        setup.pickBlackHoles(pieces, rows, cols, sets, { avoid, existing, random }),
        setup.pickMissing(pieces, rows, cols, count, { avoid, existing, random }),
      ]);
      expect(b, `seed ${seed}`).toEqual(a);
      if (b.result[0]!.length === sets * 2) full++; else short++;
    }
    expect(Math.min(full, short)).toBeGreaterThan(10);
  });

  it('judges squares as the original does', () => {
    const agree = [0, 0];
    for (let seed = 1; seed <= 800; seed++) {
      const rand = rng(seed), rows = 2 + int(rand, 6), cols = 2 + int(rand, 6);
      const missing = Array.from({ length: int(rand, rows * cols) }, () => ({ row: int(rand, rows + 1), col: int(rand, cols + 1) }));
      const open = setup.missingKeepsPath(missing, rows, cols);
      expect(open).toBe(original.rules.missingSquaresKeepPath(missing, rows, cols));
      agree[+open]!++;
      const [a, b] = [{ row: int(rand, 4), col: int(rand, 4) }, { row: int(rand, 4), col: int(rand, 4) }];
      expect(setup.holesTouch(a, b)).toBe(original.rules.holesTouch(a, b));
      expect(setup.blackHoleRowAllowed(a.row, rows)).toBe(original.rules.blackHoleRowAllowed(a.row, rows));
    }
    expect(Math.min(...agree)).toBeGreaterThan(50);
    expect(setup.missingKeepsPath([{ row: 0, col: 0 }], 1, 1)).toBe(false);
  });
});

describe('setting out by hand', () => {
  it('turns every piece through the same poses', () => {
    for (const type of KNOWN) {
      const plain = (l: readonly object[]) => l.map((o) => JSON.stringify(sorted(o)));
      expect(plain(setout.setOutPoses(type)), type).toEqual(plain(placement.setOutPoses(type)));
      expect(setout.canTurn(type)).toBe(placement.turnsWhileSettingOut({ type }));
    }
  });

  it('matches the original over random sequences of actions', () => {
    const seen: Record<string, number> = {};
    const count = (k: string) => { seen[k] = (seen[k] ?? 0) + 1; };
    for (let seed = 1; seed <= 250; seed++) {
      const rand = rng(seed * 101);
      let rules = randomRules(rand);
      const deep = rand() < 0.4;
      const pieces = setup.shuffledOpening(rules, randomRoster(rand, 6), { depth: deep ? 5 : 3, random: rand });
      const unpaired = () => (rand() < 0.4 ? randomSquares(rand, rules, 1 + int(rand, 3)) : []);
      rules = { ...rules, blackHoles: rules.laws.blackHoleSquares ? setup.pickBlackHoles(pieces, rules.rows, rules.cols, 1 + int(rand, 2), { random: rand }) : [], missing: unpaired() };
      useRules(rules);
      const side = pick<Player>(rand, ['dark', 'light']), half = rand() < 0.3;
      let a = placement.startSetOut(pieces, side, half) as SetOut, b = setout.startSetOut(rules, pieces, side, half);
      const first = { a: placement.keep(a), b: setout.keep(rules, b) };
      let saved = first;
      const freeze = JSON.stringify(b), start = b;

      for (let step = 0; step < 40; step++) {
        const where = `seed ${seed} step ${step}`;
        expect(b, where).toEqual(a);
        const ids = [...b.pieces, ...b.bench].map((p) => p.id), id = pick(rand, ids), roll = rand();
        const spots = setout.targets(rules, b, id);
        expect(spots, where).toEqual(placement.targets(a, id));
        let nextA: SetOut | null, nextB: SetOut | null, action: string;
        if (roll < 0.5) {
          const s = spots.length && rand() < 0.9 ? pick(rand, spots) : randomSquares(rand, rules, 1)[0]!;
          action = 'place';
          [nextA, nextB] = [placement.place(a, id, s.row, s.col), setout.place(rules, b, id, s.row, s.col)];
        } else if (roll < 0.75) {
          action = 'turn';
          [nextA, nextB] = [placement.turn(a, id), setout.turn(rules, b, id)];
        } else if (roll < 0.87) {
          action = 'putBack';
          const back = b.bench.length ? pick(rand, b.bench).id : id;
          [nextA, nextB] = [placement.putBack(a, back), setout.putBack(rules, b, back)];
        } else if (roll < 0.93) {
          action = 'half';
          const h = rand() < 0.5;
          [nextA, nextB] = [placement.setHalf(a, h), setout.setHalf(rules, b, h)];
        } else if (roll < 0.96) {
          action = 'keep';
          saved = { a: placement.keep(a), b: setout.keep(rules, b) };
          expect(saved.b, where).toEqual(saved.a);
          [nextA, nextB] = [null, null];
        } else {
          action = 'restore';
          expect(setout.canRestore(rules, b, saved.b)).toBe(placement.canRestore(saved.a, a));
          [nextA, nextB] = [placement.restore(saved.a, a), setout.restore(rules, b, saved.b)];
        }
        expect(nextB, `${where} ${action} ${id}`).toEqual(nextA);
        if (!nextB) { count(`${action} refused`); continue; }
        count(action);
        if (nextB.bench.length > b.bench.length) count('benched');
        const stood = b.pieces.filter((p) => p.owner === side && p.id !== id);
        if (action === 'place' && stood.some((p) => nextB.pieces.some((q) => q.id === p.id && (q.row !== p.row || q.col !== p.col)))) count('swapped');
        a = nextA!;
        b = nextB;
      }
      expect(JSON.stringify(start), 'a set-out never changes').toBe(freeze);
    }
    console.log('set-out actions:', seen);
    for (const k of ['place', 'place refused', 'turn', 'turn refused', 'putBack', 'putBack refused', 'half', 'restore', 'restore refused', 'benched', 'swapped']) {
      expect(seen[k] ?? 0, k).toBeGreaterThan(20);
    }
  }, 60_000);

  it('takes nothing from storage that is not a possible arrangement', () => {
    const rules: Ruleset = { rows: 10, cols: 10, laws: makeLaws({}), blackHoles: [], missing: [] };
    const roster = [{ type: 'cabeza' as const, count: 1 }, { type: 'codo' as const, count: 1 }];
    const so = setout.startSetOut(rules, setup.shuffledOpening(rules, roster, { random: rng(4) }), 'light');
    const saved = setout.keep(rules, so), codo = saved.pieces.findIndex((p) => p.type === 'codo');
    expect(setout.restore(rules, so, JSON.parse(JSON.stringify(saved)))).not.toBeNull();
    const bad = (at: object) => ({ ...saved, pieces: saved.pieces.map((p, i) => (i === codo ? { ...p, ...at } : p)) }) as setout.SavedSetOut;
    for (const at of [{ z: 5 }, { z: 1e9 }, { w: 1, h: 1, z: 1, vox: undefined }, { vox: '0,0,0' }, { vox: 'x' }, { vox: 7 }, { row: '0' }, { col: 0.5 }, { type: 'constructor' }]) {
      expect(setout.canRestore(rules, so, bad(at)), JSON.stringify(at)).toBe(false);
      expect(setout.restore(rules, so, bad(at))).toBeNull();
    }
    for (const junk of [null, undefined, {}, { ...saved, pieces: [null, 3] }, { ...saved, pieces: [] }]) expect(setout.restore(rules, so, junk as never)).toBeNull();
  });

  it('refuses to begin for the same reasons, and points at the same pieces', () => {
    const seen: Record<string, number> = {};
    for (let seed = 1; seed <= 1500; seed++) {
      const rand = rng(seed * 77);
      let rules = randomRules(rand);
      if (seed % 4) rules = cramped(rules);
      if (seed % 4 > 1) rules = { ...rules, laws: makeLaws({ ...rules.laws, splitMovement: true }) };
      const roster = randomRoster(rand, 5);
      const depth = pick(rand, [2, 3, 7, 7]);
      // Straight from the packer or scattered by hand, so that unsafe layouts turn up often.
      const pieces = setup.shuffledOpening({ ...rules, laws: makeLaws({}) }, roster, { depth, random: rand });
      if (rules.laws.blackHoleSquares) rules = { ...rules, blackHoles: setup.pickBlackHoles(pieces, rules.rows, rules.cols, 1 + int(rand, 2), { random: rand }) };
      useRules(rules);
      let so = setout.startSetOut(rules, pieces, pick<Player>(rand, ['dark', 'light']), rand() < 0.7);
      for (let k = 0; k < 8; k++) {
        const id = pick(rand, so.pieces).id, spots = setout.targets(rules, so, id);
        const next = spots.length ? pick(rand, spots) : null;
        const to = next && setout.place(rules, so, id, next.row, next.col);
        if (to && (!to.bench.length || rand() < 0.05)) so = to;
      }
      const theirs = placement.readiness(so), ours = setout.readiness(rules, so), note = `seed ${seed} ${JSON.stringify({ rules, so })}`;
      expect({ ok: ours.ok, reason: ours.ok ? null : ours.reason }, note).toEqual({ ok: theirs.ok, reason: theirs.reason });
      seen[theirs.reason ?? 'ready'] = (seen[theirs.reason ?? 'ready'] ?? 0) + 1;
      if (ours.ok) continue;
      if (ours.reason === 'bench') expect(ours.ids).toEqual(so.bench.map((p) => p.id));
      if (ours.reason === 'walk') expect(ours.ids, note).toEqual([theirs.ids[0], placement.pairId(theirs.ids[0])]);
      if (ours.reason === 'danger') {
        const ringed = new Set(['dark', 'light'].flatMap((s) => original.ai.cabezaThreats(so.pieces, s)).flatMap((x: any) => [x.cabeza, x.attacker]));
        // The original rings nothing when only several pieces together are the threat.
        if (ringed.size) expect([...ours.ids].sort(), note).toEqual([...ringed].sort());
        else {
          expect([...ours.ids].sort(), note).toEqual(ours.ids.map(setup.pairId).sort());
          const line = theirs.side && original.ai.endingLine(so.pieces, theirs.side);
          for (const m of line ?? []) expect(ours.ids, note).toContain(m.id);
          seen['together'] = (seen['together'] ?? 0) + 1; }
      }
    }
    console.log('readiness:', seen);
    for (const k of ['ready', 'bench', 'danger', 'walk', 'together']) expect(seen[k] ?? 0, k).toBeGreaterThan(3);
  }, 60_000);
});
