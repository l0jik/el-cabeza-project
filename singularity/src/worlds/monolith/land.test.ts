import { expect, test } from 'vitest';
import { clearOf, extent, MOON } from './bake';
import { floorOf, groundAt } from './ground';
import { build, plan } from './land';

/** Sides that belong to one triangle only, above the ground: there one sees into the rock, and through it. */
function open(g: { position: Float32Array; index: Uint32Array }, floor: readonly [number, number]): number {
  const sides = new Map<string, [number, number]>();
  for (let i = 0; i < g.index.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = g.index[i + k]!, b = g.index[i + ((k + 1) % 3)]!, key = a < b ? `${a},${b}` : `${b},${a}`, e = sides.get(key);
    if (e) e[0]++; else sides.set(key, [1, a]);
  }
  let n = 0;
  for (const [count, a] of sides.values()) if (count === 1 && g.position[a * 3 + 1]! > groundAt(g.position[a * 3]!, g.position[a * 3 + 2]!, floor)) n++;
  return n;
}

test('no rock on the plain is open to a side', () => {
  const bad: string[] = [], seen = new Set<string>();
  for (const fine of [1, 0.6]) for (const cols of [10, 15, 16, 17, 18, 19, 20, 21]) {
    // The plan hangs on the camera's room alone, which the smaller boards share.
    const size = { rows: cols, cols, fine, sheet: 1024 }, floor = floorOf(extent(size)), clear = clearOf(size), key = `${clear} ${fine}`;
    if (seen.has(key)) continue;
    seen.add(key);
    plan(clear, Math.atan2(MOON[2], MOON[0]), fine).forEach((j, i) => { const n = open(build(j, floor), floor); if (n) bad.push(`${cols}, ${fine}: rock ${i} at ${j.at.map(Math.round)}, ${n} open sides`); });
  }
  expect(bad).toEqual([]);
});
