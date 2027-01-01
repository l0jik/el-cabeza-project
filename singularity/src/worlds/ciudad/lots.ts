/** What stands on the empty squares: parks, courts, plazas, building sites. Low, but for its trees, so that a square still reads as free. */
import { Mason } from './massing';
import { CLOTHES, SKIN, person, pick, range, tree } from './props';

export type LotKind = 'park' | 'lawn' | 'plaza' | 'subway' | 'court' | 'site' | 'frame';
/** Heights of what is laid flat on a square, one on the other: any closer, and from across a big board the two can't be told apart and flicker. */
const ON = [0.004, 0.006, 0.008, 0.01] as const;
const S = 0.4, GRASS = '#7f9a62', GRASS2 = '#8ba56d', PATH = '#d3c9b0', WATER = '#6f90a3';

export function lot(kind: LotKind, random: () => number, steel = '#8e4a36'): Mason {
  const b = new Mason(Math.floor(random() * 900));
  const flat = (x0: number, z0: number, x1: number, z1: number, c: string, y = ON[0]) => b.box(x0, 0, z0, x1, y, z1, c, 'xXYzZ');
  const disc = (x: number, z: number, r: number, y: number, c: string, n = 28) => b.drum(x, 0, z, r, r, y, c, n);
  const crowd = (n: number) => { for (let i = 0; i < n; i++) person(b, range(random, -0.34, 0.34), range(random, -0.34, 0.34), pick(SKIN, random), pick(CLOTHES, random), 0.004); };
  const strip = (x0: number, z0: number, x1: number, z1: number, w: number, c: string, y: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0), nx = (-(z1 - z0) / len) * w * 0.5, nz = ((x1 - x0) / len) * w * 0.5;
    b.quad([x0 + nx, y, z0 + nz], [x1 + nx, y, z1 + nz], [x1 - nx, y, z1 - nz], [x0 - nx, y, z0 - nz], c);
  };
  const ring = (r: number, w: number, y: number, c: string, from = 0, to = 2 * Math.PI, x = 0, z = 0) => {
    const n = Math.max(8, Math.round((to - from) * 8));
    for (let i = 0; i < n; i++) {
      const a = from + ((to - from) * i) / n, e = from + ((to - from) * (i + 1)) / n, p = (t: number, q: number): [number, number, number] => [x + Math.sin(t) * q, y, z + Math.cos(t) * q];
      b.quad(p(a, r + w / 2), p(e, r + w / 2), p(e, r - w / 2), p(a, r - w / 2), c);
    }
  };
  const fence = (c: string, rail: string) => {
    const e = S - 0.004, h = 0.055;
    for (const [x0, z0, x1, z1] of [[-e, e - 0.006, e, e], [-e, -e, e, -e + 0.006], [-e, -e, -e + 0.006, e], [e - 0.006, -e, e, e]] as const) { b.box(x0, 0, z0, x1, h, z1, c); b.box(x0, h, z0, x1, h + 0.008, z1, rail); }
  };

  if (kind === 'park' || kind === 'lawn') {
    flat(-S, -S, S, S, GRASS);
    for (let i = 0; i < 5; i += 2) b.box(-S + (i * 2 * S) / 5, 0, -S, -S + ((i + 1) * 2 * S) / 5, ON[1], S, GRASS2, 'Y');
    if (kind === 'park') {
      disc(-0.17, -0.15, 0.135, ON[2], PATH); disc(-0.17, -0.15, 0.115, ON[3], WATER);
      let last: [number, number] = [-S, 0.24];
      for (let i = 1; i <= 10; i++) { const x = -S + (2 * S * i) / 10, z = 0.24 - 0.5 * (i / 10) ** 2.2; strip(last[0], last[1], x + 0.008, z, 0.05, PATH, ON[2]); last = [x, z]; }
      for (let i = 0, n = 0; n < 6 && i < 60; i++) {
        const x = range(random, -0.34, 0.34), z = range(random, -0.34, 0.34);
        if (Math.hypot(x + 0.17, z + 0.15) < 0.17 || Math.abs(z - (0.24 - 0.5 * ((x + S) / (2 * S)) ** 2.2)) < 0.05) continue;
        tree(b, x, z, range(random, 1.15, 1.6), random); n++;
      }
      crowd(3);
    } else {
      strip(-S, 0.12, S, 0.12, 0.05, PATH, ON[2]);
      for (let i = 0; i < 3; i++) tree(b, range(random, -0.33, 0.33), range(random, -0.33, 0), range(random, 1.3, 1.9), random);
      crowd(2);
    }
  } else if (kind === 'plaza') {
    flat(-S, -S, S, S, '#d5c9b2');
    for (let i = 0; i < 5; i++) ring(0.375 - i * 0.042, 0.02, ON[1], i % 2 ? '#bfb196' : '#e5dcc9');
    disc(0, 0, 0.17, 0.016, '#b7a98d', 32); disc(0, 0, 0.148, 0.0185, WATER, 32); disc(0, 0, 0.05, 0.03, '#c6b99d', 16);
    b.drum(0, 0.03, 0, 0.007, 0.002, 0.07, '#dcebf2', 6);
    for (const x of [-0.31, 0.31]) for (const z of [-0.31, 0.31]) { b.box(x - 0.036, 0.004, z - 0.036, x + 0.036, 0.026, z + 0.036, '#a2967f'); tree(b, x, z, 1.05, random, { y: 0.02 }); }
    crowd(4);
  } else if (kind === 'court') {
    flat(-S, -S, S, S, '#56707f'); b.box(-0.35, 0, -0.28, 0.35, ON[1], 0.28, '#b06f56', 'Y');
    const y = ON[2], w = 0.0085, c = '#efe9db';
    for (const z of [-0.255, 0.255]) strip(-0.33, z, 0.33, z, w, c, y);
    for (const x of [-0.33, 0, 0.33]) strip(x, -0.255, x, 0.255, w, c, y);
    ring(0.07, w, y, c);
    for (const s of [-1, 1]) {
      ring(0.15, w, y, c, s > 0 ? Math.PI : 0, s > 0 ? 2 * Math.PI : Math.PI, s * 0.33, 0);
      b.drum(s * 0.35, 0, 0, 0.004, 0.004, 0.1, '#33373d', 6, null); b.box(s * 0.335 - 0.002, 0.075, -0.026, s * 0.335 + 0.002, 0.108, 0.026, '#f4f4f0');
    }
    crowd(5);
  } else if (kind === 'subway') {
    flat(-S, -S, S, S, '#cfc8ba');
    for (let i = 1; i < 6; i++) { const a = -S + (i * 2 * S) / 6; strip(a, -S, a, S, 0.004, '#aaa292', ON[1]); strip(-S, a, S, a, 0.004, '#aaa292', ON[1]); }
    for (const [x, z] of [[-0.16, -0.17], [0.16, 0.18]] as const) {
      b.box(x - 0.13, 0, z - 0.065, x + 0.13, ON[2], z + 0.065, '#1b1c20', 'Y');
      for (let i = 0; i < 6; i++) b.box(x - 0.12 + i * 0.03, 0, z - 0.06, x - 0.108 + i * 0.03, ON[3], z + 0.06, '#6b6c72', 'Y');
      for (const s of [-1, 1]) b.box(x - 0.13, 0.004, z + s * 0.065 - 0.003, x + 0.13, 0.03, z + s * 0.065 + 0.003, '#4a4e55');
      b.box(x - 0.14, 0.085, z - 0.08, x + 0.14, 0.092, z + 0.08, '#8fb0bf');
      for (const s of [-1, 1]) b.box(x - 0.125, 0, z + s * 0.066 - 0.003, x - 0.118, 0.085, z + s * 0.066 + 0.003, '#3a3e44');
    }
    b.drum(0.02, 0, -0.02, 0.005, 0.005, 0.14, '#3a3e44', 6, null);
    b.glow = 1.6; b.box(-0.018, 0.13, -0.026, 0.058, 0.17, -0.014, '#d8282a'); b.glow = 0;
    crowd(5);
  } else {
    flat(-S, -S, S, S, '#8e7a5e');
    fence('#c8a878', '#e8b81b');
    if (kind === 'site') {
      b.box(-0.27, 0, -0.27, 0.12, ON[1], 0.08, '#5a4632', 'Y'); b.box(-0.22, 0, -0.22, 0.07, ON[2], 0.03, '#40301f', 'Y');
      for (let i = 0; i < 4; i++) b.drum(-0.17 + i * 0.065, 0.006, -0.1, 0.006, 0.006, 0.045, '#9a5a44', 5);
      // A digger, a site hut, a stack of slabs.
      b.box(0.17, 0.004, -0.2, 0.27, 0.024, -0.12, '#26272a'); b.box(0.18, 0.024, -0.195, 0.26, 0.066, -0.125, '#e8b81b');
      b.quad([0.18, 0.05, -0.152], [0.06, 0.095, -0.152], [0.06, 0.107, -0.152], [0.18, 0.068, -0.152], '#e8b81b'); b.quad([0.06, 0.095, -0.165], [0.18, 0.05, -0.165], [0.18, 0.068, -0.165], [0.06, 0.107, -0.165], '#e8b81b');
      b.box(0.056, 0.03, -0.166, 0.068, 0.1, -0.151, '#c99a14');
      b.box(-0.3, 0.004, 0.2, -0.12, 0.07, 0.3, '#eceeea'); b.box(-0.302, 0.04, 0.198, -0.118, 0.052, 0.302, '#2f6fb8', 'xXzZ');
      for (let i = 0; i < 3; i++) b.box(0.12, 0.005 + i * 0.015, 0.19, 0.3, 0.016 + i * 0.015, 0.27, '#a5a5a0');
      crowd(2);
    } else {
      const storey = 0.215, s = 0.235, t = 0.0095;
      const post = (x: number, z: number, h: number) => { b.box(x - t, 0, z - t * 0.35, x + t, h, z + t * 0.35, steel, 'xXYzZ'); b.box(x - t * 0.35, 0, z - t, x + t * 0.35, h, z + t, steel, 'xXzZ'); };
      for (const x of [-s, 0, s]) for (const z of [-s, 0, s]) post(x, z, x <= 0 && z <= 0 && x + z < 0 ? storey * 4.7 : storey * 4);
      for (let k = 1; k <= 4; k++) for (const u of [-s, 0, s]) if (k < 4 || u < s) { b.box(-s, k * storey - t, u - t * 0.6, s, k * storey + t, u + t * 0.6, steel); b.box(u - t * 0.6, k * storey - t, -s, u + t * 0.6, k * storey + t, s, steel); }
      for (const [k, part] of [[1, 1], [2, 1], [3, 0.5]] as const) b.box(-s, k * storey + t, -s, s, k * storey + t + 0.008, -s + 2 * s * part, '#bcbab4');
      for (let i = 0; i < 3; i++) b.box(-0.2, 0.006 + i * 0.014, 0.31, 0.14, 0.016 + i * 0.014, 0.335, steel);
      b.glow = 2.6;
      for (let k = 1; k <= 3; k++) for (let i = 0; i <= 6; i++) { const u = -s + (i * s) / 3; b.box(u - 0.005, k * storey - 0.03, s + 0.012, u + 0.005, k * storey - 0.02, s + 0.022, '#ffe2a4'); b.box(s + 0.012, k * storey - 0.03, u - 0.005, s + 0.022, k * storey - 0.02, u + 0.005, '#ffe2a4'); }
      b.glow = 0;
    }
  }
  return b;
}
