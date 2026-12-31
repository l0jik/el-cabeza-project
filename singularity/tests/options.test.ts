import { describe, expect, it } from 'vitest';
// @ts-expect-error untyped original source
import * as selections from '../../themes/rules-selections.js';
import { Position } from '../src/core/position';
import { CLASSIC_RULES } from '../src/core/types';
import type { Laws, Piece, PieceType, Ruleset, Square } from '../src/core/types';
import { Match } from '../src/game/match';
import {
  CLASSIC_OPTIONS, DEFAULT_OPTIONS, OPTIONS, OPTION_TEXT, adjust, allRulesOn, asDealt, change, effective, fillSpots, fit, isClassic, isDealt, normalise,
  rerollAll, rerollSpots, resolve, rulesKey, setAllRules, spotProblem, squaresOf, startRows, summary, warnings,
} from '../src/game/options';
import type { GameOptions, OptionId, OptionInfo, OptionValue, RuleId, Spot, Start } from '../src/game/options';
import { cabezaInDanger, classicOpening, mirrorPiece, mirrorSquare, safeToOpen } from '../src/game/setup';
import { novaMix } from '../src/opening/mix';
import { rng } from './support/original';

const theirs = selections as Record<string, any>;
const RULE_IDS = theirs.LAW_OPTIONS.map((l: any) => l.key).filter((k: string) => k !== 'blackHoleSquares') as RuleId[];
/** The 1×4 came after the original. */
const KNOWN = OPTIONS.filter((o) => o.id !== 'block1x4');
const PIECE_IDS = theirs.PIECE_OPTIONS.map((p: any) => p.key) as PieceType[];
const seeded = () => rng(1);
const set = (o: GameOptions, values: Partial<GameOptions>, random = seeded()): GameOptions =>
  (Object.entries(values) as [OptionId, any][]).reduce((q, [id, v]) => change(q, id, v, random), o);
const mark = (row: number, col: number): Spot => ({ row, col, random: false });

/** The same options as the original's selection. */
const toTheirs = (o: GameOptions) => ({
  counts: Object.fromEntries(PIECE_IDS.map((id) => [id, o[id]])),
  laws: { ...Object.fromEntries(RULE_IDS.map((id) => [id, o[id]])), blackHoleSquares: o.blackHoleSquares },
  shove: { onRolls: o.shoveOnRolls, own: o.shoveOwn, chain: o.shoveChain, v: 2 },
  rows: o.rows, cols: o.cols,
  missing: o.missingSquares, missingCount: o.missingPairs, missingSpots: o.missingSpots.map((s) => ({ ...s })),
  holeSets: o.holeSets, holeSpots: o.holeSpots.map((s) => ({ ...s })), holeAnyExit: o.holeAnyExit,
  pivotPastEdge: o.pivotEdge === 'swing', pivotStopPastEdge: o.pivotEdge === 'stop',
  random: o.opening === 'shuffled', halfStart: o.opening === 'shuffled' && o.openingDepth === 'half',
});
/** And back again. */
const fromTheirs = (sel: any) => normalise({
  ...sel.counts, ...sel.laws, shoveOnRolls: sel.shove.onRolls, shoveOwn: sel.shove.own, shoveChain: sel.shove.chain,
  rows: sel.rows, cols: sel.cols, missingSquares: sel.missing, missingPairs: sel.missingCount, missingSpots: sel.missingSpots,
  holeSets: sel.holeSets, holeSpots: sel.holeSpots, holeAnyExit: sel.holeAnyExit,
  pivotEdge: theirs.pivotEdgeOf(sel), opening: sel.random || sel.halfStart ? 'shuffled' : 'standard', openingDepth: sel.halfStart ? 'half' : 'home',
}).options;

