/** Lluvia's traffic: it must stay in the avenues, clear of the board, turn, climb, and leave the street empty now and then. */
import { expect, it } from 'vitest';
import { seeded } from '../src/scene/kit';
import { DROP, HALF } from '../src/worlds/lluvia/city';
import { along, newTrip, type Spot } from '../src/worlds/lluvia/traffic';

it('cars keep to the avenues, pass under the board, turn smoothly, and those that fly change height', () => {
  const random = seeded(5), turns = { road: 0, air: 0 };
  let climbs = 0, lowest = 99, highest = 0;
  for (let n = 0; n < 400; n++) {
    const flies = n % 2 === 0, t = newTrip(flies, random), at: Spot[] = [];
    for (let s = 0; ; s += 0.5) { const p = { ...along(t, s) }; at.push(p); if (p.done) break; }
    const ys = at.map((p) => p.y);
    if (t.turn) turns[flies ? 'air' : 'road']++;
    at.forEach((p, i) => {
      expect(Math.min(Math.abs(p.x), Math.abs(p.z)), JSON.stringify(t)).toBeLessThan(HALF - 0.5);
      if (Math.hypot(p.x, p.z) < 14) expect(p.y).toBeLessThan(DROP - 2);
      if (!i) return;
      const q = at[i - 1]!, moved = Math.hypot(p.x - q.x, p.z - q.z), dir = Math.atan2(p.z - q.z, p.x - q.x), off = Math.abs(((dir - p.way + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
      expect(moved, JSON.stringify(t)).toBeLessThan(0.56); expect(moved).toBeGreaterThan(0.4);
      expect(off, 'faces where it goes').toBeLessThan(0.3);
    });
    expect([at[0]!.seen, at.at(-1)!.seen]).toEqual([0, 0]);
    if (flies) { if (Math.max(...ys) - Math.min(...ys) > 4) climbs++; lowest = Math.min(lowest, ...ys); highest = Math.max(highest, ...ys); } else expect(Math.max(...ys)).toBeLessThan(1);
  }
  expect(turns.road).toBeGreaterThan(50); expect(turns.air).toBeGreaterThan(80); expect(climbs).toBeGreaterThan(100);
  expect(lowest).toBeLessThan(6); expect(highest).toBeGreaterThan(25);
});
