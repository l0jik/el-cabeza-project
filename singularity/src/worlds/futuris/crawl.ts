/**
 * Stray charge that wanders about under the glass. It takes a new shape twice a second: a loose clump, never quite the same,
 * sometimes with arms that trail behind and curl, and a few squares it leaves on its way. Where it goes is a ramble, from
 * anywhere on the edge or off it, with turns of its own. All of it worked out here, in squares of the board; the lattice
 * only lights the small squares near these spots.
 */
export type Random = () => number;
/** Where, how far it reaches, and how densely the small squares lie there. */
export type Spot = readonly [x: number, y: number, reach: number, full: number];
type Point = readonly [x: number, y: number];

/** Spots in one shape, at most; seconds from one shape to the next. Each shows for twice as long, so two are always there. */
export const SPOTS = 28, BEAT = 0.49;
/** Squares a second. */
const PACE = [1.1, 2.1] as const;
const between = (random: Random, a: number, b: number): number => a + (b - a) * random();

interface Arm { bend: number; curl: number; long: number; pulse: number; from: number }
export interface Crawl { seconds: number; way: (t: number) => Point; shape(n: number): Spot[]; arms: number; /** Which of the lattice's colours it has, and which its odd squares. */ hues: readonly [number, number] }

/** How many colours there are to choose from. */
export const HUES = 5;

export function crawl(cols: number, rows: number, random: Random): Crawl {
  // From one of the four sides, or now and then from somewhere on the floor, any way that leads over it.
  const side = Math.floor(random() * 4), along = random(), inside = random() < 0.25;
  const start: Point = inside ? [between(random, 1.5, cols - 1.5), between(random, 1.5, rows - 1.5)] : side < 2 ? [side ? cols - 0.4 : 0.4, along * rows] : [along * cols, side > 2 ? rows - 0.4 : 0.4];
  let heading = inside ? random() * 2 * Math.PI : Math.atan2(rows / 2 - start[1], cols / 2 - start[0]) + between(random, -1.1, 1.1);
  const stops: Point[] = [start], legs = 3 + Math.floor(random() * 4);
  for (let i = 0; i < legs; i++) {
    const [x, y] = stops[i]!, far = between(random, 1.1, 3);
    // Off the floor it doesn't go: it turns until there is room ahead.
    for (let k = 0; k < 12; k++) {
      const nx = x + Math.cos(heading) * far, ny = y + Math.sin(heading) * far;
      if ((nx > 0.6 && ny > 0.6 && nx < cols - 0.6 && ny < rows - 0.6) || k === 11) { stops.push([Math.min(cols - 0.6, Math.max(0.6, nx)), Math.min(rows - 0.6, Math.max(0.6, ny))]); break; }
      heading += k % 2 ? 0.55 * (k + 1) : -0.55 * (k + 1);
    }
    // A bend each time, a sharp one now and then.
    heading += (random() < 0.5 ? -1 : 1) * between(random, 0.15, random() < 0.3 ? 2.2 : 1);
  }
  const lengths = stops.slice(1).map((p, i) => Math.hypot(p[0] - stops[i]![0], p[1] - stops[i]![1])), whole = lengths.reduce((a, b) => a + b, 0), pace = between(random, ...PACE), seconds = Math.min(8, Math.max(2.6, whole / pace));
  /** Through the stops in a smooth line, at an even pace. */
  const way = (t: number): Point => {
    let d = Math.min(1, Math.max(0, t / seconds)) * whole, i = 0;
    while (i < lengths.length - 1 && d > lengths[i]!) d -= lengths[i++]!;
    const u = lengths[i]! > 0 ? Math.min(1, d / lengths[i]!) : 0, at = (k: number) => stops[Math.min(stops.length - 1, Math.max(0, k))]!, [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const on = (k: 0 | 1): number => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * u * u * u);
    return [on(0), on(1)];
  };
  // None, or up to three.
  const count = [0, 1, 2, 2, 3][Math.floor(random() * 5)]!, size = between(random, 0.8, 1.2), lean = random() < 0.5 ? -1 : 1;
  const arms: Arm[] = Array.from({ length: count }, (_, i) => ({ bend: (i % 2 ? -lean : lean) * between(random, 0.15, 1.15), curl: between(random, -0.36, 0.36), long: between(random, 5, 8), pulse: random() * 6.283, from: between(random, 0.2, 0.55) }));
  const first = Math.floor(random() * HUES);
  return {
    seconds, way, arms: count, hues: [first, (first + 1 + Math.floor(random() * (HUES - 1))) % HUES],
    shape(n) {
      const t = n * BEAT, [x, y] = way(t), [px, py] = way(t - 0.3), [qx, qy] = way(t + 0.3), back = Math.atan2(py - qy, px - qx), out: Spot[] = [];
      // The clump: three or four that hardly hold together.
      for (let i = 3 + Math.floor(random() * 2); i > 0; i--) { const a = random() * 2 * Math.PI, r = 0.62 * Math.sqrt(random()) * size; out.push([x + Math.cos(a) * r, y + Math.sin(a) * r, between(random, 0.42, 0.72) * size, between(random, 0.7, 1.15)]); }
      for (const arm of arms) {
        const long = Math.min(7, arm.long * (0.72 + 0.28 * Math.sin(arm.pulse + t * 1.7))), a0 = back + arm.bend;
        let a = a0, ax = x + Math.cos(a0) * arm.from, ay = y + Math.sin(a0) * arm.from;
        for (let i = 0; i < long; i++) { ax += Math.cos(a) * 0.4; ay += Math.sin(a) * 0.4; a += arm.curl + (random() - 0.5) * 0.4; out.push([ax, ay, 0.34 - 0.012 * i, 2 - 0.2 * i]); }
      }
      // Left behind.
      for (const late of [0.9, 1.5]) if (t > late && random() < 0.6) { const [bx, by] = way(t - late - 0.4 * random()); out.push([bx + (random() - 0.5) * 0.9, by + (random() - 0.5) * 0.9, 0.27, 0.65]); }
      return out.slice(0, SPOTS);
    },
  };
}
