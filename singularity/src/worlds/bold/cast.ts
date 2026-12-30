/** Concrete, cast iron, worn composite: cloudy tone, pores, and the marks of planks if it was cast against them. No DOM, so it runs in a worker. */
import { stream } from '../monolith/rock';
import { tile } from '../monolith/sheets';

type Rgb = readonly [number, number, number];
export interface Cast { seed: number; /** Darkest and lightest, sRGB 0..255. */ low: Rgb; high: Rgb; planks?: number; pores: number; relief: number; scratches?: number }
/** Two pictures: colour, and the slope of the surface. */
export interface Relief { tone: Uint8ClampedArray<ArrayBuffer>; slope: Uint8ClampedArray<ArrayBuffer> }

export function relief(size: number, c: Cast): Relief {
  const r = stream(c.seed), broad = tile(size, 3, 6, r), fine = tile(size, 64, 2, r), height = new Float32Array(size * size), planks = c.planks ?? 0;
  const board = Array.from({ length: Math.max(1, planks) }, () => ({ tone: (r() - 0.5) * 0.24, step: r() * 0.35, shift: Math.floor(r() * size) }));
  const pits: [number, number, number][] = Array.from({ length: c.pores }, () => [r() * size, r() * size, 0.8 + r() ** 5 * (size / 80)]), hole = new Float32Array(size * size);
  for (const [px, py, pr] of pits) for (let y = Math.floor(py - pr); y <= py + pr; y++) for (let x = Math.floor(px - pr); x <= px + pr; x++) {
    const d = Math.hypot(x - px, y - py) / pr;
    if (d < 1) { const i = ((y + size) % size) * size + ((x + size) % size); hole[i] = Math.max(hole[i]!, 1 - d * d); }
  }
  const tone = new Uint8ClampedArray(size * size * 4), slope = new Uint8ClampedArray(size * size * 4), wide = size / Math.max(1, planks);
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const b = board[Math.min(board.length - 1, Math.floor(y / wide))]!, seam = planks ? Math.min(y % wide, wide - (y % wide)) : 9;
    // Wood grain: noise drawn out along the plank.
    const streak = planks ? fine[((y * 3 + b.shift) % size) * size + ((x >> 4) + b.shift) % size]! - 0.5 : 0, cut = seam < 1.6 ? 1 : 0;
    height[i] = broad[i]! * 0.8 + fine[i]! * 0.22 + streak * 0.35 + b.step - hole[i]! * 1.3 - cut * 0.7;
    const t = Math.min(1, Math.max(0, 0.5 + (broad[i]! - 0.5) * 1.5 + (fine[i]! - 0.5) * 0.35 + (planks ? b.tone : 0) + streak * 0.3 - hole[i]! * 0.55 - cut * 0.35));
    for (let a = 0; a < 3; a++) tone[i * 4 + a] = c.low[a]! + (c.high[a]! - c.low[a]!) * t;
    tone[i * 4 + 3] = 255;
  }
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const dx = (height[y * size + ((x + 1) % size)]! - height[y * size + ((x + size - 1) % size)]!) * c.relief, dy = (height[((y + 1) % size) * size + x]! - height[((y + size - 1) % size) * size + x]!) * c.relief, l = Math.hypot(dx, dy, 1);
    slope[i * 4] = 127.5 - (127.5 * dx) / l; slope[i * 4 + 1] = 127.5 + (127.5 * dy) / l; slope[i * 4 + 2] = 127.5 + 127.5 / l; slope[i * 4 + 3] = 255;
  }
  return { tone, slope };
}
