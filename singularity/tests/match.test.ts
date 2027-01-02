import { describe, expect, it } from 'vitest';
import { E, N, S, SE, SLIDE, W } from '../src/core/directions';
import type { Laws, Piece, PieceType, Player, Ruleset, Square } from '../src/core/types';
import { CLASSIC_RULES, goalRow, makeLaws, opponentOf, piecesPerTurn } from '../src/core/types';
import type { Habits, Played } from '../src/game/match';
import { Match, applyMove, sameBoard } from '../src/game/match';
import { classicOpening } from '../src/game/setup';
import { rng, scenario } from './support/original';

const piece = (id: string, type: PieceType, owner: Player, row: number, col: number, w = 1, h = 1, z = 1): Piece => ({ id, type, owner, row, col, w, h, z });
const board = (laws: Partial<Laws> = {}, more: { blackHoles?: Square[]; missing?: Square[] } = {}): Ruleset =>
  ({ ...CLASSIC_RULES, laws: makeLaws(laws), ...more });
const start = (rules: Ruleset, pieces: Piece[], first: Player = 'dark'): Match => new Match({ rules, pieces, first });
const DARK = piece('D', 'cabeza', 'dark', 0, 0), LIGHT = piece('L', 'cabeza', 'light', 9, 9);

/** Everything a match knows, so that two moments of a game can be compared whole. */
const state = (m: Match) => structuredClone({
  pieces: m.pieces, player: m.player, status: m.status, turns: m.turns, steps: m.steps, turnStart: m.turnStart,
  budget: m.budget, left: m.left, canUndo: m.canUndo, dark: m.habits('dark'), light: m.habits('light'),
});
type State = ReturnType<typeof state>;

interface Event { was: State; played: Played; from: Player }

/** A random game under random rules, told step by step; turns end by themselves or by choice. */
function* game(seed: number, longest = 60): Generator<{ m: Match; event: Event | null }> {
  const s = scenario(seed, { maxSize: 9 }), rand = rng(seed ^ 0x5a5a), laws = { ...s.rules.laws, punto: rand() < 0.4 };
  const m = new Match({ rules: { ...s.rules, laws }, pieces: s.pieces, first: rand() < 0.5 ? 'dark' : 'light' });
  for (let k = 0; k < longest && m.playing; k++) {
    const all = m.pieces.flatMap((p) => m.moves(p.id));
    const last = m.steps.at(-1), back = last && all.filter((x) => x.id === last.id && x.to.row === last.from.row && x.to.col === last.from.col && x.to.z === last.from.z);
    const rare = all.filter((x) => x.pushes.length || x.teleports || (x.crushes && k > 15));
    const home = all.filter((x) => k > 15 && x.from.type === 'cabeza' && Math.abs(x.to.row - goalRow(m.rules, m.player)) < Math.abs(x.from.row - goalRow(m.rules, m.player)));
    const pool = home.length && rand() < 0.25 ? home : back?.length && rand() < 0.3 ? back : rare.length && rand() < 0.4 ? rare : all.filter((x) => !x.crushes || k > 25);
    const pick = pool[Math.floor(rand() * pool.length)];
    if (!pick || (last && rand() < 0.15)) {
      if (!m.endTurn()) return;
      yield { m, event: null };
      continue;
    }
    const was = state(m), from = m.player, played = m.play(pick.id, pick.key, rand() < 0.8 ? {} : { refund: false })!;
    if (m.playing && played.turnOver) m.endTurn('spent');
    yield { m, event: { was, played, from } };
  }
}

const SEEDS = Array.from({ length: 120 }, (_, k) => 7000 + k);

