/** The moving pictures in How to play show what the game does: every move in them is played, or refused, by the rules themselves. */
import { expect, it } from 'vitest';
import { NE } from '../src/core/directions';
import { actsOf } from '../src/ui/iso';
import { BASICS, MOVES } from '../src/ui/rules';

it('every picture plays to its end, and something happens in it', () => {
  for (const { id, demo } of [...BASICS, ...MOVES]) {
    expect(demo.steps.length, id).toBeGreaterThan(0);
    expect(actsOf(demo).length, id).toBe(demo.steps.length);
  }
});

it('closed corners: the Cabeza is refused with the rule on, and slips through with it off', () => {
  const { demo } = MOVES.find((m) => m.id === 'closedCorners')!, first = demo.steps[0]!;
  expect(first).toMatchObject({ key: NE, refused: true });
  expect(actsOf(demo)[0]).toMatchObject({ refused: true });
  const off = actsOf({ ...demo, laws: { closedCorners: false }, steps: [{ id: first.id, key: NE }] });
  expect(off[0]!.after.find((p) => p.type === 'cabeza')).toMatchObject({ row: 1, col: 2 });
});
