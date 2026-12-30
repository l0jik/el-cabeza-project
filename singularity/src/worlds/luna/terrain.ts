/**
 * The ground: one surface of regolith from the board out to the hills, swelling and pocked
 * with craters. The board is a levelled stretch of it with the squares marked out in worn paint
 * and a small lamp at every corner. Under each building the ground is level, and against some
 * walls the dust has banked up; that much is settled again after every move.
 */
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, MeshStandardMaterial, Vector2, type Texture, type Vector3 } from 'three';
import type { Piece } from '../../core/types';
import { smooth } from '../../scene/ease';
import { hash, seeded } from '../../scene/kit';
import { CUBE, DISC, Q, type Layout } from '../../scene/layout';
import type { Tier } from '../../scene/world';

const EXTENT = 72, NEAR = 14.4, ROLL = 0.036;
const step01 = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : smooth(x));
const SEGMENTS: Record<Tier, number> = { low: 200, mid: 260, high: 300 };

export class Terrain {
  mesh!: Mesh<BufferGeometry, MeshStandardMaterial>;
  /** How dark the plain is round the board; 1 is as it was. */
  readonly dim = { value: 1 };
  readonly #n: number;
  /** Rows of vertices stand close together by the board and spread out towards the hills. */
  readonly #xs: Float32Array;
  readonly #base: Float32Array;
  /** 1 on the board, 0 a little way off. */
  readonly #level: Float32Array;
  #height!: Float32Array;
  #from = Infinity;
  #to = 0;