describe('a turn', () => {
  it('spends its points, goes on while anything can move, and hands over', () => {
    const m = start(CLASSIC_RULES, classicOpening(10, 10));
    expect([m.budget, m.left, m.player]).toEqual([2, 2, 'dark']);
    expect(m.endTurn()).toBe(false);
    const id = 'dark-flaco', first = m.moves(id)[0]!;
    expect(m.play(id, first.key)).toMatchObject({ refunded: false, turnOver: false, unused: 0 });
    expect([m.left, m.spent, m.movedIds]).toEqual([1, 1, [id]]);
    expect(m.play('light-cabeza', N)).toBeNull();
    expect(m.play('nobody', N)).toBeNull();
    // One piece a turn in the classic game.
    expect(m.pieces.filter((p) => m.mayUse(p.id)).map((p) => p.id)).toEqual([id]);
    expect(m.endTurn()).toBe(true);
    expect([m.player, m.left, m.turns.length, m.turns[0]!.end]).toEqual(['light', 2, 1, 'chosen']);
  });

  it('an Opa needs both points, and what no move can use is counted as unused', () => {
    const m = start(CLASSIC_RULES, [DARK, LIGHT, piece('o', 'opa', 'dark', 4, 4, 2, 2, 2), piece('t', 'turrito', 'dark', 7, 7)]);
    expect(m.play('o', E)).toMatchObject({ turnOver: true, unused: 0 });
    expect(m.left).toBe(0);
    m.undoTurn();
    // Boxed in after one step: the other point has nowhere to go.
    const walled = start({ ...CLASSIC_RULES, missing: [[2, 4], [3, 3], [3, 5], [2, 3], [2, 5], [4, 3], [4, 5], [5, 4]].map(([row, col]) => ({ row: row!, col: col! })) },
      [DARK, LIGHT, piece('t', 'turrito', 'dark', 4, 4)]);
    walled.play('t', N);
    expect(walled.canContinue).toBe(true);
    expect(walled.play('t', S)).toMatchObject({ refunded: true, turnOver: false });
    const three = start({ ...board({ threeActions: true }), missing: walled.rules.missing }, [DARK, LIGHT, piece('o', 'opa', 'dark', 5, 6, 2, 2, 2)]);
    expect(three.play('o', E)).toMatchObject({ turnOver: true, unused: 1 });
  });

  it('shares its points between as many pieces as the laws allow', () => {
    for (const [laws, most] of [[{}, 1], [{ splitMovement: true }, 2], [{ splitThree: true }, 3]] as const) {
      const m = start(board({ ...laws, threeActions: true }), [DARK, LIGHT, ...[1, 3, 5, 7].map((c) => piece(`t${c}`, 'turrito', 'dark', 4, c))]);
      let moved = 0;
      for (const c of [1, 3, 5, 7]) if (m.play(`t${c}`, S)) moved++;
      expect(moved).toBe(most);
      // The ones that have moved may go on.
      if (m.left) expect(m.mayUse('t1')).toBe(true);
      expect(m.mayUse('t7')).toBe(false);
    }
  });

  it('is one point short for the opener under the Punto law, before and after taking it back', () => {
    const m = start(board({ punto: true }), [DARK, LIGHT, piece('o', 'opa', 'dark', 4, 4, 2, 2, 2)]);
    expect([m.budget, m.moves('o').length]).toEqual([1, 0]);
    expect(m.play('D', S)).toMatchObject({ turnOver: true, unused: 0 });
    m.endTurn('spent');
    expect(m.budget).toBe(2);
    m.play('L', W); m.play('L', W); m.endTurn('spent');
    expect(m.budget).toBe(2);
    m.undoTurn('dark');
    expect([m.budget, m.left, m.player]).toEqual([1, 1, 'dark']);
  });

  it('pushes into a black hole whatever stands on one square, however tall, and nothing wider', () => {
    // A slide pushes one square. A roll lands two squares on, and pushes what stands in its farther half one square past it.
    for (const [key, at, hole, far] of [[SLIDE + E, 4, 5, 4], [E, 5, 6, 3]] as const) {
      const rules = board({ blackHoleSquares: true, slide: true, shoving: true, shoveOnRolls: true, threeActions: true }, { blackHoles: [{ row: 4, col: hole }, { row: 5, col: far }] });
      const push = (type: PieceType, w: number, h: number, z: number) => start(rules, [DARK, LIGHT, piece('o', 'opa', 'dark', 3, 2, 2, 2, 2), piece('p', type, 'light', 4, at, w, h, z)]).moves('o').find((m) => m.key === key)?.pushes ?? null;
      const through = [{ id: 'p', row: 5, col: far - 1, through: true }];
      for (const [type, z] of [['turrito', 1], ['flaco', 2], ['block1x3', 3], ['block1x4', 4]] as const) expect(push(type, 1, 1, z), `${type}, ${z} high`).toEqual(through);
      for (const [type, h] of [['flaco', 2], ['block1x3', 3], ['block1x4', 4]] as const) expect(push(type, 1, h, 1), `${type} lying across`).toBeNull();
    }
  });

  it('is over once a piece has gone through a black hole, whatever is left of it', () => {
    const holes = [{ row: 4, col: 2 }, { row: 5, col: 7 }];
    const m = start(board({ blackHoleSquares: true, splitMovement: true, threeActions: true }, { blackHoles: holes }), [DARK, LIGHT, piece('t', 'turrito', 'dark', 3, 2), piece('u', 'turrito', 'dark', 7, 1)]);
    const played = m.play('t', S)!;
    expect(played).toMatchObject({ refunded: false, turnOver: true, unused: 0, step: { teleports: true, to: { row: 4, col: 7 } } });
    expect([m.left, m.canContinue, m.mayUse('t'), m.mayUse('u')]).toEqual([2, false, false, false]);
    expect(m.play('t', S)).toBeNull();
    expect(m.play('u', S)).toBeNull();
    m.undoStep();
    expect([m.left, m.mayUse('u')]).toEqual([3, true]);
    m.redo();
    expect(m.mayUse('t')).toBe(false);
    expect(m.endTurn('spent')).toBe(true);
  });
});

