/** Closed corners, on and off: the rule itself, and everybody who has to know it. */
import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/ai/levels';
import { think } from '../src/ai/search';
import { danger } from '../src/ai/worker';
import { keyName } from '../src/core/directions';
import { Position } from '../src/core/position';
import type { Piece, Player, Ruleset, Square } from '../src/core/types';
import { makeLaws } from '../src/core/types';
import { Match, movesOf } from '../src/game/match';
import { decodeReplay, encodeMatch, loadMatch, replayMatch, saveMatch } from '../src/game/record';
import { winningMovers } from '../src/game/setup';
import { cabezaEscapes } from '../src/game/threats';
import { whyNotCorner } from '../src/game/whynot';

const rules = (closedCorners: boolean, more: Partial<Ruleset> = {}): Ruleset => ({ rows: 8, cols: 8, laws: makeLaws({ closedCorners }), blackHoles: [], missing: [], ...more });
const at = (type: Piece['type'], owner: Player, row: number, col: number, more: Partial<Piece> = {}): Piece => ({ id: `${owner}-${type}-${row}${col}`, type, owner, row, col, w: 1, h: 1, z: 1, ...more });
const me = at('cabeza', 'light', 4, 4), far = at('cabeza', 'dark', 0, 0);
const ways = (r: Ruleset, pieces: readonly Piece[], who = me): string[] => movesOf(new Position(r, pieces), who.id, 2).map((m) => keyName(m.key));
const north = at('turrito', 'light', 3, 4), east = at('turrito', 'dark', 4, 5);

/** What stands or lies on the two squares beside the way north-east, and whether the rule closes it. */
const cases: [name: string, around: Piece[], closes: boolean, more?: Partial<Ruleset>][] = [
  ['nothing', [], false],
  ['one piece', [north], false],
  ['the other one alone', [east], false],
  ['one of each side', [north, east], true],
  ['two of its own', [north, at('turrito', 'light', 4, 5)], true],
  ['two of theirs', [at('turrito', 'dark', 3, 4), east], true],
  ['an enemy Cabeza and a block', [at('cabeza', 'dark', 3, 4), at('turrito', 'light', 4, 5)], true],
  ['long pieces', [at('flaco', 'dark', 2, 4, { h: 2 }), at('flaco', 'light', 4, 5, { w: 2 })], true],
  ['a piece and the edge', [north], false, { cols: 5 }],
  ['a piece and a hole', [north], false, { blackHoles: [{ row: 4, col: 5 }, { row: 2, col: 1 }] as Square[] }],
  ['a piece and a missing square', [north], false, { missing: [{ row: 4, col: 5 }, { row: 3, col: 2 }] as Square[] }],
];

describe('closed corners', () => {
  for (const [name, around, closes, more] of cases) it(`${name}: ${closes ? 'closed' : 'open'}`, () => {
    const pieces = [me, ...around, ...(around.some((p) => p.type === 'cabeza') ? [] : [far])], off = ways(rules(false, more), pieces), on = ways(rules(true, more), pieces);
    expect(on).toEqual(closes ? off.filter((k) => k !== 'NE') : off);
    if (closes) expect(off).toContain('NE');
    expect(!!whyNotCorner(new Position(rules(true, more), pieces), me.id, 1)).toBe(closes);
    expect(whyNotCorner(new Position(rules(false, more), pieces), me.id, 1)).toBeNull();
  });

  it('closes the way into a hole too', () => {
    const more = { blackHoles: [{ row: 3, col: 5 }, { row: 6, col: 1 }] }, pieces = [me, north, east, far], hole = (r: Ruleset) => ways(r, pieces).filter((k) => k.startsWith('NE'));
    expect(hole(rules(false, more))).not.toEqual([]);
    expect(hole(rules(true, more))).toEqual([]);
  });

  it('holds only for Cabezas: blocks roll as before', () => {
    const pieces = [me, north, east, far];
    for (const p of [north, east]) expect(ways(rules(true), pieces, p)).toEqual(ways(rules(false), pieces, p));
  });

  // The light Cabeza stands two diagonal steps from home, with the first one between two blocks.
  const run = [at('cabeza', 'light', 2, 4), at('turrito', 'dark', 1, 4), at('turrito', 'dark', 2, 5), at('turrito', 'dark', 1, 3), at('turrito', 'dark', 2, 3), at('cabeza', 'dark', 0, 0)];

  it('is known to the computer, which takes the way only if it is open', () => {
    const ask = (closed: boolean) => think({ rules: rules(closed), pieces: run, player: 'light', config: { ...LEVELS.medium, maxDepth: 1, timeMs: 1e6 }, turnIndex: 9, gameTurn: 9, cabezaStreak: 0, pieceStreaks: {}, recentPlaces: {} }, undefined, () => 0.5).steps!;
    const play = (closed: boolean) => { const m = new Match({ rules: rules(closed), pieces: run, first: 'light' }); for (const s of ask(closed)) expect(m.play(s.id, s.key), 'a legal move').toBeTruthy(); return m.status.kind; };
    expect(play(false)).toBe('won');
    expect(play(true)).not.toBe('won');
  });

  it('is known to the set-out, which looks for games won at once', () => {
    expect(winningMovers(rules(false), run, 'light')).toContain(run[0]!.id);
    expect(winningMovers(rules(true), run, 'light') ?? []).not.toContain(run[0]!.id);
  });

  it('is known to the alert and its safe squares', () => {
    const pieces = [me, north, east, at('turrito', 'dark', 6, 4), far], one = (closed: boolean) => cabezaEscapes(rules(closed), pieces, me.id, 1).map((e) => `${e.row},${e.col}`);
    expect(one(false)).toContain('3,5');
    expect(one(true)).toEqual(one(false).filter((s) => s !== '3,5'));
    const told = danger({ rules: rules(true), pieces, owner: 'light', points: 1, movable: pieces.map((p) => p.id) });
    expect(told.threats.length).toBeGreaterThan(0);
    expect(told.escapes[me.id]!.map((e) => `${e.row},${e.col}`)).not.toContain('3,5');
  });

  for (const closed of [true, false]) it(`travels in the replay code and the save, ${closed ? 'on' : 'off'}`, () => {
    const m = new Match({ rules: rules(closed), pieces: [me, north, east, far], first: 'light' });
    expect(!!m.moves(me.id).find((x) => keyName(x.key) === 'NE')).toBe(!closed);
    m.play(me.id, m.moves(me.id)[0]!.key); m.endTurn();
    const back = decodeReplay(encodeMatch(m));
    if ('error' in back) throw new Error(back.error);
    expect(replayMatch(back).rules.laws.closedCorners).toBe(closed);
    expect(loadMatch(saveMatch(m))!.rules.laws.closedCorners).toBe(closed);
  });
});
