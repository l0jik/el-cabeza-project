import { describe, expect, it } from 'vitest';
import { keyName } from '../src/core/directions';
import type { Piece, Player, Ruleset } from '../src/core/types';
import { goalRow, makeLaws, opponentOf, piecesPerTurn, turnBudget } from '../src/core/types';
import type { Move } from '../src/game/match';
import { applyMove, movesOf } from '../src/game/match';
import { Position } from '../src/core/position';
import { Turns } from '../src/ai/turns';
import { cabezaEscapes, cabezaThreats, crushLine, endingLineFor } from '../src/game/threats';
import type { Scenario } from './support/original';
import { original, overlooking, randomWalk, scenario, useRules } from './support/original';

const SIDES: Player[] = ['dark', 'light'];
const spot = (p: any) => `${p.row},${p.col},${p.w},${p.h}`;

/** Every third position of many random games, blocks and Cabezas well mixed. */
function* positions(from: number, count: number, plies = 36): Generator<{ s: Scenario; pieces: Piece[]; told: string }> {
  for (let seed = from; seed < from + count; seed++) {
    const s = scenario(seed, { maxSize: 10 });
    let k = 0;
    for (const pieces of randomWalk(s, plies)) {
      if (k++ % 3) continue;
      useRules(s.rules);
      yield { s, pieces, told: `seed ${seed}\n${JSON.stringify(s.rules)}\n${JSON.stringify(pieces)}` };
    }
  }
}

/** Plays a line by the rules; says whether it was a legal whole turn and what is left standing. */
function playOut({ rules }: Scenario, pieces: readonly Piece[], line: readonly Move[]): { legal: boolean; pieces: readonly Piece[] } {
  let left = turnBudget(rules.laws), legal = new Set(line.map((m) => m.id)).size <= piecesPerTurn(rules.laws);
  for (const [k, m] of line.entries()) {
    const real = movesOf(new Position(rules, pieces), m.id, left).find((x) => x.key === m.key);
    legal &&= JSON.stringify(real) === JSON.stringify(m) && (!m.teleports || k === line.length - 1);
    left -= m.cost;
    pieces = applyMove(pieces, m);
  }
  return { legal, pieces };
}

/** The Cabezas one block can crush in a turn of its own, found by trying every move after every other. */
function crushable(rules: Ruleset, pieces: readonly Piece[], id: string, left = turnBudget(rules.laws), out = new Set<string>()): Set<string> {
  for (const m of movesOf(new Position(rules, pieces), id, left)) {
    if (m.crushes) out.add(m.crushes);
    else if (!m.teleports && !m.pushes.length && m.cost < left) crushable(rules, applyMove(pieces, m), id, left - m.cost, out);
  }
  return out;
}

/** The same board with a Cabeza put at the corner of a black hole, if there is a free one: the case in question. */
function atCorner(rules: Ruleset, pieces: Piece[], n: number): Piece[] {
  const cabezas = pieces.filter((p) => p.type === 'cabeza'), cab = cabezas[n % cabezas.length]!;
  const taken = (row: number, col: number) => [...rules.blackHoles, ...rules.missing].some((h) => h.row === row && h.col === col)
    || pieces.some((p) => row >= p.row && row < p.row + p.h && col >= p.col && col < p.col + p.w);
  const free = rules.blackHoles.flatMap((h) => [-1, 1].flatMap((r) => [-1, 1].map((c) => ({ row: h.row + r, col: h.col + c }))))
    .filter(({ row, col }) => row > 0 && col >= 0 && row < rules.rows - 1 && col < rules.cols && !taken(row, col));
  const to = free[n % Math.max(1, free.length)];
  return to ? pieces.map((p) => (p === cab ? { ...p, ...to } : p)) : pieces;
}