describe('taking a step back by moving', () => {
  const turrito = piece('t', 'turrito', 'dark', 4, 4);

  it('gives back every point since the board last stood so', () => {
    const m = start(board({ threeActions: true }), [DARK, LIGHT, turrito]);
    m.play('t', E);
    const was = state(m);
    m.play('t', E);
    expect(m.play('t', W)).toMatchObject({ refunded: true, turnOver: false });
    expect(state(m)).toEqual(was);
    expect(m.play('t', W)).toMatchObject({ refunded: true });
    expect([m.left, m.steps, m.endTurn()]).toEqual([3, [], false]);
  });

  it('but not for the computer, whose plan counts on its points', () => {
    const m = start(CLASSIC_RULES, [DARK, LIGHT, turrito]);
    m.play('t', E, { refund: false });
    expect(m.play('t', W, { refund: false })).toMatchObject({ refunded: false, turnOver: true });
    expect([m.left, m.steps.length, m.endTurn('spent')]).toEqual([0, 2, true]);
  });

  it('nor once something was pushed or crushed', () => {
    const flaco = piece('f', 'flaco', 'dark', 4, 4, 1, 2, 1), laws = { threeActions: true, shoving: true };
    const m = start(board(laws), [DARK, LIGHT, flaco, piece('t', 'turrito', 'light', 3, 4)]);
    expect(m.play('f', N)).toMatchObject({ step: { cost: 2, pushes: [{ id: 't', row: 2, col: 4, through: false }] } });
    expect(m.play('f', S)).toMatchObject({ refunded: false, turnOver: true });
    expect([m.piece('f'), m.left]).toEqual([flaco, 0]);

    const n = start(board({ threeActions: true }), [DARK, LIGHT, turrito, piece('L2', 'cabeza', 'light', 4, 5)]);
    expect(n.play('t', E)).toMatchObject({ step: { crushes: 'L2' }, turnOver: false });
    expect(n.play('t', W)).toMatchObject({ refunded: false });
    expect([n.piece('t'), n.left, n.pieces.length]).toEqual([turrito, 1, 3]);
  });
});

