import { describe, expect, it } from 'vitest';
// @ts-expect-error untyped original source
import * as replay from '../../engine/replay.js';
import { E, N, S, SLIDE, keyName } from '../src/core/directions';
import { parseVox, voxKey } from '../src/core/poses';
import { makeLaws } from '../src/core/types';
import type { Laws, Piece, Player, Ruleset } from '../src/core/types';
import { Match } from '../src/game/match';
import { DEFAULT_OPTIONS, normalise, resolve } from '../src/game/options';
import type { Step } from '../src/game/match';
import type { Replay } from '../src/game/record';
import {
  REPLAY_TAG, decodeReplay, encodeMatch, loadMatch, replayMatch, saveMatch, toLogText, turnNotation,
} from '../src/game/record';
import { rng, scenario, useRules } from './support/original';

const theirs = replay as Record<string, any>;
const NAMES = [{ dark: 'Photon', light: 'Plasma' }, { dark: 'Dark', light: 'Light' }];

/** A random game by the rules, some moves short of its turn's end, some turns cut short. */
function randomGame(seed: number, turns: number): Match {
  const s = scenario(seed), rand = rng(seed ^ 0x51ed), laws = { ...s.rules.laws, punto: rand() < 0.4 };
  const match = new Match({ rules: { ...s.rules, laws }, pieces: s.pieces, first: rand() < 0.5 ? 'dark' : 'light' });
  playOn(match, rand, turns);
  return match;
}
function playOn(match: Match, rand: () => number, turns: number): void {
  for (let guard = 0; match.playing && match.turns.length < turns && guard < turns * 12; guard++) {
    if (match.steps.length && rand() < 0.15) { match.endTurn(); continue; }
    const all = match.pieces.flatMap((p) => match.moves(p.id));
    if (!all.length) { if (!match.endTurn('spent')) match.pass(); continue; }
    const rare = all.filter((m) => m.pushes.length || m.teleports || m.key >= SLIDE || (m.crushes && rand() < 0.2));
    const pool = rare.length && rand() < 0.5 ? rare : all;
    const m = pool[Math.floor(rand() * pool.length)]!;
    if (match.play(m.id, m.key)!.turnOver && match.playing) match.endTurn('spent');
  }
}

const plain = (ps: readonly Piece[]) => ps.map((p) => [p.id, p.type, p.owner, p.row, p.col, p.w, p.h, p.z, p.vox ? voxKey(parseVox(p.vox)) : '']);
const played = (m: Match) => m.turns.map((t) => t.steps.map((s) => ({ id: s.id, key: s.key })));
const step = (s: Step) => [s.id, s.key, s.cost, s.crushes, s.teleports, s.pushes, plain([s.from, s.to]), plain(s.before), plain(s.after)];
const state = (m: Match) => ({
  rules: m.rules, first: m.first, opening: plain(m.opening), pieces: plain(m.pieces), player: m.player, status: m.status,
  turns: m.turns.map((t) => [t.player, t.end, plain(t.start), t.steps.map(step)]), steps: m.steps.map(step), start: plain(m.turnStart), left: m.left,
});
function read(text: string, names = NAMES): Replay {
  const r = decodeReplay(text, names);
  if ('error' in r) throw new Error(`unreadable: ${JSON.stringify(r)}`);
  return r;
}
const passes = (m: Match) => m.turns.some((t) => t.end === 'passed');

/** What the original would have copied for the same game. */
function theirRecord(m: Match) {
  useRules(m.rules);
  return theirs.gameRecord({
    turnHistory: m.turns.map((t) => ({
      pieces: t.start, currentPlayer: t.player, steps: t.steps.map((s) => ({ pieceId: s.id, dir: keyName(s.key) })),
    })),
    pieces: m.pieces, currentPlayer: m.player,
    status: m.status.kind === 'won' ? 'finished' : 'playing', winner: m.status.kind === 'won' ? m.status.winner : null,
  });
}

const flat = (laws: Partial<Laws> = {}, more: Partial<Ruleset> = {}): Ruleset =>
  ({ rows: 10, cols: 10, laws: makeLaws(laws), blackHoles: [], missing: [], ...more });
