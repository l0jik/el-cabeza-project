import { describe, expect, it } from 'vitest';
import { keyName } from '../src/core/directions';
import { colOf, rowOf } from '../src/core/grid';
import { Position, STRIDE, cellOf, crushOf, moveCostOf, moveKeyOf, poseOf, shoveCountOf, teleportsOf } from '../src/core/position';
import { POSES, voxKey, parseVox } from '../src/core/poses';
import type { Piece } from '../src/core/types';
import { original, randomWalk, scenario, useRules } from './support/original';

const vox = (v?: string) => (v ? voxKey(parseVox(v)) : '');

/** One readable line per move, the same for both engines. */
function theirs(pieces: Piece[], piece: Piece, left: number): string[] {
  const moves = original.rules.legalMovesFor(pieces, piece, left) as Record<string, any>;
  return Object.entries(moves).map(([k, m]) => {
    const c = m.candidate;
    const shoves = (m.shoves ?? []).map((s: any) => `${s.id}>${s.row},${s.col}${s.teleports ? '*' : ''}`).join(' ');
    return `${k} ${c.row},${c.col} ${c.w}x${c.h}x${c.z} ${vox(c.vox)} cost${original.constants.moveCost(m)} ${m.crushes?.id ?? '-'} ${m.teleports ? 'T' : ''} ${shoves}`;
  });
}
function ours(pos: Position, slot: number, left: number): string[] {
  const s = pos.sTop, start = pos.moves(slot, left), out: string[] = [];
  for (let m = start; m < pos.mTop; m += STRIDE) {
    const a = pos.mb[m]!, b = pos.mb[m + 1]!, p = POSES[poseOf(b)]!;
    const shoves = Array.from({ length: shoveCountOf(a) }, (_, k) => {
      const v = pos.sb[pos.mb[m + 2]! + k]!, c = (v >> 8) & 4095;
      return `${pos.ids[v & 255]}>${rowOf(c)},${colOf(c)}${v >> 20 ? '*' : ''}`;
    }).join(' ');
    const crush = crushOf(a);
    out.push(`${keyName(moveKeyOf(a))} ${rowOf(cellOf(b))},${colOf(cellOf(b))} ${p.w}x${p.h}x${p.z} ${vox(p.vox)} cost${moveCostOf(a)} ${crush < 0 ? '-' : pos.ids[crush]} ${teleportsOf(a) ? 'T' : ''} ${shoves}`);
  }
  pos.release(start, s);
  return out;
}
const snapshot = (pos: Position) => JSON.stringify([pos.toPieces(), pos.h1, pos.h2, [...pos.occ], pos.cabezas]);

describe('rules match the original game', () => {
  it('lists exactly the same moves, in the same order, over random games of every kind', () => {
    let compared = 0;
    const seen: Record<string, number> = {};
    for (let seed = 1; seed <= 400; seed++) {
      const s = scenario(seed);
      for (const pieces of randomWalk(s, 30)) {
        useRules(s.rules);
        const pos = new Position(s.rules, pieces);
        for (const p of pieces) for (const left of [1, 2, 3]) {
          const a = theirs(pieces, p, left), b = ours(pos, pos.slotOf(p.id), left);
          if (a.join('\n') !== b.join('\n')) {
            expect(b, `seed ${seed}, ${p.id}, ${left} left\n${JSON.stringify(s.rules)}\n${JSON.stringify(pieces)}`).toEqual(a);
          }
          compared += a.length;
          for (const l of a) for (const k of ['slide', 'pivot', 'cw2', '-x', '-y', ' T', '>', '*']) if (l.includes(k)) seen[k] = (seen[k] ?? 0) + 1;
          for (const l of a) if (/cost\d (dark|light)/.test(l)) seen['crush'] = (seen['crush'] ?? 0) + 1;
        }
      }
    }
    console.log(`${compared} moves compared; of note:`, seen);
    // The sample must actually have exercised every mechanic.
    for (const k of ['slide', 'pivot', 'cw2', '-x', '-y', ' T', '>', '*', 'crush']) expect(seen[k], k).toBeGreaterThan(20);
  }, 120_000);

  it('unmakes every move exactly', () => {
    for (let seed = 1000; seed < 1060; seed++) {
      const s = scenario(seed);
      for (const pieces of randomWalk(s, 12)) {
        const pos = new Position(s.rules, pieces), before = snapshot(pos);
        for (let i = 0; i < pos.count; i++) {
          const sm = pos.sTop, start = pos.moves(i, 3), end = pos.mTop;
          for (let m = start; m < end; m += STRIDE) {
            pos.make(i, m);
            const fresh = new Position(s.rules, pos.toPieces());
            expect([...pos.occ]).toEqual([...fresh.occ]);
            pos.unmake(i, m);
            expect(snapshot(pos)).toBe(before);
          }
          pos.release(start, sm);
        }
      }
    }
  }, 120_000);
});
