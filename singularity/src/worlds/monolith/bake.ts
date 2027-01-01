/** The three slow jobs, each a plain function of the board's size, and the way to them through a worker. */
import { CUBE, DISC, Q, MARGIN } from '../../scene/layout';
import { floorOf, plates, terrain, type Tris } from './ground';
import { land, type Land } from './land';
import { cutStone, type StoneName, type Surface, type V3 } from './rock';
import { chiselled, grain, wear, type Sheet } from './sheets';

/** Towards the light: the last of the dusk, behind Dark's end and a little to Light's right. */
export const SUN: V3 = (() => { const v = [0.52, 0.66, -0.78], l = Math.hypot(...v); return v.map((c) => c / l) as unknown as V3; })();
export const MOON: V3 = (() => { const v = [0.34, 0.09, -0.94], l = Math.hypot(...v); return v.map((c) => c / l) as unknown as V3; })();

export interface Size { rows: number; cols: number; /** Detail, 0.6 to 1. */ fine: number; /** Largest side of a sheet. */ sheet: number }
export interface Cast { key: string; cells: readonly V3[] | null; stone: StoneName; seed: number }
export interface Ground { floor: Tris; plates: Tris; terrain: Tris; board: Sheet; wear: Sheet }
export interface Jobs {
  ground: [Size, Ground];
  land: [Size, Land];
  skin: [{ size: number; casts: readonly Cast[]; fine: number }, { grain: Uint8Array; stones: [string, Surface][] }];
}

/** Half extents of the camera's room, and the distance from the middle that all rock keeps. */
export const roomOf = (rows: number, cols: number): number => Math.max(24, Math.max(rows, cols) * Q * 1.62);
export const clearOf = (s: Size): number => roomOf(s.rows, s.cols) * Math.SQRT2 + 3;
export const extent = (s: Size) => ({ hx: (s.cols * Q) / 2 + MARGIN, hz: (s.rows * Q) / 2 + MARGIN });

export const cast = (c: Pick<Cast, 'cells' | 'stone' | 'seed'>, fine: number): Surface =>
  cutStone({ cells: c.cells, disc: c.cells ? null : { r: DISC.radius, h: DISC.height }, cube: CUBE, stone: c.stone, seed: c.seed, fine: (c.cells ? 10 : 7.5) * fine });

export const JOBS: { [K in keyof Jobs]: (q: Jobs[K][0]) => Jobs[K][1] } = {
  ground(s) {
    const e = extent(s), floor = floorOf(e), p = plates(e, 2.15 / Math.sqrt(s.fine));
    return { floor: p.floor, plates: p.plates, terrain: terrain(e, floor, s.fine < 1 ? 140 : 220), board: chiselled(s.rows, s.cols, s.sheet), wear: wear(floor[0] + 2.6, floor[1] + 2.6, e.hx, e.hz, s.sheet * 0.75) };
  },
  land(s) {
    const e = extent(s), floor = floorOf(e), { heightAt } = plates(e, 2.15 / Math.sqrt(s.fine));
    return land({ floor, clear: clearOf(s), moon: Math.atan2(MOON[2], MOON[0]), sun: SUN, fine: s.fine, stones: s.fine < 1 ? 200 : 460, heightAt });
  },
  skin: (q) => ({ grain: grain(q.size), stones: q.casts.map((c) => [c.key, cast(c, q.fine)]) }),
};

/** Runs a job off the page. The signal drops it, worker and all. */
export function bake<K extends keyof Jobs>(kind: K, q: Jobs[K][0], signal: AbortSignal): Promise<Jobs[K][1]> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./bake.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<Jobs[K][1]>) => { w.terminate(); resolve(e.data); };
    w.onerror = (e) => { w.terminate(); reject(new Error(e.message || 'The land could not be made.')); };
    signal.addEventListener('abort', () => { w.terminate(); reject(new DOMException('Not needed any more', 'AbortError')); }, { once: true });
    w.postMessage({ kind, q });
  });
}