const cube = (owner: Player, type: 'cabeza' | 'turrito', row: number, col: number): Piece =>
  ({ id: `${owner}-${type}`, type, owner, row, col, w: 1, h: 1, z: 1 });

/** Light's Cabeza is walled in by missing squares, so Light can only pass. */
const walledIn = () => new Match({
  rules: flat({}, { rows: 8, cols: 8, missing: [{ row: 6, col: 0 }, { row: 6, col: 1 }, { row: 7, col: 1 }, { row: 1, col: 7 }, { row: 1, col: 6 }, { row: 0, col: 6 }] }),
  pieces: [cube('dark', 'cabeza', 2, 3), cube('light', 'cabeza', 7, 0)], first: 'dark',
});

const code = (json: unknown) => REPLAY_TAG + Buffer.from(JSON.stringify(json)).toString('base64url');
const inside = (text: string) => JSON.parse(Buffer.from(text.slice(text.indexOf(REPLAY_TAG) + 5), 'base64url').toString()) as Record<string, any>;

describe('replay codes', () => {
  it('are the very codes the original writes, and each reads the other\'s', () => {
    const seen: Record<string, number> = {};
    let refused = 0;
    for (let seed = 1; seed <= 160; seed++) {
      const match = randomGame(seed, 24), ours = encodeMatch(match);
      for (const [k, on] of Object.entries(match.rules.laws)) if (on) seen[k] = (seen[k] ?? 0) + 1;
      if (match.rules.blackHoles.length > 2) seen.twoSets = (seen.twoSets ?? 0) + 1;
      if (match.rules.missing.length) seen.missing = (seen.missing ?? 0) + 1;
      if (match.status.kind === 'won') seen.won = (seen.won ?? 0) + 1;
      if (match.turns.some((t) => t.steps.some((s) => s.key >= 32))) seen.otherExit = (seen.otherExit ?? 0) + 1;

      // Theirs to ours.
      const back = read(passes(match) ? ours : theirs.encodeReplay(theirRecord(match)));
      if (!passes(match)) {
        const { setup, ...rest } = back;
        expect([setup.rules, setup.first, plain(setup.pieces)]).toEqual([match.rules, match.first, plain(match.opening)]);
        expect(rest).toEqual({
          turns: played(match), result: match.status, total: match.turns.length,
          unfinished: false, problem: null, source: 'code', codeDamaged: false, meta: {},
        });
      }
      expect(plain(replayMatch(back).pieces)).toEqual(plain(match.pieces));

      // Ours to theirs.
      if (passes(match)) continue;
      expect(ours, `seed ${seed}`).toBe(theirs.encodeReplay(theirRecord(match)));
      const rec = theirs.decodeReplay(ours), check = theirs.checkReplay(rec);
      if (!check.ok) {
        // The original ends a turn as soon as its last mover is stuck; Match lets an earlier one go on.
        expect(check.error, `seed ${seed}`).toBe('a move after the turn was over');
        const ids = match.turns[check.bad]!.steps.map((s) => s.id);
        expect(ids.indexOf(ids[check.step]!), `seed ${seed}`).toBeLessThan(check.step);
        refused++;
        continue;
      }
      expect(plain(check.final.pieces)).toEqual(plain(match.pieces));
      expect(check.final.won?.winner).toBe(match.status.kind === 'won' ? match.status.winner : undefined);
    }
    console.log('games with each law:', seen, `refused by the original: ${refused}`);
    for (const k of [...Object.keys(makeLaws({})), 'twoSets', 'missing', 'won', 'otherExit']) expect(seen[k], k).toBeGreaterThan(0);
    expect(refused).toBeLessThan(5);
  }, 60_000);

  it('survive surrounding text, line wraps and a messenger\'s litter', () => {
    const match = randomGame(7, 12), text = encodeMatch(match), want = read(text);
    const wrap = (n: number, by: string) => text.match(new RegExp(`.{1,${n}}`, 'g'))!.join(by);
    for (const t of [
      `Look at this! ${text}. Good game`, `${text} thanks`, `Replay code: ${wrap(60, '\n')}\nthanks a lot`, wrap(76, '\r\n'), `> ${wrap(70, '\n> ')}`,
      `${wrap(64, ' ')} see you`, wrap(40, '\u200b'), `(${wrap(50, '\n')}).`, `the code starts ECR1. and here it is: ${text}`,
    ]) expect(read(t), t.slice(0, 40)).toEqual(want);
  });

  it('carry a pass, in a form the original can still open', () => {
    const match = walledIn(), rand = rng(3);
    for (let i = 0; i < 3; i++) {
      const [m] = match.moves('dark-cabeza').filter((x) => x.key === [N, E, S][i]);
      match.play(m!.id, m!.key);
      match.endTurn();
      expect(match.pass()).toBe(true);
    }
    const text = encodeMatch(match), back = read(text);
    expect(back.turns.map((t) => t.length)).toEqual([1, 0, 1, 0, 1, 0]);
    expect(state(replayMatch(back)).pieces).toEqual(plain(match.pieces));
    expect(theirs.decodeReplay(text).turns).toHaveLength(3);
    // A pass is only believed where there was no move.
    playOn(match, rand, 7);
    const json = inside(encodeMatch(match));
    expect(read(code({ ...json, x: [1, 2] })).problem).toMatchObject({ code: 'cannot-pass', turn: 2 });
  });

  it('say how a game stopped, and what else was known about it', () => {
    const match = randomGame(12, 6);
    if (!match.steps.length) { const m = match.pieces.flatMap((p) => match.moves(p.id))[0]!; match.play(m.id, m.key); }
    const midTurn = match.steps.length;
    expect(read(encodeMatch(match)).turns).toHaveLength(match.turns.length);
    match.abandon();
    const meta = { you: 'light' as const, foe: 'hard', world: 'noir', at: 1_790_000_000_000 };
    const text = encodeMatch(match, meta), back = read(text);
    expect(midTurn).toBeGreaterThan(0);
    expect(back).toMatchObject({ unfinished: true, result: { kind: 'ended' }, meta, problem: null });
    expect(back.turns).toEqual(played(match));
    expect(replayMatch(back).turns.at(-1)!.end).toBe('abandoned');
    expect(theirs.checkReplay(theirs.decodeReplay(text)).ok).toBe(true);
  });

  it('are checked: impossible starts are refused, bad turns cut off, false winners named', () => {
    const base = inside(encodeMatch(randomGame(5, 10)));
    const swap = (i: number, at: Record<number, unknown>) => base.p.map((p: unknown[], k: number) => (k === i ? Object.assign([...p], at) : p));
    const errorOf = (json: unknown) => { const r = decodeReplay(code(json)); return 'error' in r ? r.error : null; };
    expect(errorOf(base)).toBe(null);
    for (const bad of [
      { b: [-3, 0] }, { b: [10, 21] }, { p: swap(0, { 3: 50 }) }, { p: swap(0, { 3: base.p[1][3], 4: base.p[1][4] }) }, { p: swap(1, { 5: 9 }) },
      { p: swap(1, { 7: 7 }) }, { h: [[4, 4]] }, { h: [[4, 4], [4, 4]] }, { m: [[99, 0]] }, { p: [], t: [] },
    ]) expect(errorOf({ ...base, ...bad }), JSON.stringify(bad)).toBe('bad-setup');
    for (const bad of [{ v: 2 }, { t: [''] }, { t: ['99N'] }, { t: ['0Q'] }, { f: 'x' }, { p: 4 }, { b: null }, { x: [999] }]) {
      expect(errorOf({ ...base, ...bad }), JSON.stringify(bad)).toBe('damaged');
    }
    const cut = read(code({ ...base, t: [...base.t.slice(0, 3), base.t[0]] }));
    expect(cut).toMatchObject({ total: 4, problem: { turn: 3 } });
    expect(cut.turns).toHaveLength(3);
    expect(read(code({ ...base, r: 'l' })).problem).toMatchObject({ code: 'wrong-result' });
  });

  it('let a piece begin out past the edge only where that is the law', () => {
    const codo: Piece = { id: 'dark-codo', type: 'codo', owner: 'dark', row: 4, col: -1, w: 2, h: 1, z: 2, vox: '0,0,1;1,0,0;1,0,1' };
    const start = (laws: Partial<Laws>, p = codo) => new Match({ rules: flat(laws), pieces: [cube('dark', 'cabeza', 0, 5), p, cube('light', 'cabeza', 9, 4)], first: 'dark' });
    const law = { cantileverPivot: true, pivotStopPastEdge: true };
    const match = start(law);
    playOn(match, rng(1), 4);
    expect(state(replayMatch(read(encodeMatch(match))))).toEqual(state(match));
    for (const bad of [start({}), start({ pivotStopPastEdge: true }), start(law, { ...codo, col: -2 })]) {
      expect(decodeReplay(encodeMatch(bad))).toEqual({ error: 'bad-setup' });
    }
  });

  it('read a code from before a law existed with that law off', () => {
    const { rules } = read(code({ ...inside(encodeMatch(randomGame(5, 4))), l: ['splitThree', 'someday'], t: [] })).setup;
    expect(rules.laws).toMatchObject({ splitThree: true, splitMovement: true, closedCorners: false, punto: false, shoveOwn: true });
  });
});

