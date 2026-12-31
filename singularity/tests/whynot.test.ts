import { describe, expect, it } from 'vitest';
// @ts-expect-error untyped original source
import * as whyNot from '../../engine/why-not.js';
// @ts-expect-error untyped original source
import * as shapes from '../../engine/shapes.js';
import { keyName } from '../src/core/directions';
import { Position } from '../src/core/position';
import type { Laws, Piece, Ruleset } from '../src/core/types';
import { makeLaws } from '../src/core/types';
import { whyNoMove, whyNotCorner, whyNotSlide } from '../src/game/whynot';
import { whyNot as words } from '../src/ui/words';
import { original, randomWalk, scenario, useRules } from './support/original';

/** Both engines' reasons in one shape: directions by name, squares as pairs, unset flags dropped. */
function plain(v: any): any {
  if (Array.isArray(v)) return v.map(plain);
  if (v && typeof v === 'object') {
    if ('row' in v && 'col' in v && Object.keys(v).length === 2) return [v.row, v.col];
    return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== false && x !== null && x !== undefined)
      .map(([k, x]) => [k, k === 'dir' && typeof x === 'number' ? keyName(x) : plain(x)]).sort(([a], [b]) => (a < b ? -1 : 1)));
  }
  return v;
}

const seen: Record<string, number> = {};
function note(r: any): void {
  if (!r) return;
  const tags = [r.code, `${r.kind}:${r.code}`, r.behind && `${r.line ? 'line ' : ''}${r.behind}`, r.why, r.hangs && 'hangs', r.line && `line ${r.code}`, r.whole && 'whole'];
  for (const t of tags) if (t) seen[t] = (seen[t] ?? 0) + 1;
  r.reasons?.forEach(note);
}

function compare(theirs: unknown, ours: unknown, where: () => string): void {
  const a = JSON.stringify(plain(theirs)), b = JSON.stringify(plain(ours));
  if (a !== b) expect(plain(ours), where()).toEqual(plain(theirs));
  note(ours);
}

function compareAll(rules: Ruleset, pieces: Piece[], seed: number): number {
  useRules(rules);
  const pos = new Position(rules, pieces), dirs = Object.keys(original.constants.STEP_DIRS);
  const before = JSON.stringify([pos.toPieces(), pos.mTop, pos.sTop, [...pos.occ]]);
  let n = 0;
  const where = (what: string) => () => `seed ${seed} ${what}\n${JSON.stringify(rules)}\n${JSON.stringify(pieces)}`;
  for (const turn of [-1, 0]) {
    original.constants.setOpeningTurn(turn);
    for (const p of pieces) for (const left of turn ? [1, 2, 3, Infinity] : [1]) {
      compare(whyNot.whyNoMove(pieces, p, left), whyNoMove(pos, p.id, left, turn), where(`${p.id} left ${left}`));
      dirs.forEach((dir, d) => {
        compare(whyNot.whyNotSlide(pieces, p, dir, left), whyNotSlide(pos, p.id, d, left, turn), where(`${p.id} slide ${dir} left ${left}`));
        compare(whyNot.whyNotCorner(pieces, p, dir, left), whyNotCorner(pos, p.id, d, left), where(`${p.id} corner ${dir} left ${left}`));
      });
      n += 17;
    }
  }
  original.constants.setOpeningTurn(-1);
  expect(JSON.stringify([pos.toPieces(), pos.mTop, pos.sTop, [...pos.occ]])).toBe(before);
  return n;
}