describe('the end of a game', () => {
  it('comes with the last Cabeza crushed, not the first', () => {
    const m = start(CLASSIC_RULES, [DARK, LIGHT, piece('t', 'turrito', 'dark', 4, 4), piece('L2', 'cabeza', 'light', 4, 5)]);
    expect(m.play('t', E)).toMatchObject({ step: { crushes: 'L2' }, turnOver: false });
    expect(m.playing).toBe(true);
    m.undoTurn();
    const n = start(CLASSIC_RULES, m.pieces.filter((p) => p !== LIGHT));
    expect(n.play('t', E)).toMatchObject({ turnOver: true, unused: 0 });
    expect(n.status).toEqual({ kind: 'won', winner: 'dark', reason: 'crush' });
    expect(n.turns.at(-1)).toMatchObject({ player: 'dark', end: 'won' });
    expect([n.play('t', E), n.endTurn(), n.mayUse('t')]).toEqual([null, false, false]);
  });

  it('or with either Cabeza of a side home, by its own step', () => {
    for (const id of ['A', 'B']) {
      const m = start(CLASSIC_RULES, [piece('A', 'cabeza', 'light', 1, 2), piece('B', 'cabeza', 'light', 1, 6), piece('d', 'cabeza', 'dark', 5, 5)], 'light');
      expect(m.play(id, N)).toMatchObject({ turnOver: true });
      expect(m.status).toEqual({ kind: 'won', winner: 'light', reason: 'goal' });
      m.undoStep();
      expect([m.status.kind, m.player, m.piece(id)!.row]).toEqual(['playing', 'light', 1]);
    }
    // Pushed over the line does not count.
    const m = start(board({ shoving: true, threeActions: true }), [piece('d', 'cabeza', 'dark', 8, 4), piece('l', 'cabeza', 'light', 5, 5), piece('f', 'flaco', 'dark', 6, 4, 1, 2, 1)]);
    const shove = m.moves('f').find((x) => x.pushes.some((p) => p.id === 'd'));
    expect(shove?.pushes[0]).toMatchObject({ id: 'd', row: 9 });
    m.play('f', shove!.key);
    expect(m.playing).toBe(true);
  });

  const cell = [[0, 1], [1, 0], [1, 1]].map(([row, col]) => ({ row: row!, col: col! }));

  const blocked = (winner: Player) => ({ kind: 'won', winner, reason: 'blocked' });

  it('a side with no legal move when its turn comes has lost, even on the first turn', () => {
    const m = start({ ...CLASSIC_RULES, missing: cell }, [DARK, LIGHT, piece('t', 'turrito', 'light', 5, 5)]);
    expect([m.status, m.playing, m.canContinue, m.canUndo, m.undoStep()]).toEqual([blocked('light'), false, false, false, null]);
    expect(start(m.rules, [...m.pieces], 'light').status).toEqual({ kind: 'playing' });
  });

  it('not before its turn comes, and not if any of its pieces can still move', () => {
    // The last way out for the dark Cabeza in the corner is (1, 1).
    const walls = { ...CLASSIC_RULES, missing: cell.slice(0, 2) }, all = [DARK, LIGHT, piece('t', 'turrito', 'light', 3, 1)];
    const m = start(walls, all, 'light'), n = start(walls, [...all, piece('d', 'turrito', 'dark', 6, 6)], 'light');
    for (const x of [m, n]) { x.play('t', N); expect(x.play('t', N)).toMatchObject({ turnOver: true }); expect(x.status).toEqual({ kind: 'playing' }); }
    const open = state(m);
    m.endTurn('spent'); n.endTurn('spent');
    expect([m.status, n.status]).toEqual([blocked('light'), { kind: 'playing' }]);
    expect(m.turns.map((t) => [t.player, t.end])).toEqual([['light', 'spent']]);
    const over = state(m);
    // Taken back and played again, by the step and by the turn, from either side.
    expect([m.undoStep()?.id, m.status, m.player, m.left]).toEqual(['t', { kind: 'playing' }, 'light', 1]);
    m.redo(); expect(state(m)).toEqual(over);
    for (const who of [undefined, 'light'] as const) { expect([m.undoTurn(who).length, m.status, m.player]).toEqual([2, { kind: 'playing' }, 'light']); m.redo(); expect(state(m)).toEqual(over); }
    m.undoStep(); m.play('t', N); expect([state(m), m.canRedo]).toEqual([open, false]);
  });

  it('or is called off, and can be taken up again', () => {
    const m = start(CLASSIC_RULES, classicOpening(10, 10));
    m.play('dark-flaco', m.moves('dark-flaco')[0]!.key);
    const was = state(m);
    m.abandon();
    expect([m.status, m.steps, m.turns.at(-1)!.end]).toEqual([{ kind: 'ended' }, [], 'abandoned']);
    expect([m.canContinue, m.endTurn(), m.canRedo]).toEqual([false, false, false]);
    m.abandon();
    expect(m.turns.length).toBe(1);
    m.undoStep();
    expect([m.status.kind, m.pieces, m.left]).toEqual(['playing', m.opening, 2]);
    m.redo();
    expect(state(m)).toEqual(was);
    m.endTurn();
    m.abandon();
    expect([m.status.kind, m.turns.length, m.canUndo]).toEqual(['ended', 1, true]);
  });
});