describe('plain logs', () => {
  const labels = { dark: 'Photon', light: 'Plasma', result: 'Result: Photon wins', code: 'Replay code:' };
  const standard = (seed: number, laws: Partial<Laws>, turns: number) => {
    const match = new Match({ rules: flat(laws), pieces: scenario(seed, { classic: true }).pieces, first: seed % 2 ? 'dark' : 'light' });
    playOn(match, rng(seed), turns);
    return match;
  };

  it('are read back exactly, by both games, when the code is there', () => {
    const match = randomGame(21, 9), text = toLogText(match, labels);
    expect(text.split('\n')[0]).toBe(labels.result);
    expect(read(text)).toEqual(read(encodeMatch(match)));
    expect(theirs.readPastedLog(text, NAMES)).toEqual(theirs.decodeReplay(encodeMatch(match)));
  });

  it('without a code, are read from their moves wherever the original can, to the same game', () => {
    let both = 0, oursOnly = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const flip = (k: number) => (seed >> k) % 2 === 1;
      const match = standard(seed, { splitMovement: flip(1), threeActions: flip(2), slide: flip(3), diagonalSlide: flip(4), shoving: flip(5) }, 14);
      const text = toLogText(match, labels).split('\n').slice(0, -2).join('\n');
      const a = theirs.readPastedLog(text, NAMES), b = decodeReplay(text, NAMES);
      if (a.error) { if (!('error' in b) && !b.problem) oursOnly++; continue; }
      both++;
      if ('error' in b) throw new Error(`seed ${seed}: ${b.error}`);
      expect(b.problem, `seed ${seed}`).toBe(null);
      expect(b.turns.map((t) => t.map((s) => ({ pieceId: s.id, dir: keyName(s.key) })))).toEqual(a.turns);
      expect(b.setup.first).toBe(a.opener);
      expect(b.setup.rules.laws).toEqual(makeLaws(a.laws));
      expect(plain(replayMatch(b).pieces)).toEqual(plain(match.pieces));
      // Nor does it need to know the names: the moves tell which side is which.
      expect(read(text, []).total).toBe(match.turns.length);
    }
    console.log(`bare logs read by both: ${both}, by ours alone: ${oursOnly}`);
    expect(both).toBeGreaterThan(30);
  }, 30_000);

  it('fall back on the moves when the code is damaged, and say what is wrong otherwise', () => {
    const match = standard(1, {}, 10), text = toLogText(match, labels);
    expect(read(text.slice(0, -30))).toMatchObject({ source: 'log', codeDamaged: true, turns: played(match) });
    const errorOf = (t: string) => { const r = decodeReplay(t, NAMES); return 'error' in r ? r.error : null; };
    expect(errorOf('')).toBe('no-moves');
    expect(errorOf('hello')).toBe('no-moves');
    expect(errorOf(encodeMatch(match).slice(0, 200))).toBe('damaged');
    expect(errorOf('1. A: T: S | B: T: N\n2. C: T: S')).toBe('three-sides');
    expect(errorOf('1. Dark: T: S\n2. Dark: T: S')).toBe('same-side');
    expect(errorOf('1. Dark: Ze: S')).toBe('bad-turn');
    // The Opa's second point does not show, so this turn proves three without saying so.
    const opa = read('1. Dark: O: S  ·  T: S | Light: F: N');
    expect(opa).toMatchObject({ problem: null, total: 2 });
    expect(opa.setup.rules.laws).toMatchObject({ threeActions: true, splitMovement: true });
    // Older logs always had Dark's column first, with a dash where Light had opened.
    expect(read('1. Dark: — | Light: F: N\n2. Dark: F: S | Light: —').setup.first).toBe('light');
  });

  it('describe a turn as data', () => {
    const match = new Match({
      rules: flat({ splitMovement: true, threeActions: true }),
      pieces: [cube('dark', 'cabeza', 8, 0), cube('dark', 'turrito', 0, 5), cube('light', 'cabeza', 2, 5)], first: 'dark',
    });
    for (const [id, key] of [['dark-turrito', S], ['dark-turrito', S]] as const) match.play(id, key);
    expect(turnNotation(match.turns[0]!)).toMatchObject({
      player: 'dark', won: 'crush', passed: false,
      pieces: [{ type: 'turrito', moves: [{ kind: 'roll', dir: S, arrow: '↓', crushes: null }, { crushes: 'cabeza' }] }],
    });
    expect(toLogText(match, labels)).toContain('1. Photon: T: S.S ×');
  });
});