function anyValue(info: OptionInfo, o: GameOptions, random: () => number): OptionValue {
  const upTo = (n: number) => Math.floor(random() * (n + 1));
  switch (info.kind) {
    case 'toggle': return random() < 0.5;
    case 'choice': return info.choices[upTo(info.choices.length - 1)] as OptionValue;
    case 'number': return info.group === 'pieces' ? info.min + upTo(random() < 0.5 ? 0 : 2 - info.min) : info.min + upTo(info.max - info.min);
    case 'squares': return Array.from({ length: upTo(2) }, () => mark(upTo(o.rows - 1), upTo(o.cols - 1)));
  }
}
function anyOptions(random: () => number): GameOptions {
  let o = DEFAULT_OPTIONS;
  for (let i = 0; i < 30; i++) {
    const info = KNOWN[Math.floor(random() * KNOWN.length)]!;
    o = change(o, info.id, anyValue(info, o, random) as never, random);
  }
  return o;
}

const covers = (p: Piece, s: Square) => s.row >= p.row && s.row < p.row + p.h && s.col >= p.col && s.col < p.col + p.w;
function checkStart(o: GameOptions, rules: Ruleset, pieces: readonly Piece[]): void {
  const { rows, cols } = rules, depth = startRows(o);
  for (const id of PIECE_IDS) for (const side of ['dark', 'light']) {
    expect(pieces.filter((p) => p.type === id && p.owner === side).length, id).toBe(o[id]);
  }
  const used = new Set<number>();
  for (const p of pieces) {
    expect(pieces).toContainEqual(mirrorPiece(p, rows, cols));
    for (let r = p.row; r < p.row + p.h; r++) for (let c = p.col; c < p.col + p.w; c++) {
      expect(r >= 0 && r < rows && c >= 0 && c < cols && !used.has(r * cols + c)).toBe(true);
      used.add(r * cols + c);
    }
    // The classic Opa reaches one row past the home rows.
    if (p.owner === 'dark') expect(p.row + p.h).toBeLessThanOrEqual(Math.max(3, depth));
  }
  const special = [...rules.blackHoles, ...rules.missing];
  expect(new Set(special.map((s) => s.row * cols + s.col)).size).toBe(special.length);
  for (const s of special) {
    expect(special).toContainEqual(mirrorSquare(s, rows, cols));
    expect(pieces.some((p) => covers(p, s))).toBe(false);
  }
}

