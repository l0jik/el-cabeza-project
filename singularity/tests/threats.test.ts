import { describe, expect, it } from 'vitest';
import { keyName } from '../src/core/directions';
import type { Piece, Player } from '../src/core/types';
import { goalRow, opponentOf, piecesPerTurn, turnBudget } from '../src/core/types';
import type { Move } from '../src/game/match';
import { applyMove, movesOf } from '../src/game/match';
import { Position } from '../src/core/position';
import { cabezaEscapes, cabezaThreats, crushLine, endingLineFor } from '../src/game/threats';
import type { Scenario } from './support/original';
import { original, randomWalk, scenario, useRules } from './support/original';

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

describe('what the check alert shows', () => {
  it('finds the original threats and the original shortest line for each', () => {
    let threats = 0, long = 0, none = 0;
    for (const { s, pieces, told } of positions(1, 150)) for (const owner of SIDES) {
      const name = (t: { attacker: string; cabeza: string }) => `${t.attacker}>${t.cabeza}`;
      const theirs = original.ai.cabezaThreats(pieces, owner).map(name).sort(), found = cabezaThreats(s.rules, pieces, owner);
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
  }, 60_000);

  it('finds the original escapes, with the same squares safe', () => {
    let safe = 0, unsafe = 0;
    for (const { s, pieces, told } of positions(1000, 45)) for (const cab of pieces) {
      if (cab.type !== 'cabeza') continue;
      for (const points of [0, 1, turnBudget(s.rules.laws)]) {
        const ours = cabezaEscapes(s.rules, pieces, cab.id, points);
        expect(ours, told).toEqual(original.ai.cabezaEscapes(pieces, cab.id, points));
        for (const e of ours) if (e.safe) safe++; else unsafe++;
      }
    }
    console.log(`${safe} safe squares, ${unsafe} unsafe`);
    expect(Math.min(safe, unsafe)).toBeGreaterThan(200);
  }, 60_000);

  it('finds the original winning turn, and it wins', () => {
    const kinds: Record<string, number> = { none: 0, crush: 0, goal: 0, several: 0 };
    for (const { s, pieces, told } of positions(2000, 110)) for (const side of SIDES) {
      const theirs = original.ai.endingLine(pieces, side), ours = endingLineFor(s.rules, pieces, side);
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
  }, 60_000);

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