it('notes every move of a turn as it was played', () => {
  const seen: Record<string, number> = {}, arrows = '↑↗→↘↓↙←↖';
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  for (let seed = 1; seed <= 60; seed++) for (const turn of randomGame(seed, 16).turns) {
    const noted = turnNotation(turn), moves = noted.pieces.flatMap((p) => p.moves.map((m) => ({ ...m, id: p.id, type: p.type })));
    expect([noted.player, noted.passed, noted.won !== null]).toEqual([turn.player, !turn.steps.length, turn.end === 'won']);
    expect(noted.pieces.every((p, i) => p.id !== noted.pieces[i + 1]?.id)).toBe(true);
    expect(moves.map((m) => m.id)).toEqual(turn.steps.map((s) => s.id));
    turn.steps.forEach((s, i) => {
      const m = moves[i]!, type = (id: string) => s.before.find((p) => p.id === id)!.type;
      // Spelled back out, the note must be the move's own name.
      const spelt = m.kind === 'pivot' ? `pivot-${m.turn}${m.half ? '2' : ''}` : `${m.kind === 'slide' ? 'slide-' : ''}${names[m.dir!]}`;
      expect(spelt + ['', '-x', '-y'][m.exit]).toBe(keyName(s.key));
      expect(m.arrow).toBe(m.kind === 'pivot' ? { cw: '↻', ccw: '↺' }[m.turn!] : arrows[m.dir!]);
      expect(m.kind === 'step').toBe(m.kind !== 'pivot' && m.kind !== 'slide' && s.from.type === 'cabeza');
      expect([m.type, m.teleports, m.crushes, m.pushes]).toEqual([s.from.type, s.teleports, s.crushes && type(s.crushes), s.pushes.map((p) => type(p.id))]);
      for (const k of [m.kind, m.half && 'half', m.exit && 'exit', m.teleports && 'teleports', m.crushes && 'crushes', m.pushes.length && 'pushes']) if (k) seen[k] = (seen[k] ?? 0) + 1;
    });
  }
  for (const k of ['step', 'roll', 'slide', 'pivot', 'half', 'exit', 'teleports', 'crushes', 'pushes']) expect(seen[k] ?? 0, k).toBeGreaterThan(0);
}, 20_000);

