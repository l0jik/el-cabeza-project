/** Taking a move back on the board: the same movement run the other way, at the same pace, with no jump at either end. */
import { Group, Quaternion, Scene, Vector3, type Object3D } from 'three';
import { expect, it } from 'vitest';
import { isPivot, isSlide } from '../src/core/directions';
import type { Piece, Ruleset } from '../src/core/types';
import { Match, type Step } from '../src/game/match';
import { Layout } from '../src/scene/layout';
import { Table } from '../src/scene/table';
import type { WorldScene } from '../src/scene/world';
import { rng, scenario } from './support/original';

const DT = 1 / 60;
const table = (rules: Ruleset, pieces: readonly Piece[], stance: 'solid' | 'upright') => {
  const world = { root: new Group(), pieces: stance, setBoard: () => {}, piece: () => ({ mesh: new Group(), materials: [], dispose: () => {} }), marker: { glsl: 'return vec4(1.);' }, dispose: () => {} } as unknown as WorldScene;
  const t = new Table(new Scene(), world, new Layout(rules.rows, rules.cols), rules);
  t.setPieces(pieces);
  return t;
};
type Look = Map<string, Vector3[]>;
/** Three points of each piece, off its middle, so a turn shows as well as a shift. */
const look = (t: Table, pieces: readonly Piece[], turn: boolean): Look => new Map(pieces.flatMap((p) => {
  const o: Object3D | undefined = t.actor(p.id);
  return o ? [[p.id, [new Vector3(), new Vector3(1, 0, 0), new Vector3(0, 1, 0)].map((v) => v.multiply(o.scale).applyQuaternion(turn ? o.quaternion : new Quaternion()).add(o.position))] as const] : [];
}));
const gap = (a: Look, b: Look): number => Math.max(0, ...[...a].flatMap(([id, ps]) => (b.has(id) ? ps.map((p, i) => p.distanceTo(b.get(id)![i]!)) : [])));
/** Runs until the movement is over, noting where everything was at each frame. */
const run = async (t: Table, going: Promise<void>, all: readonly Piece[], turn: boolean): Promise<Look[]> => {
  const seen = [look(t, all, turn)];
  let over = false;
  void going.then(() => { over = true; });
  for (let i = 0; i < 400 && !over; i++) { t.update(DT); seen.push(look(t, all, turn)); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); }
  expect(over).toBe(true);
  return seen;
};
/** The mover alone: its neighbours close up again in their own time. */
const only = (l: Look, id: string): Look => new Map([[id, l.get(id)!]]);
const still = (t: Table) => { for (let i = 0; i < 90; i++) t.update(DT); };
const leap = (seen: Look[]) => Math.max(...seen.slice(1).map((s, i) => gap(seen[i]!, s)));

it('every kind of move goes back the way it came', async () => {
  const seen = { roll: 0, slide: 0, pivot: 0, hole: 0, crush: 0, shove: 0 };
  for (let seed = 1; seed < 220; seed++) {
    const s = scenario(seed, { maxSize: 9 }), rand = rng(seed), m = new Match({ rules: s.rules, pieces: s.pieces, first: 'light' }), solid = seed % 3 > 0;
    const t = table(s.rules, m.pieces, solid ? 'solid' : 'upright');
    for (let k = 0; k < 8 && m.playing; k++) {
      const all = m.pieces.flatMap((p) => m.moves(p.id));
      if (!all.length) break;
      const rare = all.filter((x) => x.crushes || x.teleports || x.pushes.length), pick = (rare.length ? rare : all)[Math.floor(rand() * (rare.length || all.length))]!;
      const { step, turnOver } = m.play(pick.id, pick.key)!, what = `seed ${seed}, ${step.id} by ${step.key}`;
      still(t);
      const before = look(t, step.before, solid), there = await run(t, t.play(step), step.before, solid);
      still(t);
      const after = look(t, step.after, solid), back = await run(t, t.back(step), step.before, solid);
      expect(gap(after, back[0]!), `${what}: starts where it stood`).toBeLessThan(1e-6);
      expect(gap(only(before, step.id), back.at(-1)!), `${what}: ends as it was`).toBeLessThan(1e-6);
      still(t);
      expect(gap(before, look(t, step.before, solid)), `${what}: and so do the rest`).toBeLessThan(1e-6);
      expect(t.shows(step.before), what).toBe(true);
      expect(back.length, `${what}: takes as long`).toBeGreaterThanOrEqual(there.length - 2);
      if (solid) expect(leap(back), `${what}: no leap`).toBeLessThan(step.teleports || step.pushes.some((p) => p.through) ? 99 : Math.max(leap(there) * 1.15, 0.12));
      // Turned round in the air, half way.
      if (!step.teleports) {
        const on = t.play(step);
        for (let i = 0; i < 14; i++) t.update(DT);
        const held = look(t, step.before, solid);
        expect(t.under(step)).toBe(true);
        const round = await run(t, t.back(step), step.before, solid);
        await on;
        expect(gap(held, round[1]!), `${what}: turns without a jump`).toBeLessThan(0.05);
        expect(gap(only(before, step.id), round.at(-1)!), `${what}: and ends as it was`).toBeLessThan(1e-6);
      }
      // Cut short in any of its parts, the board set next is left alone, and whoever waited is answered.
      if (step.teleports || step.pushes.some((p) => p.through)) for (const frames of [6, 26]) {
        void t.play(step); t.cancel();
        const cut = t.back(step);
        for (let i = 0; i < frames; i++) { t.update(DT); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); }
        t.setPieces(step.after);
        await cut;
        still(t);
        expect(gap(after, look(t, step.after, solid)), `${what}: cut short after ${frames}`).toBeLessThan(1e-6);
        await run(t, t.back(step), step.before, solid);
      }
      seen[step.crushes ? 'crush' : step.teleports ? 'hole' : step.pushes.length ? 'shove' : isPivot(step.key) ? 'pivot' : isSlide(step.key) || step.from.type === 'cabeza' ? 'slide' : 'roll']++;
      void t.play(step as Step); t.cancel(); t.setPieces(step.after);
      if (turnOver && m.playing) m.endTurn('spent');
    }
    t.dispose();
  }
  for (const [kind, n] of Object.entries(seen)) expect(n, kind).toBeGreaterThan(5);
});
