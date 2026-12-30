import { describe, expect, it } from 'vitest';
import { keyName } from '../src/core/directions';
import { Position, moveKeyOf } from '../src/core/position';
import { Evaluator } from '../src/ai/evaluate';
import { Turns } from '../src/ai/turns';
import { original, overlooking, randomWalk, scenario, useRules } from './support/original';

const SHARD = Number(process.env['SHARD'] ?? 0);
const WEIGHTS = [
  { blockAdvance: 0, turritoBonus: 0, wall: 0, centrality: 0, cabezaSafety: 0, threatBonus: 25 },
  { blockAdvance: 0.8, turritoBonus: 0, wall: 2, centrality: 0, cabezaSafety: 8, threatBonus: 25 },
  { blockAdvance: 1.4, turritoBonus: 0, wall: 4, centrality: 0.8, cabezaSafety: 8, threatBonus: 25 },
];

describe('the AI sees what the original saw', () => {
  it('scores every position identically, to the last bit', () => {
    let n = 0;
    for (let seed = 1; seed <= 250; seed++) {
      const s = scenario(seed + SHARD * 1000);
      for (const pieces of randomWalk(s, 24)) {
        const pos = new Position(s.rules, pieces);
        for (const me of [0, 1]) for (const mover of [0, 1]) {
          const w = WEIGHTS[n % 3]!, side = ['dark', 'light'];
          const theirs = original.ai.evaluatePosition(pieces, side[me], w, side[mover]);
          const ours = overlooking(s.rules, () => new Evaluator(pos, me, w).evaluate(mover));
          if (ours !== theirs) expect(ours, `seed ${s.seed} me ${me} mover ${mover}\n${JSON.stringify(s.rules)}\n${JSON.stringify(pieces)}`).toBe(theirs);
          n++;
        }
      }
    }
    console.log(`${n} scores compared`);
  }, 120_000);

  it('lists the same whole turns in the same order', () => {
    let n = 0;
    for (let seed = 5000; seed < 5060; seed++) {
      const s = scenario(seed + SHARD * 1000);
      let k = 0;
      for (const pieces of randomWalk(s, 9)) {
        if (k++ % 3) continue;
        useRules(s.rules);
        const pos = new Position(s.rules, pieces), turns = new Turns(pos);
        for (const [side, owner] of (['dark', 'light'] as const).entries()) {
          const theirs = original.ai.generateTurns(pieces, owner).map((t: any) =>
            `${(t.steps ? t.steps.map((q: any) => `${q.pieceId}:${q.dir}`) : t.dirs.map((d: string) => `${t.pieceId}:${d}`)).join(' ')} ${!!t.crushes} ${!!t.wins} ${!!t.endsGame}`);
          const mark = turns.mark(), first = turns.generate(side), ours: string[] = [];
          for (let t = first; t < turns.top; t++) {
            const steps = Array.from({ length: turns.count(t) }, (_, i) => `${pos.ids[turns.slot(t, i)]}:${keyName(moveKeyOf(pos.mb[turns.move(t, i)]!))}`);
            ours.push(`${steps.join(' ')} ${!!(turns.info[t]! & 8)} ${!!(turns.info[t]! & 16)} ${turns.ends(t)}`);
          }
          turns.release(mark);
          if (ours.join('\n') !== theirs.join('\n')) {
            const at = ours.findIndex((o, i) => o !== theirs[i]);
            expect({ at, n: ours.length, o: ours.slice(at, at + 3) }, `seed ${s.seed} ${owner}\n${JSON.stringify(s.rules)}`).toEqual({ at, n: theirs.length, o: theirs.slice(at, at + 3) });
          }
          n += ours.length;
        }
      }
    }
    console.log(`${n} turns compared`);
  }, 120_000);
});