describe('autosave', () => {
  it('and codes hold the largest armies the options allow', () => {
    const o = normalise({
      ...DEFAULT_OPTIONS, rows: 20, cols: 20, opening: 'shuffled', openingDepth: 'half', turrito: 40, flaco: 40, block1x3: 40, codo: 4,
    }).options;
    const match = new Match({ ...resolve(o, rng(2)), first: 'light' });
    expect(match.pieces).toHaveLength(254);
    playOn(match, rng(3), 4);
    expect(state(loadMatch(saveMatch(match))!)).toEqual(state(match));
    expect(read(encodeMatch(match))).toMatchObject({ problem: null, total: match.turns.length });
  }, 20_000);

  it('brings a game back exactly, in mid-turn, passed, won or stopped', () => {
    let midTurn = 0;
    for (let seed = 200; seed < 260; seed++) {
      const match = randomGame(seed, 10);
      if (match.playing && seed % 3) {
        const m = match.pieces.flatMap((p) => match.moves(p.id))[0];
        if (m) match.play(m.id, m.key);
      }
      midTurn += +(match.steps.length > 0);
      if (seed % 7 === 0) match.abandon();
      const back = loadMatch(saveMatch(match));
      expect(back && state(back), `seed ${seed}`).toEqual(state(match));
    }
    expect(midTurn).toBeGreaterThan(20);
    // Cut short, yet written down as spent: a save says what was written.
    const cut = walledIn();
    expect(cut.play('dark-cabeza', S)!.turnOver).toBe(false);
    cut.endTurn('spent');
    expect(state(loadMatch(saveMatch(cut))!)).toEqual(state(cut));
    const walled = walledIn();
    walled.play('dark-cabeza', N);
    walled.endTurn();
    walled.pass();
    expect(state(loadMatch(saveMatch(walled))!)).toEqual(state(walled));
  });

  it('turns down whatever does not add up', () => {
    const json = JSON.parse(saveMatch(randomGame(203, 6)));
    for (const bad of [null, undefined, '', '{', '[]', 'null', '{"save":1}', JSON.stringify({ ...json, save: 2 }), JSON.stringify({ ...json, ends: '' }),
      JSON.stringify({ ...json, now: '0N.0N.0N.0N.0N' }), JSON.stringify({ ...json, game: { ...json.game, b: [6, 6] } })]) expect(loadMatch(bad)).toBe(null);
  });
});

