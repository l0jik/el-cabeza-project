/** Futuris: its sounds strike no notes, and what jumps out of a piece starts inside it. */
import { expect, it } from 'vitest';
import { ending, refusal, ticking, touching, turnCue, warning } from '../src/audio/scores';
import { seeded } from '../src/audio/synth';
import { ORIENTATIONS, PIECE_TYPES } from '../src/core/pieces';
import { parseVox } from '../src/core/poses';
import type { Piece } from '../src/core/types';
import { CUBE } from '../src/scene/layout';
import { TIMES } from '../src/worlds/futuris/faults';
import { grains } from '../src/worlds/futuris/inside';

const RATE = 48000, v = { substance: 'digital' } as const;
/** Energy at a frequency. */
const at = (d: Float32Array, hz: number): number => { const k = 2 * Math.cos((2 * Math.PI * hz) / RATE); let a = 0, b = 0; for (const x of d) { const n = x + k * a - b; b = a; a = n; } return a * a + b * b - k * a * b; };

it('no cue is a run of notes, and none rings where a chime would', () => {
  for (const [name, score] of Object.entries({ turn: turnCue(v), danger: warning(v), refuse: refusal(v), select: touching(v), tick: ticking(v, true), win: ending(v, true), lose: ending(v, false) })) {
    expect(score, name).toHaveLength(1);
    const d = score[0]!.make(RATE, seeded(3)), all = d.reduce((s, x) => s + x * x, 0) * d.length / 2;
    // From 350 Hz up no single pitch stands out.
    for (let hz = 350; hz < 6000; hz *= 1.012) expect(at(d, hz) / all, `${name} at ${Math.round(hz)} Hz`).toBeLessThan(0.05);
  }
});

it('the small cubes fill the piece and nothing else', () => {
  for (const type of PIECE_TYPES) if (type !== 'cabeza') for (const o of ORIENTATIONS[type]) {
    const list = grains({ id: 'x', type, owner: 'dark', row: 0, col: 0, ...o } as Piece), cubes = o.vox ? parseVox(o.vox) : null;
    expect(list.length, type).toBe(27 * (cubes?.length ?? o.w * o.h * o.z));
    for (const [x, y, z] of list) {
      const c = [Math.floor(x / CUBE + o.w / 2), Math.floor(z / CUBE + o.h / 2), Math.floor(y / CUBE + o.z / 2)];
      expect(c.every((n, i) => n >= 0 && n < [o.w, o.h, o.z][i]!)).toBe(true);
      if (cubes) expect(cubes.some((q) => q.join() === c.join()), `${type} ${c}`).toBe(true);
    }
  }
});

it('every kind of glitch comes round within a game', () => { for (const [first, next] of Object.values(TIMES)) { expect(first[1]).toBeLessThanOrEqual(90); expect(next[1]).toBeLessThanOrEqual(180); } });