describe('why a move is refused', () => {
  it('gives the original reasons, squares and heights over random games of every kind', () => {
    let n = 0;
    for (let seed = 1; seed <= 50; seed++) {
      const s = scenario(seed), rules = { ...s.rules, laws: { ...s.rules.laws, punto: seed % 2 === 0 } };
      let k = 0;
      for (const pieces of randomWalk(s, 24)) if (k++ % 4 === 0) n += compareAll(rules, pieces, seed);
    }
    // Pieces with no move at all are rare in open play, so crowd small boards too.
    for (let seed = 1; seed <= 100; seed++) {
      const s = scenario(seed + 7000, { classic: false, maxSize: 8 });
      const laws: Laws = makeLaws({ ...s.rules.laws, slide: seed % 3 > 0, diagonalSlide: seed % 5 > 1 });
      const rules = { ...s.rules, laws }, crowd = [...s.pieces];
      useRules(rules);
      const { piecesClash } = shapes, stands = (p: Piece) => original.rules.evaluateBlockLanding(crowd, p, [0, 0]).legal && !crowd.some((q) => piecesClash(p, q));
      let state = seed;
      const next = (m: number) => { state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff; return (state >> 8) % m; };
      for (let t = 0; t < 400 && crowd.length < 26; t++) {
        const like = s.pieces[next(s.pieces.length)]!;
        const p: Piece = { ...like, id: `x${t}`, row: next(rules.rows), col: next(rules.cols) };
        if ((like.type !== 'cabeza' || t % 4 === 0) && original.rules.placedOnBoard(p) && stands(p)) crowd.push(p);
      }
      n += compareAll(rules, crowd, seed + 7000);
    }
    console.log(`${n} reasons compared; of note:`, seen);
    for (const k of [
      'cost', 'whole', 'boxed', 'slide:edge', 'step:edge', 'roll:edge', 'hangs', 'missing', 'holeTooBig', 'holeExit', 'roll:sweep', 'diagonalPush', 'noCrushBySlide',
      'closedCorner', 'cabeza', 'noPushing', 'slidesOnly', 'own', 'line own', 'heavy', 'line heavy', 'slide:noRoom', 'roll:noRoom',
      'edge', 'line edge', 'line missing', 'hole', 'line hole', 'piece', 'line piece', 'line room',
    ]) expect(seen[k] ?? 0, k).toBeGreaterThan(2);
    // Reached only if the rules and this file disagree.
    expect(seen['blocked']).toBeUndefined();
  }, 180_000);

  it('agrees where a single pushed piece cannot get clear, and with arms out past the edge', () => {
    let hanging = 0, n = 0;
    const before = seen['room'] ?? 0;
    // The first three were found by search: it takes odd shapes, or a hole that lets out in the way.
    for (const seed of [72, 1167, 1223, 1, 2, 3, 4, 5, 6]) {
      const s = scenario(seed, { classic: false, maxSize: 8 });
      const rules: Ruleset = { ...s.rules, laws: makeLaws({
        ...s.rules.laws, shoving: true, shoveOnRolls: true, shoveChain: false, slide: true, cantileverPivot: true, pivotStopPastEdge: true, threeActions: true,
      }) };
      useRules(rules);
      for (const pieces of randomWalk({ ...s, rules }, 40)) {
        if (pieces.some((p) => p.row < 0 || p.col < 0)) hanging++;
        n += compareAll(rules, pieces, seed);
      }
    }
    expect((seen['room'] ?? 0) - before, `of ${n}`).toBeGreaterThan(0);
    expect(hanging).toBeGreaterThan(5);
  }, 180_000);

  it('has nothing to say about a move that is allowed or a piece that is not there', () => {
    const s = scenario(1, { classic: true }), pos = new Position(s.rules, s.pieces);
    expect(whyNotSlide(pos, 'nobody', 0)).toBeNull();
    expect(whyNoMove(pos, 'nobody')).toBeNull();
    expect(whyNotSlide(pos, 'dark-opa', 4)).toBeNull();
    expect(whyNoMove(pos, 'dark-opa', 1)).toMatchObject({ code: 'cost', whole: true, opa: true, cost: 2, left: 1 });
  });

  it('a slide into the other Cabeza with shoving off says so, and speaks of crushing only where that can be done', () => {
    const rules = (shoving: boolean): Ruleset => ({ rows: 10, cols: 10, laws: makeLaws({ slide: true, shoving }), missing: [], blackHoles: [] });
    const me: Piece = { id: 'light-turrito', type: 'turrito', owner: 'light', row: 5, col: 5, w: 1, h: 1, z: 1 };
    const foe: Piece = { id: 'dark-cabeza', type: 'cabeza', owner: 'dark', row: 4, col: 5, w: 1, h: 1, z: 1 };
    const why = whyNotSlide(new Position(rules(false), [me, foe]), me.id, 0, 2)!;
    expect(why.code).toBe('noCrushBySlide');
    expect(words(why, me, null).title).toBe('Shoving is turned off');
    expect(words(why, me, null).text).toMatch(/is in the way\. Pieces can't be pushed in this game\.$/);
    expect(words(why, me, null, true).text).toMatch(/roll a cube down onto it\.$/);
    expect(whyNotSlide(new Position(rules(true), [me, foe]), me.id, 0, 3)?.code).not.toBe('noCrushBySlide');
  });
});