it('nothing pasted or saved can make it throw, and what is read always plays', () => {
  const rand = rng(99), pick = <T>(a: readonly T[]) => a[Math.floor(rand() * a.length)]!;
  const labels = { dark: 'Dark', light: 'Light', result: '', code: 'Code:' };
  const junk = [null, -1, 0, 1, 3, 1e9, 0.5, '', 'l', 'd', '0N', '0N.1S', 'undefined', '__proto__', 'toString', [], {}, [[]], [1, 2], true];
  /** Changes one thing somewhere inside. */
  const spoil = (x: any): any => {
    if (x === null || typeof x !== 'object' || !Object.keys(x).length || rand() < 0.15) return pick(junk);
    const copy = Array.isArray(x) ? [...x] : { ...x }, k = pick(Object.keys(copy));
    if (rand() < 0.1) delete copy[k]; else copy[k] = spoil(copy[k]);
    return copy;
  };
  const garble = (s: string) => {
    const at = Math.floor(rand() * s.length), n = Math.floor(rand() * 8);
    return s.slice(0, at) + pick(['', ' ', '\n', '|', ' · ', ': ', '—', 'N', '1. ', 'ECR1.', '\ud800', 'slide-']) + s.slice(at + n);
  };
  let playable = 0;
  for (let seed = 300; seed < 312; seed++) {
    const match = randomGame(seed, 6), json = inside(encodeMatch(match)), log = toLogText(match, labels), save = saveMatch(match);
    for (let i = 0; i < 120; i++) {
      const text = pick([() => code(spoil(json)), () => garble(log), () => garble(log.slice(0, log.indexOf('Code'))), () => garble(encodeMatch(match))])();
      const r = decodeReplay(text, NAMES);
      if (!('error' in r)) {
        playable++;
        expect(replayMatch(r).turns).toHaveLength(r.turns.length);
      }
      loadMatch(rand() < 0.5 ? garble(save) : JSON.stringify(spoil(JSON.parse(save))));
    }
  }
  expect(playable).toBeGreaterThan(100);
  const long = 'ECR1.' + 'fQ '.repeat(50_000) + '1. ' + ' '.repeat(50_000) + '| ECR1.'.repeat(5_000);
  expect('error' in decodeReplay(long)).toBe(true);
}, 30_000);