describe('random games under random rules', () => {
  it('keep to the points, the pieces and the reasons for a refund or a win', () => {
    const seen = { steps: 0, refunds: 0, holes: 0, pushes: 0, crushes: 0, crushWins: 0, goalWins: 0, split: 0, unused: 0 };
    for (const seed of SEEDS) for (const { m, event } of game(seed)) {
      const told = `seed ${seed}, turn ${m.turns.length}`;
      if (!event) continue;
      const { was, played, from } = event, { step } = played, after = applyMove(was.pieces, step);
      seen.steps++;
      expect(m.pieces, told).toEqual(after);
      expect(step.cost, told).toBeLessThanOrEqual(was.left);
      expect(new Set([...was.steps.map((s) => s.id), step.id]).size, told).toBeLessThanOrEqual(piecesPerTurn(m.rules.laws));
      expect(was.steps.some((s) => s.teleports), told).toBe(false);
      if (new Set(was.steps.map((s) => s.id)).size > 1) seen.split++;
      if (step.teleports) seen.holes++;
      if (step.pushes.length) seen.pushes++;
      if (step.crushes) seen.crushes++;
      if (played.unused) seen.unused++;

      const boards = [...was.steps.map((s) => s.before), was.pieces], at = boards.findIndex((b) => sameBoard(b, after));
      const foe = opponentOf(from), crushed = !after.some((p) => p.type === 'cabeza' && p.owner === foe);
      const home = step.to.type === 'cabeza' && step.to.row === goalRow(m.rules, from);
      expect(m.status, told).toEqual(crushed || home ? { kind: 'won', winner: from, reason: crushed ? 'crush' : 'goal' } : { kind: 'playing' });
      if (crushed) seen.crushWins++; else if (home) seen.goalWins++;
      if (played.refunded) {
        seen.refunds++;
        expect(at, told).toBeGreaterThanOrEqual(0);
        expect(m.steps, told).toEqual(was.steps.slice(0, at));
        expect(m.left, told).toBe(was.budget - was.steps.slice(0, at).reduce((n, s) => n + s.cost, 0));
      } else {
        const log = m.steps.length ? m.steps : m.turns.at(-1)!.steps;
        expect(log, told).toEqual([...was.steps, step]);
        expect(played.turnOver, told).toBe(!m.playing || !m.steps.length);
      }
    }
    console.log(seen);
    for (const [what, n] of Object.entries(seen)) expect(n, what).toBeGreaterThan(5);
  }, 60_000);

  it('gives a refund exactly when a quiet move brings an earlier board back', () => {
    let given = 0;
    for (const seed of SEEDS) for (const { m } of game(seed, 25)) {
      if (!m.playing || !m.steps.length) continue;
      const was = m.steps.map((x) => x.before);
      for (const move of m.pieces.flatMap((p) => m.moves(p.id))) {
        const copy = start(m.rules, [...m.steps[0]!.before], m.player);
        if (copy.budget !== m.budget) break;
        for (const x of m.steps) copy.play(x.id, x.key, { refund: false });
        const played = copy.play(move.id, move.key)!, back = was.some((b) => sameBoard(b, applyMove(m.pieces, move)));
        expect(played.refunded, `seed ${seed}`).toBe(back && !move.crushes && !move.pushes.length && copy.playing);
        if (played.refunded) given++;
      }
    }
    expect(given).toBeGreaterThan(100);
  }, 60_000);

  it('come back whole by undoing and redoing, step by step and turn by turn', () => {
    let steps = 0, turns = 0;
    for (const seed of SEEDS) {
      let m: Match | null = null;
      /** The match as it stood before each step still on record, and before each turn. */
      const before: State[] = [];
      for (const t of game(seed)) {
        m = t.m;
        if (!t.event) continue;
        before.push(t.event.was);
        const kept = m.turns.reduce((n, x) => n + x.steps.length, 0) + m.steps.length;
        before.length = kept;
      }
      const end = state(m!), opening = before[0];

      const states = [end];
      for (let step; (step = m!.undoStep());) {
        const now = state(m!);
        expect(now, `seed ${seed}, step ${before.length - 1}`).toEqual(before.pop());
        expect(step.before).toEqual(now.pieces);
        states.push(now);
        steps++;
      }
      expect([before.length, m!.canUndo]).toEqual([0, false]);
      for (states.pop(); states.length; states.pop()) {
        expect(m!.redo().length).toBe(1);
        expect(state(m!), `seed ${seed}, redo to ${states.length}`).toEqual(states.at(-1));
      }
      expect(m!.canRedo).toBe(false);

      const whole = [end];
      while (m!.canUndo) {
        const undone = m!.undoTurn();
        if (undone.length) expect(undone.at(-1)!.before).toEqual(m!.pieces);
        whole.push(state(m!));
        turns++;
      }
      if (opening) expect(state(m!)).toEqual(opening);
      while (m!.canRedo) m!.redo();
      expect(state(m!), `seed ${seed}`).toEqual(end);
    }
    console.log(`${steps} steps and ${turns} turns taken back and played again`);
    expect(steps).toBeGreaterThan(3000);
  }, 90_000);

  it('undoes back to the last turn of the player who asks', () => {
    for (const seed of SEEDS.slice(0, 60)) {
      /** The match as each of its turns began. */
      const began: State[] = [];
      for (const { m, event } of game(seed, 40)) {
        if (event && !event.was.steps.length) began[event.was.turns.length] = event.was;
        if (!event || !m.turns.length) continue;
        for (const you of ['dark', 'light'] as const) {
          const last = [...m.turns, { player: m.player, steps: m.steps }].reduce((at, t, i) => (t.player === you && t.steps.length ? i : at), -1);
          if (last < 0) continue;
          const now = state(m);
          m.undoTurn(you);
          expect(state(m), `seed ${seed} ${you}`).toEqual(began[last]);
          while (m.canRedo) m.redo();
          expect(state(m), `seed ${seed} ${you}`).toEqual(now);
        }
      }
    }
  }, 60_000);

  it('forget what was undone as soon as something else is played', () => {
    for (const change of [(m: Match) => m.play('u', E), (m: Match) => m.endTurn(), (m: Match) => m.abandon()]) {
      const m = start(board({ splitMovement: true }), [DARK, LIGHT, piece('t', 'turrito', 'dark', 4, 4), piece('u', 'turrito', 'dark', 6, 4)]);
      m.play('t', E); m.play('u', S);
      m.undoStep();
      expect(m.canRedo).toBe(true);
      change(m);
      expect([m.canRedo, m.redo()]).toEqual([false, []]);
    }
  });
});