  constructor(readonly layout: Layout, readonly tier: Tier) {
    const n = (this.#n = SEGMENTS[tier] + 1), near = Math.max(NEAR, layout.span * 0.72), xs = (this.#xs = new Float32Array(n));
    this.#base = new Float32Array(n * n);
    this.#level = new Float32Array(n * n);
    for (let i = 0; i < n; i++) { const u = (2 * i) / (n - 1) - 1, a = Math.abs(u); xs[i] = Math.sign(u) * (near * a + (EXTENT - near) * a ** 3); }
  }

  /** The heavy part, in short steps: run it through to the end before anything else is asked. */
  *build(sun: Vector3, ground: Texture): Generator<void> {
    const n = this.#n, xs = this.#xs, h = this.#base, level = this.#level, { layout, tier } = this, bright = new Float32Array(n * n);
    const random = seeded(4242), range = (a: number, b: number) => a + (b - a) * random();

    const swells = [[38, 0.42], [17, 0.2], [9, 0.09], [5, 0.035], [3, 0.012]].map(([length, size]) => { const a = range(0, 6.283); return [Math.cos(a) * 6.283 / length!, Math.sin(a) * 6.283 / length!, range(0, 6.283), size!] as const; });
    const swell = (x: number, z: number) => { let v = 0; for (const [a, b, phase, size] of swells) v += size * Math.sin(x * a + z * b + phase); return v; };
    for (let j = 0, k = 0; j < n; j++, yield) for (let i = 0; i < n; i++, k++) {
      const x = xs[i]!, z = xs[j]!, a = Math.atan2(z, x), far = step01((Math.hypot(x, z) - 26) / 34);
      h[k] = swell(x, z) + far * (2.1 + 1.7 * Math.sin(a * 5 + 1.3) * Math.sin(a * 3.1 + 0.4) + 0.7 * Math.sin(a * 13 + 0.7) + 0.6 * swell(x * 0.23, z * 0.23));
      bright[k] = 1 + 0.1 * swell(x * 0.6 + 13, z * 0.6 - 7);
    }

    const crater = (cx: number, cz: number, r: number, depth: number, rim: number, fresh: number, floor: number) => {
      const out = r * 2.3, i1 = Math.min(n - 1, this.#at(cx + out) + 1), j1 = Math.min(n - 1, this.#at(cz + out) + 1);
      for (let j = this.#at(cz - out); j <= j1; j++) for (let i = this.#at(cx - out); i <= i1; i++) {
        const q = Math.hypot(xs[i]! - cx, xs[j]! - cz) / r, k = j * n + i;
        if (q < 1) { h[k]! += rim - (depth + rim) * (1 - q * q); bright[k]! -= floor * (1 - q * q); }
        else if (q < 2.3) h[k]! += rim * Math.exp(-(((q - 1) / 0.42) ** 2));
        if (fresh) bright[k]! += fresh * Math.exp(-(((q - 1.04) / 0.32) ** 2));
      }
    };
    const few = tier === 'low' ? 0.6 : 1, close = Math.round(330 * few), all = Math.round(630 * few);
    for (let k = 0; k < all; k++) {
      const byBoard = k < close, away = byBoard ? 24 * Math.sqrt(random()) : range(24, 66), a = random() * 6.283;
      const r = 0.26 + (byBoard ? (away < 12 ? 1.4 : 3.2) : 6) * random() ** 3.2, depth = r * range(0.18, 0.3);
      crater(Math.cos(a) * away, Math.sin(a) * away, r, depth, depth * 0.3, random() < 0.2 ? range(0.12, 0.26) : 0, 0.05);
      yield;
    }

    // The board, levelled: no swell and no crater but a low roll and a few old ones worn shallow.
    for (let j = 0, k = 0; j < n; j++, yield) for (let i = 0; i < n; i++, k++) {
      const x = xs[i]!, z = xs[j]!, off = step01((Math.max(Math.abs(x) - layout.width / 2, Math.abs(z) - layout.depth / 2) - 0.5) / 3.4);
      level[k] = 1 - off;
      h[k] = h[k]! * off + (1 - off) * ROLL * (0.7 * Math.sin(x * 0.9 + 1.1 * Math.sin(z * 0.43) + 0.4) * Math.sin(z * 0.77 + 0.9 * Math.sin(x * 0.51) + 2) + 0.3 * Math.sin(x * 2.1 + z * 1.3));
      bright[k] = bright[k]! * off + 1.04 * (1 - off);
      if (off < 1) { this.#from = Math.min(this.#from, j); this.#to = Math.max(this.#to, j); }
    }
    for (let k = 0; k < 13; k++) {
      const r = range(0.35, 1.3);
      crater(range(-0.5, 0.5) * layout.width, range(-0.5, 0.5) * layout.depth, r, 0.012 + 0.008 * r, 0.004, range(0.06, 0.12), 0.1);
    }
    this.#height = h.slice();

    // Craters and hills throw long shadows, and a hillside never moves: worked out once, for every point.
    const lit = new Float32Array(n * n), reach = 26, rise = sun.y / Math.hypot(sun.x, sun.z), ux = sun.x / Math.hypot(sun.x, sun.z), uz = sun.z / Math.hypot(sun.x, sun.z);
    for (let j = 0, k = 0; j < n; j++, yield) for (let i = 0; i < n; i++, k++) {
      if (level[k] === 1) { lit[k] = 1; continue; }
      const x = xs[i]!, z = xs[j]!;
      let open = 1;
      for (let d = 0.18; d < reach && open > 0; d *= 1.32) {
        const px = x + ux * d, pz = z + uz * d;
        if (Math.abs(px) >= EXTENT || Math.abs(pz) >= EXTENT) break;
        open = Math.min(open, 0.5 + (h[k]! + rise * d - this.#sample(h, px, pz)) / (0.035 + 0.05 * d));
      }
      lit[k] = Math.max(level[k]!, step01(open));
    }

    const pos = new Float32Array(n * n * 3), look = new Float32Array(n * n * 2), index = new Uint32Array((n - 1) ** 2 * 6);
    for (let j = 0, k = 0; j < n; j++, yield) for (let i = 0; i < n; i++, k++) {
      pos[k * 3] = xs[i]!; pos[k * 3 + 1] = h[k]!; pos[k * 3 + 2] = xs[j]!;
      look[k * 2] = Math.max(0.6, Math.min(1.35, bright[k]!)); look[k * 2 + 1] = lit[k]!;
    }
    for (let j = 0, o = 0; j < n - 1; j++, yield) for (let i = 0; i < n - 1; i++) {
      const a = j * n + i;
      index[o++] = a; index[o++] = a + n; index[o++] = a + 1; index[o++] = a + 1; index[o++] = a + n; index[o++] = a + n + 1;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3).setUsage(DynamicDrawUsage));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(n * n * 3), 3).setUsage(DynamicDrawUsage));
    g.setAttribute('look', new BufferAttribute(look, 2));
    g.setIndex(new BufferAttribute(index, 1));
    this.mesh = new Mesh(g, regolith(layout, ground, this.dim));
    for (let j = 0; j < n; j++, yield) this.#normals(j, j);
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = -5;
    this.mesh.frustumCulled = false;
  }

  /** The last row at or before a coordinate. */
  #at(x: number): number {
    let lo = 0, hi = this.#n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (this.#xs[mid]! <= x) lo = mid; else hi = mid; }
    return lo;
  }
  #sample(a: Float32Array, x: number, z: number): number {
    const xs = this.#xs, n = this.#n, i = this.#at(x), j = this.#at(z), clamp = (v: number) => Math.max(0, Math.min(1, v));
    const u = clamp((x - xs[i]!) / (xs[i + 1]! - xs[i]!)), v = clamp((z - xs[j]!) / (xs[j + 1]! - xs[j]!)), k = j * n + i;
    return (a[k]! * (1 - u) + a[k + 1]! * u) * (1 - v) + (a[k + n]! * (1 - u) + a[k + n + 1]! * u) * v;
  }

