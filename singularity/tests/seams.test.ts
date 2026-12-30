/** Pieces in the flat drawings are one solid each: a line only where the solid has an edge. */
import { expect, it } from 'vitest';
import { ORIENTATIONS } from '../src/core/pieces';
import type { PieceType } from '../src/core/types';
import { linesOf } from '../src/ui/iso';

it('a box has the nine edges that can be seen, however many cubes it is made of', () => {
  for (const type of ['turrito', 'flaco', 'chato', 'opa', 'block1x3', 'block2x3'] as const) for (const pose of ORIENTATIONS[type]) {
    // Three faces to the eye, each edge of each face as long as the box.
    expect(linesOf({ type: type as PieceType, ...pose })).toBeCloseTo(4 * (pose.w + pose.h + pose.z));
  }
  // The arch: its front has the outline of an arch, and nothing across it.
  expect(linesOf({ type: 'arcoChico', ...ORIENTATIONS.arcoChico[0]! })).toBeLessThan(5 * 12);
});