describe('what the computer is told of its own play', () => {
  /** Kept up turn by turn, the way the original's page does it, instead of read off the record. */
  it('agrees with a running count, also after going back', () => {
    for (const seed of SEEDS) {
      const count: Record<Player, Habits> = { dark: none(), light: none() }, kept: { habits: Record<Player, Habits>; turns: number }[] = [];
      let turns = 0, m: Match | null = null;
      for (const t of game(seed)) {
        m = t.m;
        for (; turns < m.turns.length; turns++) {
          const { player, steps, start: from } = m.turns[turns]!, h = count[player], ids = new Set(steps.map((s) => s.id));
          const places: Habits['recentPlaces'] = {};
          for (const p of from) if (p.owner === player) places[p.id] = [...(h.recentPlaces[p.id] ?? []), p].slice(-3);
          for (const id in h.recentPlaces) places[id] ??= h.recentPlaces[id]!;
          count[player] = {
            turnIndex: 0, cabezaStreak: steps.some((s) => s.from.type === 'cabeza') ? h.cabezaStreak + 1 : 0,
            pieceStreaks: Object.fromEntries([...ids].map((id) => [id, (h.pieceStreaks[id] ?? 0) + 1])), recentPlaces: places,
          };
          kept.push({ habits: structuredClone(count), turns: turns + 1 });
        }
      }
      if (!m) continue;
      for (let entry; (entry = kept.pop()) && m.turns.length === entry.turns;) {
        for (const side of ['dark', 'light'] as const) {
          const { recentPlaces, ...rest } = m.habits(side), want = entry.habits[side];
          expect(rest, `seed ${seed}`).toEqual({ turnIndex: entry.turns, cabezaStreak: want.cabezaStreak, pieceStreaks: want.pieceStreaks });
          // A piece that has been crushed keeps its old places here a little longer; nobody asks for them.
          for (const p of m.pieces) if (p.owner === side) expect(recentPlaces[p.id], `seed ${seed}`).toEqual(want.recentPlaces[p.id]);
        }
        m.undoTurn();
        if (m.steps.length) m.undoTurn();
      }
    }
  }, 60_000);

  it('repeats of Cabeza moves end with a turn that moves something else', () => {
    const m = start(CLASSIC_RULES, [piece('D', 'cabeza', 'dark', 2, 2), LIGHT, piece('t', 'turrito', 'dark', 4, 4)]);
    const turn = (id: string, key: number) => { m.play(id, key); m.endTurn(); };
    turn('D', SE); turn('L', W); turn('D', E);
    expect(m.habits('dark')).toMatchObject({ turnIndex: 3, cabezaStreak: 2, pieceStreaks: { D: 2 } });
    turn('L', E); turn('t', E);
    expect(m.habits('dark')).toMatchObject({ turnIndex: 5, cabezaStreak: 0, pieceStreaks: { t: 1 } });
    expect(m.habits('dark').recentPlaces['D']!.map((p) => p.col)).toEqual([2, 3, 4]);
    m.undoStep();
    expect(m.habits('dark')).toMatchObject({ turnIndex: 4, cabezaStreak: 2 });
  });
});

function none(): Habits { return { turnIndex: 0, cabezaStreak: 0, pieceStreaks: {}, recentPlaces: {} }; }