  /** The ground as it lies without buildings, so it can be asked about before anything has moved. */
  heightAt = (x: number, z: number): number => this.#sample(this.#base, x, z);

  #normals(from: number, to: number): void {
    const n = this.#n, xs = this.#xs, h = this.#height, out = this.mesh.geometry.attributes['normal']!.array;
    for (let j = from; j <= to; j++) {
      const up = Math.max(0, j - 1), down = Math.min(n - 1, j + 1), dz = xs[down]! - xs[up]!;
      for (let i = 0; i < n; i++) {
        const l = Math.max(0, i - 1), r = Math.min(n - 1, i + 1);
        const a = (h[j * n + r]! - h[j * n + l]!) / (xs[r]! - xs[l]!), b = (h[down * n + i]! - h[up * n + i]!) / dz, s = 1 / Math.hypot(a, 1, b), k = (j * n + i) * 3;
        out[k] = -a * s; out[k + 1] = s; out[k + 2] = -b * s;
      }
    }
  }

  /** Levels the ground under each building and banks dust against some of its walls: the same walls wherever it goes. */
  settle(pieces: readonly Piece[]): void {
    const n = this.#n, xs = this.#xs, h = this.#height, base = this.#base, a = this.#from, b = this.#to, g = this.mesh.geometry;
    h.set(base.subarray(a * n, (b + 1) * n), a * n);
    for (const p of pieces) {
      const round = p.type === 'cabeza', cx = this.layout.x(p.col + p.w / 2), cz = this.layout.z(p.row + p.h / 2), flat = this.heightAt(cx, cz);
      const hx = round ? DISC.radius : (p.w * CUBE) / 2, hz = round ? DISC.radius : (p.h * CUBE) / 2, random = seeded(hash(p.id)), phase = random() * 9;
      const banks = [0, 1, 2, 3].map(() => (random() < 0.5 ? 0.05 + 0.055 * random() : 0));
      for (let j = Math.max(a, this.#at(cz - hz - 0.75)), j1 = Math.min(b, this.#at(cz + hz + 0.75) + 1); j <= j1; j++) for (let i = this.#at(cx - hx - 0.75), i1 = this.#at(cx + hx + 0.75) + 1; i <= i1; i++) {
        const k = j * n + i, x = xs[i]! - cx, z = xs[j]! - cz, ox = Math.abs(x) - hx, oz = Math.abs(z) - hz, on = this.#level[k]!;
        const d = round ? Math.hypot(x, z) - hx : ox > 0 && oz > 0 ? Math.hypot(ox, oz) : Math.max(ox, oz);
        const wall = ox > oz ? (x > 0 ? 0 : 1) : z > 0 ? 2 : 3, bank = banks[wall]! * (round ? 0.5 : 1);
        h[k] = flat + (h[k]! - flat) * (1 - (1 - step01((d - 0.02) / 0.34)) * on);
        if (bank && d > -0.08 && d < 0.7) h[k]! += on * bank * (0.75 + 0.45 * Math.sin((wall < 2 ? z : x) * 3.1 + phase)) * Math.exp(-(((d - 0.05) / 0.2) ** 2)) * step01((d + 0.1) / 0.14);
      }
    }
    const pos = g.attributes['position'] as BufferAttribute, nor = g.attributes['normal'] as BufferAttribute;
    for (let k = a * n; k < (b + 1) * n; k++) pos.array[k * 3 + 1] = h[k]!;
    this.#normals(a, b);
    for (const at of [pos, nor]) { at.clearUpdateRanges(); at.addUpdateRange(a * n * 3, (b - a + 1) * n * 3); at.needsUpdate = true; }
  }

  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** Dust from one tiling photograph-like map (red, green: slope; blue: brightness), the board's marks drawn over it. */
function regolith(layout: Layout, ground: Texture, dim: { value: number }): MeshStandardMaterial {
  // Drawn a hair further off than it is, so nothing laid flat on the board sinks into its roll.
  const m = new MeshStandardMaterial({ color: 0x838280, roughness: 0.96, metalness: 0, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 700 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { ground: { value: ground }, dim, size: { value: new Vector2(layout.cols, layout.rows) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 look; varying vec2 vLook; varying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLook = look; vAt = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D ground; uniform vec2 size; uniform float dim; varying vec2 vLook; varying vec3 vAt; const float Q = ${Q.toFixed(4)};`)
      .replace('#include <map_fragment>', `
        vec2 p = vAt.xz; float px = length(fwidth(p)) + 1e-5, away = length(vViewPosition);
        // Three scales, turned against each other, so the tile never shows.
        vec3 a = texture2D(ground, p * .25).rgb, b = texture2D(ground, vec2(p.y, -p.x) * .083 + .31).rgb, c = texture2D(ground, vec2(p.x + p.y, p.y - p.x) * .021 + .77).rgb;
        vec2 sa = a.rg - .502, sb = b.rg - .502, sc = c.rg - .502;
        vec2 slope = vec2(sa.x, -sa.y) * 1.05 + vec2(sb.y, sb.x) * .9 + vec2(sc.x + sc.y, sc.x - sc.y) * .45;
        float tone = 1. + (a.b - .5) * 1. + (b.b - .5) * 1.1 + (c.b - .5) * 1.;
        diffuseColor.rgb *= vLook.x * tone;
        { vec2 o = abs(p) - size * Q * .5; diffuseColor.rgb *= mix(1., dim, smoothstep(0., 1.6, length(max(o, 0.)))); }
        vec2 grid = p / Q + size * .5, edge = abs(p) - size * Q * .5; float out_ = max(edge.x, edge.y);
        vec2 l = abs(fract(grid + .5) - .5) * Q; vec2 near = clamp(floor(grid + .5), vec2(0.), size); float stud = length(p - (near - size * .5) * Q);
        // Trodden, swept a little paler, and worn where feet and wheels have crossed the paint.
        float on = smoothstep(.12, -.02, out_), worn = smoothstep(.36, .62, b.b + .35 * (a.b - .5));
        diffuseColor.rgb *= 1. + .10 * on; slope *= 1. - .6 * on;
        float fine = (1. - smoothstep(.013 - px * .3, .013 + px * .7, min(l.x, l.y))) * step(out_, .02) * min(1., .034 / px);
        float frame = 1. - smoothstep(.024, .024 + px, abs(out_ - .085));
        float paint = max(fine * mix(.4, .85, worn), frame * mix(.7, 1., worn));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .73, .74), paint * .85);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.03), 1. - smoothstep(.045, .045 + px, stud));
        float lamp = 1. - smoothstep(.028, .028 + px, stud);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8), lamp);`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(slope.x, 0., slope.y, 0.)).xyz / (1. + away * .012));')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(.30, .62, 1.) * (lamp * 1.1 + .16 * exp(-stud * 26.));')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= vLook.y; reflectedLight.directSpecular = vec3(0.);');
  };
  return m;
}