describe('what the check alert shows', () => {
  it('finds the original threats and the original shortest line for each', () => {
    let threats = 0, long = 0, none = 0;
    for (const { s, pieces, told } of positions(1, 150)) for (const owner of SIDES) {
      const name = (t: { attacker: string; cabeza: string }) => `${t.attacker}>${t.cabeza}`;
      const theirs = original.ai.cabezaThreats(pieces, owner).map(name).sort(), found = overlooking(s.rules, () => cabezaThreats(s.rules, pieces, owner));
      expect(found.map(name).sort(), told).toEqual(theirs);
      for (const { attacker, cabeza } of found) {
        const a = original.ai.crushLine(pieces, attacker, cabeza), b = crushLine(s.rules, pieces, attacker, cabeza)!;
        expect(b.map((m) => `${keyName(m.key)} ${spot(m.from)} ${spot(m.to)}`), told).toEqual(a.map((m: any) => `${m.dir} ${spot(m.from)} ${spot(m.to)}`));
        const end = playOut(s, pieces, b);
        expect(end.legal && b.at(-1)!.crushes === cabeza && !end.pieces.some((p) => p.id === cabeza), told).toBe(true);
        threats++;
        if (b.length > 1) long++;
      }
      // A block that is no threat has no line.
      const quiet = pieces.find((p) => p.owner !== owner && p.type !== 'cabeza' && !found.some((t) => t.attacker === p.id));
      const cabeza = pieces.find((p) => p.type === 'cabeza' && p.owner === owner)!;
      if (quiet) { expect(crushLine(s.rules, pieces, quiet.id, cabeza.id), told).toBeNull(); none++; }
    }
    console.log(`${threats} threats, ${long} of more than one move; ${none} blocks without one`);
    expect(long).toBeGreaterThan(50);
  }, 180_000);

  it('finds the original escapes, with the same squares safe', () => {
    let safe = 0, unsafe = 0;
    for (const { s, pieces, told } of positions(1000, 45)) for (const cab of pieces) {
      if (cab.type !== 'cabeza') continue;
      for (const points of [0, 1, turnBudget(s.rules.laws)]) {
        const ours = overlooking(s.rules, () => cabezaEscapes(s.rules, pieces, cab.id, points));
        expect(ours, told).toEqual(original.ai.cabezaEscapes(pieces, cab.id, points));
        for (const e of ours) if (e.safe) safe++; else unsafe++;
      }
    }
    console.log(`${safe} safe squares, ${unsafe} unsafe`);
    expect(Math.min(safe, unsafe)).toBeGreaterThan(200);
  }, 180_000);

  it('finds the original winning turn, and it wins', () => {
    const kinds: Record<string, number> = { none: 0, crush: 0, goal: 0, several: 0 };
    for (const { s, pieces, told } of positions(2000, 110)) for (const side of SIDES) {
      const theirs = original.ai.endingLine(pieces, side), ours = overlooking(s.rules, () => endingLineFor(s.rules, pieces, side));
      const told2 = `${side} ${told}`;
      expect(ours?.map((m) => `${m.id} ${spot(m.from)} ${spot(m.to)} ${m.pushes.map((p) => `${p.id} ${p.row},${p.col}`)}`), told2)
        .toEqual(theirs?.map((m: any) => `${m.id} ${spot(m.from)} ${spot(m.to)} ${(m.shoved ?? []).map((p: any) => `${p.id} ${p.to.row},${p.to.col}`)}`));
      if (!ours) { kinds['none']!++; continue; }
      const end = playOut(s, pieces, ours), last = ours.at(-1)!;
      const crushed = !end.pieces.some((p) => p.type === 'cabeza' && p.owner === opponentOf(side));
      expect(end.legal && (crushed || (last.to.type === 'cabeza' && last.to.row === goalRow(s.rules, side))), told2).toBe(true);
      kinds[crushed ? 'crush' : 'goal']!++;
      if (new Set(ours.map((m) => m.id)).size > 1) kinds['several']!++;
    }
    console.log('winning turns:', kinds);
    for (const k in kinds) expect(kinds[k], k).toBeGreaterThan(5);
  }, 180_000);

  it('agrees with trying everything, diagonal slides through black holes included', () => {
    const count = { positions: 0, threats: 0, overlooked: 0, falselySafe: 0, wins: 0 };
    for (let seed = 4000; seed < 4400; seed++) {
      const s = scenario(seed, { maxSize: 9, classic: false }), { rules } = s;
      if (!rules.laws.diagonalSlide || !rules.blackHoles.length) continue;
      let k = 0;
      for (const walked of randomWalk(s, 36)) {
        if (k++ % 3) continue;
        const pieces = atCorner(rules, walked, k);
        const told = `seed ${seed}\n${JSON.stringify(rules)}\n${JSON.stringify(pieces)}`;
        count.positions++;
        for (const [side, owner] of SIDES.entries()) {
          const every = pieces.flatMap((p) => (p.owner === owner || p.type === 'cabeza' ? [] : [...crushable(rules, pieces, p.id)].map((c) => `${p.id}>${c}`))).sort();
          const list = () => cabezaThreats(rules, pieces, owner).map((t) => `${t.attacker}>${t.cabeza}`).sort();
          expect(list(), told).toEqual(every);
          count.threats += every.length;
          count.overlooked += every.length - overlooking(rules, list).length;

          const pos = new Position(rules, pieces), turns = new Turns(pos);
          turns.generate(side);
          const wins = Array.from({ length: turns.top }, (_, t) => t).some((t) => turns.ends(t));
          expect(endingLineFor(rules, pieces, owner) !== null, `${owner} ${told}`).toBe(wins);
          if (wins) count.wins++;
        }
        for (const cab of pieces) if (cab.type === 'cabeza') {
          const look = () => cabezaEscapes(rules, pieces, cab.id, 1), was = overlooking(rules, look);
          for (const [n, e] of look().entries()) {
            const there = pieces.map((p) => (p === cab ? { ...p, row: e.row, col: e.col } : p));
            expect(e.safe, `${cab.id} to ${e.row},${e.col} ${told}`)
              .toBe(!there.some((p) => p.owner !== cab.owner && p.type !== 'cabeza' && crushable(rules, there, p.id).size > 0));
            if (was[n]!.safe && !e.safe) count.falselySafe++;
          }
        }
      }
    }
    console.log(count);
    expect(Math.min(count.overlooked, count.falselySafe)).toBeGreaterThan(3);
  }, 180_000);

  it('sees a Turrito slide in at one hole and out at the other onto the Cabeza, from any corner', () => {
    const holes = [{ row: 4, col: 2 }, { row: 5, col: 7 }], rules: Ruleset = { rows: 10, cols: 10, laws: makeLaws({ diagonalSlide: true, blackHoleSquares: true }), blackHoles: holes, missing: [] };
    const one = (id: string, type: 'cabeza' | 'turrito', owner: Player, row: number, col: number): Piece => ({ id, type, owner, row, col, w: 1, h: 1, z: 1 });
    for (const [into, out] of [holes, [...holes].reverse()]) for (const dr of [-1, 1]) for (const dc of [-1, 1]) {
      const pieces = [one('d', 'cabeza', 'dark', out!.row - dr, out!.col - dc), one('l', 'cabeza', 'light', 9, 0), one('t', 'turrito', 'light', into!.row - dr, into!.col - dc)];
      const look = () => ({ threats: cabezaThreats(rules, pieces, 'dark'), win: endingLineFor(rules, pieces, 'light')?.map((m) => m.id) ?? null });
      const line = crushLine(rules, pieces, 't', 'd');
      expect(line?.map((m) => [m.teleports, m.crushes])).toEqual([[true, 'd']]);
      expect(look()).toEqual({ threats: [{ attacker: 't', cabeza: 'd' }], win: ['t'] });
      expect(overlooking(rules, look)).toEqual({ threats: [], win: null });
      const straight = { ...rules, laws: { ...rules.laws, diagonalSlide: false } };
      expect(cabezaThreats(straight, pieces, 'dark')).toEqual([]);
    }
  });

  it('gives the attacker a whole turn even under the Punto law, and handles missing pieces', () => {
    for (const { s, pieces } of positions(1, 10)) {
      const punto = { ...s.rules, laws: { ...s.rules.laws, punto: true } };
      for (const owner of SIDES) expect(cabezaThreats(punto, pieces, owner)).toEqual(cabezaThreats(s.rules, pieces, owner));
      expect(cabezaThreats(s.rules, pieces.filter((p) => p.type !== 'cabeza'), 'dark')).toEqual([]);
      expect(crushLine(s.rules, pieces, 'nobody', pieces[0]!.id)).toBeNull();
      expect(cabezaEscapes(s.rules, pieces, 'nobody', 2)).toEqual([]);
      expect(endingLineFor(s.rules, pieces.filter((p) => p.type !== 'cabeza' || p.owner === 'dark'), 'dark')).toBeNull();
    }
  });
});