describe('the options', () => {
  it('start from the original\'s defaults, limits and names', () => {
    expect(fromTheirs(theirs.defaultSelections())).toEqual(DEFAULT_OPTIONS);
    expect(fromTheirs(theirs.standardSelections())).toEqual(CLASSIC_OPTIONS);
    expect(DEFAULT_OPTIONS.closedCorners).toBe(false);
    for (const p of theirs.PIECE_OPTIONS) {
      expect(OPTIONS.find((o) => o.id === p.key)).toMatchObject({ min: p.min, max: p.max, default: p.def, group: 'pieces' });
      expect(OPTION_TEXT[p.key as PieceType].label).toBe(p.name);
    }
    for (const l of theirs.LAW_OPTIONS) expect(OPTION_TEXT[l.key as RuleId].label).toBe(l.name);
    expect(KNOWN.filter((o) => o.group === 'pieces').map((o) => o.id)).toEqual(PIECE_IDS);
  });

  it('are all described, once each, down to every value of a choice', () => {
    const ids = OPTIONS.map((o) => o.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(Object.keys(OPTION_TEXT).sort()).toEqual([...ids].sort());
    for (const o of OPTIONS) {
      expect(OPTION_TEXT[o.id].text).toMatch(/\.$/);
      if (o.kind === 'choice') expect(Object.keys(OPTION_TEXT[o.id].values ?? {})).toEqual(o.choices);
    }
  });

  it('can each be reached from the menu, with every value, and then change the game', () => {
    for (const info of OPTIONS) {
      const values = (info.kind === 'toggle' ? [true, false]
        : info.kind === 'choice' ? info.choices : info.kind === 'number' ? [info.min, info.max] : [[mark(4, 1)]]) as OptionValue[];
      for (const value of values) {
        let o = DEFAULT_OPTIONS;
        for (const d of info.dependsOn ?? []) o = change(o, d.id, d.is[0] as never, seeded());
        o = change(o, info.id, value as never, seeded());
        expect(o[info.id], info.id).toEqual(value);
        expect(normalise(o).unavailable.filter((u) => u.id === info.id && u.code === 'needs')).toEqual([]);
        if (info.kind !== 'squares' && value !== CLASSIC_OPTIONS[info.id] && value !== 'byHand') {
          expect(summary(o), info.id).toContainEqual({ id: info.id, value });
        }
      }
    }
  });
});

describe('changing them', () => {
  it('drags the same other rules along as the original\'s switches', () => {
    const random = rng(5);
    for (let game = 0; game < 40; game++) {
      let o = DEFAULT_OPTIONS;
      const sel = toTheirs(o) as any;
      for (let i = 0; i < 25; i++) {
        const at = Math.floor(random() * (RULE_IDS.length + 2));
        if (at < RULE_IDS.length) {
          const id = RULE_IDS[at]!;
          o = change(o, id, !o[id], random);
          theirs.toggleLaw(sel, id);
        } else if (at === RULE_IDS.length) {
          if (!o.shoving) continue;
          o = change(o, 'shoveOnRolls', !o.shoveOnRolls, random);
          theirs.setShove(sel, 'onRolls', !sel.shove.onRolls);
        } else {
          const on = !allRulesOn(o);
          expect(theirs.allLawsOn(sel)).toBe(!on);
          o = setAllRules(o, on);
          theirs.setAllLaws(sel, on);
        }
        expect(toTheirs(o).laws).toEqual(sel.laws);
        expect(toTheirs(o).shove).toEqual(sel.shove);
      }
    }
  });

  it('keeps marked squares, moves rolled ones, and leaves a set of holes its colour', () => {
    let o = set(DEFAULT_OPTIONS, { blackHoleSquares: true, holeSets: 2, missingSquares: true, missingPairs: 5 });
    expect([o.holeSpots.length, o.missingSpots.length]).toEqual([2, 5]);
    o = change(o, 'holeSpots', [o.holeSpots[0]!, mark(4, 0)], seeded());
    const again = rerollAll(o, rng(77));
    expect(again.holeSpots[1]).toEqual(mark(4, 0));
    expect(again.holeSpots[0]).not.toEqual(o.holeSpots[0]);
    expect(change(o, 'holeSets', 1, seeded()).holeSpots).toEqual([mark(4, 0)]);
    // Off the board after shrinking it: rolled anew.
    const small = change(change(o, 'holeSpots', [mark(4, 9), mark(4, 0)], seeded()), 'cols', 8, rng(3));
    expect(small.holeSpots.every((s) => s.col < 8)).toBe(true);
    expect(small.holeSpots).toHaveLength(2);
    const allMarked = { ...o, holeSpots: [mark(4, 0), mark(4, 3)] };
    expect(rerollSpots(normalise(allMarked).options, 'hole', rng(4)).holeSpots.every((s) => s.random)).toBe(true);
  });

  it('refuses the squares the original refuses, and a hole beside its own partner', () => {
    const random = rng(9), seen = new Set<string>();
    for (let n = 0; n < 60; n++) {
      const o = anyOptions(random), sel = toTheirs(o);
      for (const kind of ['missing', 'hole'] as const) {
        const others = (kind === 'hole' ? o.holeSpots : o.missingSpots).slice(1);
        for (let row = -1; row <= o.rows; row++) for (let col = -1; col <= o.cols; col++) {
          const mine = spotProblem(o, kind, { row, col }, others), known = theirs.spotProblem(sel, kind, row, col, others);
          if (mine) seen.add(mine);
          if (mine === known || mine === 'repeat') continue;
          const twin = mirrorSquare({ row, col }, o.rows, o.cols);
          expect([mine, known, Math.max(Math.abs(twin.row - row), Math.abs(twin.col - col))]).toEqual(['near', null, 1]);
        }
      }
    }
    expect([...seen].sort()).toEqual(['backRow', 'centre', 'near', 'off', 'repeat', 'taken', 'wall']);
  });
});

describe('normalising', () => {
  it('makes something valid of anything, and leaves that alone', () => {
    expect(normalise(undefined).options).toEqual(DEFAULT_OPTIONS);
    expect(normalise({ rows: 99, cols: '7', opa: -3, cabeza: 0, pivotEdge: 'up', missingSpots: [null, { row: 1 }], extra: 1 }).options)
      .toEqual({ ...DEFAULT_OPTIONS, rows: 20, opa: 0 });
    const random = rng(21);
    for (let n = 0; n < 400; n++) {
      // Values thrown together with no regard for one another.
      const raw = Object.fromEntries(OPTIONS.map((i) => [i.id, anyValue(i, { ...DEFAULT_OPTIONS, rows: 8, cols: 8 }, random)]));
      const once = normalise(raw), twice = normalise(once.options);
      expect(twice).toEqual(once);
      const stored = JSON.parse(JSON.stringify(once.options));
      expect(stored).toEqual(once.options);
      const o = once.options;
      expect(o.splitThree && (o.splitMovement || !o.threeActions)).toBe(false);
      expect(o.shoving && !o.shoveOnRolls && !o.slide).toBe(false);
      for (const kind of ['missing', 'hole'] as const) {
        if (!(kind === 'hole' ? o.blackHoleSquares : o.missingSquares)) continue;
        const spots = kind === 'hole' ? o.holeSpots : o.missingSpots;
        spots.forEach((s, i) => expect(spotProblem(o, kind, s, spots.filter((_, j) => j !== i))).toBeNull());
      }
    }
  });

  it('says why an option is out of reach', () => {
    const reasons = (o: GameOptions) => normalise(o).unavailable;
    expect(reasons(DEFAULT_OPTIONS)).toContainEqual({ id: 'shoveChain', code: 'needs', needs: 'shoving' });
    expect(reasons(set(DEFAULT_OPTIONS, { blackHoleSquares: true }))).toContainEqual({ id: 'holeAnyExit', code: 'needs', needs: 'holeSets' });
    expect(reasons(set(DEFAULT_OPTIONS, { rayo: 1 }))).toContainEqual({ id: 'opening', value: 'standard', code: 'customArmy' });
    expect(reasons(set(DEFAULT_OPTIONS, { missingSquares: true, missingSpots: [mark(0, 5)] })))
      .toContainEqual({ id: 'opening', value: 'standard', code: 'squaresInTheWay' });
    const tiny = set(DEFAULT_OPTIONS, { rows: 6, cols: 6, blackHoleSquares: true, holeSets: 2 });
    expect(tiny).toMatchObject({ blackHoleSquares: true, holeSets: 1 });
    expect(reasons(tiny)).toContainEqual({ id: 'holeSets', value: 2, code: 'noRoom' });
    const crowded = set(DEFAULT_OPTIONS, {
      rows: 6, cols: 6, missingSquares: true, missingPairs: 4, missingSpots: [mark(2, 0), mark(2, 1), mark(2, 4), mark(2, 5)], blackHoleSquares: true,
    });
    expect(crowded.missingSpots).toHaveLength(4);
    expect(crowded.blackHoleSquares).toBe(false);
    expect(reasons(crowded)).toContainEqual({ id: 'blackHoleSquares', value: true, code: 'noRoom' });
  });

  it('tells the classic game from any other', () => {
    expect(isClassic(CLASSIC_OPTIONS)).toBe(true);
    expect(isClassic(DEFAULT_OPTIONS)).toBe(false);
    expect(summary(DEFAULT_OPTIONS)).toEqual([{ id: 'punto', value: true }]);
    // Settings of something that is off, and setting out by hand, change nothing.
    expect(isClassic({ ...CLASSIC_OPTIONS, shoveOwn: true, holeSets: 2, pivotEdge: 'stop', opening: 'byHand', openingDepth: 'half' })).toBe(true);
    const o = set(CLASSIC_OPTIONS, { missingSquares: true, missingPairs: 2, missingSpots: [mark(4, 0)] });
    expect(summary(o)).toEqual([{ id: 'missingSquares', value: true }, { id: 'missingPairs', value: 2 }]);
    expect(rulesKey(rerollAll(o, rng(8)))).toBe(rulesKey(o));
    expect(rulesKey(set(o, { missingSpots: [mark(5, 0)] }))).not.toBe(rulesKey(o));
    expect(effective(CLASSIC_OPTIONS).punto).toBe(false);
  });

  it('warns of choices that cannot do anything', () => {
    const codes = (v: Partial<GameOptions>) => warnings(set(DEFAULT_OPTIONS, v)).map((w) => w.code);
    expect(codes({})).toEqual([]);
    expect(codes({ cantileverPivot: true })).toEqual(['pivotNeedsPiece']);
    expect(codes({ cantileverPivot: true, codo: 1 })).toEqual([]);
    expect(codes({ shoving: true, shoveOnRolls: true })).toEqual(['opaShoveNeedsThree']);
    expect(codes({ turrito: 7 })).toEqual(['bigArmy']);
  });
});

describe('starting a game', () => {
  it('begins the classic game exactly', () => {
    expect(resolve(CLASSIC_OPTIONS, seeded())).toEqual({ rules: CLASSIC_RULES, pieces: classicOpening(10, 10) });
    expect(resolve({ ...CLASSIC_OPTIONS, opening: 'byHand' }, seeded()).pieces).toEqual(classicOpening(10, 10));
  });

  it('knows as well as the original whether the pieces fit', () => {
    const random = rng(31);
    let not = 0;
    for (let n = 0; n < 60; n++) {
      let o = change(anyOptions(random), 'cols', 6 + Math.floor(random() * 5), random);
      if (random() < 0.5) o = change(o, 'opening', 'standard', random);
      const mine = fit(o), sel = toTheirs(o) as any;
      // Rolled squares make way here, so only marked ones count.
      sel.missingSpots = sel.missingSpots.filter((s: Spot) => !s.random);
      sel.holeSpots = sel.holeSpots.filter((s: Spot) => !s.random);
      expect(mine.fits).toBe(theirs.piecesFit(sel, o.cols, startRows(o)));
      if (mine.fits) continue;
      not++;
      expect(() => resolve(o, random)).toThrow(RangeError);
      expect(mine.narrowest).toBe(theirs.minColsFor({ ...sel, missingSpots: [], holeSpots: [] }, startRows(o)));
    }
    expect(not).toBeGreaterThan(5);
  });

  it('says when only more rows would do, and when no board would', () => {
    // 25 squares' worth in a home band of 20.
    const deep = set(DEFAULT_OPTIONS, { opa: 0, chato: 0, flaco: 0, turrito: 24 });
    expect(fit(deep)).toEqual({ fits: false, tooMany: false, rows: 2, narrowest: 13, fitsInHalf: true });
    expect(fit(set(deep, { opening: 'shuffled', openingDepth: 'half' })).fits).toBe(true);
    expect(fit(set(deep, { rows: 6, cols: 6 }))).toMatchObject({ fits: false, narrowest: 13, fitsInHalf: false });
    // Setting out by hand there are three rows.
    expect(fit(set(deep, { opening: 'byHand' }))).toMatchObject({ fits: true, rows: 3 });
    const wide = { rows: 20, cols: 20, opening: 'shuffled', openingDepth: 'half', turrito: 40, flaco: 40, block1x3: 40, chato: 1, opa: 1 } as const;
    expect(fit(set(DEFAULT_OPTIONS, { ...wide, codo: 4 })).fits).toBe(true);
    const over = set(DEFAULT_OPTIONS, { ...wide, codo: 5 });
    expect(fit(over)).toMatchObject({ fits: false, tooMany: true, narrowest: null, fitsInHalf: false });
    expect(() => resolve(over, seeded())).toThrow(RangeError);
  });

  it('gives a legal, playable start for 300 random sets of options', () => {
    const random = rng(41), used = new Set<string>();
    let safe = 0, short = 0;
    for (let n = 0; n < 300; n++) {
      let o = anyOptions(random);
      while (!fit(o).fits) o = anyOptions(random);
      const { rules, pieces } = resolve(o, random);
      checkStart(o, rules, pieces);
      expect(new Position(rules, pieces).toPieces()).toHaveLength(pieces.length);
      for (const first of ['dark', 'light'] as const) {
        const match = new Match({ rules, pieces, first });
        expect(match.playing && match.canContinue).toBe(true);
      }
      if (rules.missing.length !== (o.missingSquares ? 2 * o.missingPairs : 0)) short++;
      if (rules.blackHoles.length !== (o.blackHoleSquares ? 2 * o.holeSets : 0)) short++;
      const expected = theirs.lawsForEngine(toTheirs(o)) as Laws;
      const keys = Object.keys(rules.laws).filter((k) => o.shoving || !/^shove[A-Z]/.test(k)) as (keyof Laws)[];
      for (const k of keys) expect(rules.laws[k], k).toBe(expected[k]);
      if (!cabezaInDanger(rules, pieces, 'dark')) safe++;
      for (const c of summary(o)) used.add(c.id);
    }
    console.log(`${safe} of 300 starts safe from a first-turn crush; ${short} short of squares`);
    expect(short).toBe(0);
    expect(safe).toBeGreaterThan(270);
    for (const { id, kind } of KNOWN) if (kind !== 'squares') expect(used, id).toContain(id);
  }, 60_000);

  it('fills the smallest and oddest boards', () => {
    for (const [rows, cols] of [[6, 6], [6, 20], [20, 6], [7, 7], [9, 11], [20, 20]] as const) for (let seed = 0; seed < 6; seed++) {
      const random = rng(seed);
      const o = set(DEFAULT_OPTIONS, { rows, cols, blackHoleSquares: true, holeSets: 2, missingSquares: true, missingPairs: 5 }, random);
      const start = resolve(o, random);
      checkStart(o, start.rules, start.pieces);
      expect(start.rules.missing, `${rows}x${cols}`).toHaveLength(10);
      expect(start.rules.blackHoles).toHaveLength(2 * o.holeSets);
      expect(squaresOf(o, 'missing')).toEqual(start.rules.missing);
    }
  });

  it('stands the standard formation between marks that leave no room to deal it', () => {
    const o = set(DEFAULT_OPTIONS, { cols: 6, missingSquares: true, missingPairs: 4, missingSpots: [mark(0, 0), mark(1, 0), mark(0, 5), mark(1, 5)] });
    expect(fit(o).fits).toBe(true);
    expect(fit(set(o, { opening: 'shuffled' })).fits).toBe(false);
    for (let seed = 0; seed < 10; seed++) {
      const { rules, pieces } = resolve(set(o, { missingPairs: 5, blackHoleSquares: true }), rng(seed));
      checkStart(o, rules, pieces);
      expect([rules.missing.length, rules.blackHoles.length]).toEqual([10, 2]);
      expect(pieces).toEqual(classicOpening(10, 6));
    }
  });

  it('rolls holes round a crowded army without opening a way to its Cabeza', () => {
    let crowded = 0;
    for (let seed = 0; seed < 60; seed++) {
      const random = rng(seed);
      const o = set(DEFAULT_OPTIONS, {
        rows: 6, cols: 8, opa: 0, chato: 0, flaco: 0, turrito: 13, threeActions: true, slide: true,
        missingSquares: true, missingPairs: 3, blackHoleSquares: true,
      }, random);
      const packed = fillSpots({ ...o, missingSpots: [] }, 'missing', random, { clear: [] });
      const { rules, pieces } = resolve(packed, random);
      checkStart(o, rules, pieces);
      if (squaresOf(packed, 'missing').filter((s) => s.row < 2).length > 2) crowded++;
      expect(cabezaInDanger(rules, pieces, 'light'), `seed ${seed}`).toBe(false);
    }
    expect(crowded).toBeGreaterThan(5);
  });

  it('makes room for the army before the rolled squares', () => {
    // 20 Turritos and a Cabeza leave 3 of 24 home squares free.
    let o = set(DEFAULT_OPTIONS, { cols: 12, opa: 0, chato: 0, flaco: 0, turrito: 20 });
    o = fillSpots({ ...o, missingSquares: true, missingPairs: 5 }, 'missing', rng(2), { clear: [] });
    const { rules, pieces } = resolve(o, rng(6));
    checkStart(o, rules, pieces);
    expect(rules.missing).toHaveLength(10);
  });
});

describe('changing a game that has been dealt', () => {
  const key = (p: Piece): string => [p.id, p.row, p.col, p.w, p.h, p.z, p.vox].join(), ids = (l: readonly Piece[]): string[] => l.map((p) => p.id);
  /** Those of the first that stand somewhere else in the second, or not at all. */
  const moved = (a: readonly Piece[], b: readonly Piece[]): Piece[] => { const now = new Set(b.map(key)); return a.filter((p) => !now.has(key(p))); };
  /** A change as the sheet makes it: squares are rolled clear of what stands on the board, and the options say where they are. */
  const step = <K extends OptionId>(o: GameOptions, on: Start, id: K, value: GameOptions[K], random: () => number): [GameOptions, Start] => {
    const next = change(o, id, value, random, on), start = adjust(next, on, random);
    return [asDealt(next, start.rules), start];
  };
  const nova = (random: () => number): [GameOptions, Start] => { const { options } = novaMix(random), start = resolve(options, random); return [asDealt(options, start.rules), start]; };

  it('a rule moves nothing', () => {
    for (let seed = 0; seed < 12; seed++) {
      const random = rng(seed);
      let [o, now] = nova(random);
      for (const id of [...RULE_IDS, ...RULE_IDS]) {
        const was = now;
        [o, now] = step(o, now, id, !o[id], random);
        expect(now.pieces, id).toBe(was.pieces);
        expect([now.rules.blackHoles, now.rules.missing], id).toEqual([was.rules.blackHoles, was.rules.missing]);
        expect(now.rules.laws[id], id).toBe(o[id]);
      }
      const all = adjust(setAllRules(o, true), now, random);
      expect(all.pieces).toBe(now.pieces);
    }
  });

  it('but for the Cabezas, where one could be lost on the first turn by it', () => {
    const random = rng(6);
    let hops = 0;
    for (let n = 0; n < 40; n++) {
      let [o, now] = nova(random);
      o = change(change(o, 'opening', 'shuffled', random), 'openingDepth', 'half', random);
      now = resolve(o, random); o = asDealt(o, now.rules);
      for (let k = 0; k < 12; k++) {
        const was = now, id = RULE_IDS[Math.floor(random() * RULE_IDS.length)]!;
        [o, now] = step(o, now, id, !o[id], random);
        if (now.pieces === was.pieces) continue;
        hops++;
        expect(new Set(moved(was.pieces, now.pieces).map((p) => p.type))).toEqual(new Set(['cabeza']));
        expect(safeToOpen(now.rules, was.pieces, startRows(o))).toBe(false);
        expect(safeToOpen(now.rules, now.pieces, startRows(o))).toBe(true);
      }
    }
    expect(hops).toBeGreaterThan(0);
    expect(hops).toBeLessThan(24);
  });

  it('a piece more finds a place beside the others, and one fewer leaves them where they are', () => {
    for (let seed = 0; seed < 20; seed++) {
      const random = rng(seed);
      let [o, now] = nova(random);
      // Room enough for all of them.
      [o, now] = step(o, now, 'cols', 20, random);
      for (const id of ['turrito', 'codo', 'block1x3', 'codo'] as const) {
        const was = now;
        [o, now] = step(o, now, id, o[id] + 1, random);
        expect(moved(was.pieces, now.pieces), id).toEqual([]);
        expect(now.pieces.length).toBe(was.pieces.length + 2);
        checkStart(o, now.rules, now.pieces);
      }
      for (const id of ['codo', 'turrito', 'block1x3'] as const) {
        const was = now;
        [o, now] = step(o, now, id, o[id] - 1, random);
        expect(moved(now.pieces, was.pieces), id).toEqual([]);
        expect(new Set(ids(now.pieces)).size).toBe(was.pieces.length - 2);
      }
    }
    // In a crowd some have to make way for it, but not all of them.
    let went = 0, stood = 0;
    for (let seed = 0; seed < 40; seed++) {
      const random = rng(seed), [o, was] = nova(random), [then, now] = step(o, was, 'block1x3', o.block1x3 + 1, random), n = moved(was.pieces, now.pieces).length;
      went += n; stood += was.pieces.length - n;
      checkStart(then, now.rules, now.pieces);
    }
    expect(went).toBeGreaterThan(0);
    expect(went / (went + stood)).toBeLessThan(0.2);
    // Out of the standard formation, too: only the newcomer is dealt.
    const [o, now] = step(CLASSIC_OPTIONS, resolve(CLASSIC_OPTIONS, seeded()), 'codo', 1, seeded());
    expect(moved(classicOpening(10, 10), now.pieces)).toEqual([]);
    expect(isDealt(o)).toBe(true);
    // And back into it.
    expect(step(o, now, 'codo', 0, seeded())[1].pieces).toEqual(classicOpening(10, 10));
  });

  it('squares are rolled clear of the pieces, and one marked under a piece moves that piece, not the others', () => {
    let others = 0;
    for (let seed = 0; seed < 20; seed++) {
      const random = rng(seed);
      let [o, now] = nova(random);
      for (const [id, value] of [['missingSquares', true], ['missingPairs', 3], ['holeSets', 1], ['holeSets', 2], ['blackHoleSquares', false], ['blackHoleSquares', true]] as const) {
        const was = now;
        [o, now] = step(o, now, id, value, random);
        expect(moved(was.pieces, now.pieces), `${seed} ${id}`).toEqual([]);
        expect(squaresOf(o, 'missing')).toEqual(now.rules.missing);
        expect(squaresOf(o, 'hole')).toEqual(now.rules.blackHoles);
      }
      const p = now.pieces.find((q) => q.owner === 'dark' && q.type !== 'cabeza' && q.row === 0 && !spotProblem(o, 'missing', q, o.missingSpots.slice(1)))!, was = now;
      [o, now] = step(o, now, 'missingSpots', [mark(p.row, p.col), ...o.missingSpots.slice(1)], random);
      const gone = new Set(moved(was.pieces, now.pieces).map((q) => q.type));
      expect(gone, `${seed}`).toContain(p.type);
      others += gone.size - 1;
      checkStart(o, now.rules, now.pieces);
    }
    // Where it has nowhere to go another makes way.
    expect(others).toBeLessThan(8);
  });

  it('the board grows and shrinks round them', () => {
    const random = rng(4);
    let [o, now] = nova(random);
    const first = now.pieces, at = (l: readonly Piece[]) => l.filter((p) => p.owner === 'dark').map((p) => `${p.id} ${p.row} ${p.col}`);
    for (const [id, value] of [['rows', 15], ['cols', 14], ['cols', 15], ['rows', 13], ['cols', 14], ['cols', 13], ['rows', 14]] as const) { [o, now] = step(o, now, id, value, random); checkStart(o, now.rules, now.pieces); }
    expect(at(now.pieces)).toEqual(at(first));
  });

  it('whatever is changed, there is a legal start, and the options say what is on the board', () => {
    const random = rng(17);
    let kept = 0, all = 0;
    let o: GameOptions = DEFAULT_OPTIONS, now = resolve(o, random);
    for (let n = 0; n < 1500; n++) {
      const info = KNOWN[Math.floor(random() * KNOWN.length)]!, next = change(o, info.id, anyValue(info, o, random) as never, random, now);
      if (!fit(next).fits) { expect(() => adjust(next, now, random)).toThrow(RangeError); continue; }
      const was = now;
      now = adjust(next, was, random);
      o = asDealt(next, now.rules);
      checkStart(o, now.rules, now.pieces);
      expect([squaresOf(o, 'hole'), squaresOf(o, 'missing')]).toEqual([now.rules.blackHoles, now.rules.missing]);
      if (info.group === 'rules') { all++; if (now.pieces === was.pieces || !isDealt(o)) kept++; }
    }
    expect(all).toBeGreaterThan(300);
    expect(kept / all).toBeGreaterThan(0.97);
  }, 60_000);
});
