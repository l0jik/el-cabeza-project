/**
 * The 1975 wooden set: a folding board of walnut and maple under lacquer, brass
 * latches, and blocks of walnut and olive ash cut from the solid. The blocks' grain is
 * worked out in the block's own space, so end grain shows rings and turns with a roll.
 */
import { breathe } from '../../scene/pace';
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, BackSide, Group, Mesh,
  MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, TorusGeometry, Vector3, type Object3D,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Piece, Player, Ruleset, Square } from '../../core/types';
import { Bin, hash, noiseField, painted, seeded } from '../../scene/kit';
import { MARGIN, Q, SLAB, type Layout } from '../../scene/layout';
import { bodyGeometry, release, solidLook } from '../../scene/looks';
import { timberLook } from '../../scene/timber';
import { woodById, type Woods } from '../../scene/woods';
import type { MarkerSkin, PieceLook, Tier } from '../../scene/world';

export type Timber = { light: string; dark: string; figure: string; rings: number };
const MAPLE: Timber = { light: '#c29d68', dark: '#93703f', figure: '#aa8650', rings: 13 };
const WALNUT: Timber = { light: '#7d4a2d', dark: '#472a18', figure: '#5b3520', rings: 17 };
const FRAME: Timber = { light: '#57351e', dark: '#2c1a0e', figure: '#3e2415', rings: 19 };

const BLOCK: Record<Player, { light: number; dark: number; streak: number; rings: number; coat: number; line: number }> = {
  dark: { light: 0x4e2f1b, dark: 0x24130a, streak: 0x3a2213, rings: 7.5, coat: 0.5, line: 0x120a05 },
  light: { light: 0xb08a55, dark: 0x6e4e28, streak: 0x957343, rings: 5.5, coat: 0.45, line: 0x2c1a0e },
};
/** The colour of a side's pieces from across the room, whatever they are cut from. */
export const lookOf = (side: Player, woods?: Woods): string | number => woodById(woods?.[side])?.look ?? BLOCK[side].light;
const PLIES = ['#c9a878', '#8e6a40', '#b99562', '#6e4e2c', '#c4a070', '#8a653a', '#b08a58'];
/** One pair of black holes is ringed in plain brass; a second pair is told apart by its blue enamel. */
const ENAMEL = [0xa33f33, 0x2f5fae];
const POCKET = 0.445, BEVEL = 0.035;

export interface WoodOptions {
  tier: Tier;
  /** Floor of a square cut out of the board, where there is no table under it. */
  floor?: number;
  /** What the pieces are cut from, if the player chose something else. */
  woods?(): Woods;
  /** Colour and width of the line round a chosen piece. */
  select?: number;
  halo?: number;
  brass?: number;
  /** The enamel that tells two pairs of black holes apart, and how broad it is laid. */
  enamel?: { colors: readonly [number, number]; broad: number };
}

export interface WoodSet {
  root: Object3D;
  setBoard(layout: Layout, rules: Ruleset): void;
  piece(p: Piece): PieceLook;
  hole(at: Square, index: number): Object3D;
  gap(at: Square): Object3D;
  dispose(): void;
}

/** A plank sawn from a log: the rings of a real trunk, cut along its length near the heart. Sawn a strip at a time, so that the page goes on answering. */
export async function plank(t: Timber, seed: number, w = 1024, h = 512): Promise<HTMLCanvasElement> {
  const r = seeded(seed), size = 256, n = noiseField(size, 8, 4, r), fine = noiseField(size, 64, 2, r);
  const at = (f: Float32Array, x: number, y: number) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), a = x - x0, b = y - y0, i = (y0 & 255) * size, j = ((y0 + 1) & 255) * size, k = x0 & 255, l = (x0 + 1) & 255;
    return (f[i + k]! * (1 - a) + f[i + l]! * a) * (1 - b) + (f[j + k]! * (1 - a) + f[j + l]! * a) * b;
  };
  const [A, B, C] = [t.light, t.dark, t.figure].map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))) as [number[], number[], number[]], heart = h * (0.3 + 0.4 * r());
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!, image = g.createImageData(w, h), out = image.data;
  let since = performance.now();
  for (let y = 0, o = 0; y < h; y++) {
    if (performance.now() - since > 12) { await breathe(); since = performance.now(); }
    for (let x = 0; x < w; x++, o += 4) {
      const warp = at(n, x * 0.09, y * 0.22) - 0.5, y1 = (y - heart) / h + warp * 0.3 + 0.03 * Math.sin(x * 0.006 + seed);
      const rad = Math.sqrt(y1 * y1 + 0.028 + 0.05 * at(n, x * 0.05 + 80, 9)) * t.rings, ring = rad - Math.floor(rad);
      const late = Math.min(1, Math.max(0, (ring - 0.45) / 0.4)) * (1 - Math.min(1, Math.max(0, (ring - 0.88) / 0.12)));
      const fibre = at(fine, x * 0.035, y * 0.9) * 0.6 + at(fine, x * 0.012 + 40, y * 0.35) * 0.4;
      const pore = at(fine, x * 0.11 + 9, y * 1.7) > 0.72 ? 0.2 : 0, streak = Math.max(0, at(n, x * 0.025 + 30, y * 0.3 + 120) - 0.5) * 1.6;
      const k = Math.min(1, Math.max(0, late * 0.46 + (fibre - 0.5) * 0.9 + pore + 0.06));
      for (let i = 0; i < 3; i++) { const v = A[i]! + (B[i]! - A[i]!) * k; out[o + i] = v + (C[i]! - v) * streak; }
      out[o + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  return c;
}

export async function woodSet(layout: Layout, rules: Ruleset, o: WoodOptions): Promise<WoodSet> {
  const bin = new Bin(), root = new Group(), slab = new Group(), plain = o.tier === 'low';
  root.add(slab);
  const maple = await plank(MAPLE, 11), walnut = await plank(WALNUT, 23), frame = await plank(FRAME, 37);
  const top = bin.add(plain
    ? new MeshStandardMaterial({ roughness: 0.42, envMapIntensity: 0.55 })
    : new MeshPhysicalMaterial({ roughness: 1, clearcoat: 0.36, clearcoatRoughness: 0.34, envMapIntensity: 0.36 }));
  const edgePicture = bin.add(painted(1024, 64, (g, w, h) => {
    g.drawImage(frame, 0, 100, 1024, 90, 0, 0, w, h);
    g.fillStyle = 'rgba(214,178,122,.5)'; g.fillRect(0, 5, w, 3);
    g.fillStyle = 'rgba(20,11,5,.5)'; g.fillRect(0, 8, w, 1.5); g.fillRect(0, h - 5, w, 5);
  }));
  edgePicture.wrapS = RepeatWrapping;
  const edge = bin.add(new MeshStandardMaterial({ map: edgePicture, roughness: 0.42, envMapIntensity: 0.6 }));
  const brass = bin.add(new MeshStandardMaterial({ color: o.brass ?? 0xc9a24a, metalness: 1, roughness: 0.34, envMapIntensity: 1.1 }));
  const plyPicture = bin.add(painted(64, 64, (g, w, h) => {
    PLIES.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, (i * h) / 7, w, h / 7 + 1); });
    const r = seeded(5);
    for (let i = 0; i < 260; i++) { g.fillStyle = r() < 0.5 ? 'rgba(40,22,8,.13)' : 'rgba(255,236,200,.1)'; g.fillRect(r() * w, r() * h, 1 + 9 * r(), 1); }
  }));
  const ply = new MeshStandardMaterial({ map: plyPicture, roughness: 0.8, envMapIntensity: 0.3 });
  const felt = new MeshStandardMaterial({ color: 0x0b0806, roughness: 1, envMapIntensity: 0.1, side: BackSide });
  const well = new MeshStandardMaterial({ color: 0x020101, roughness: 1, envMapIntensity: 0 });
  const under = new MeshStandardMaterial({ color: o.floor ?? 0, roughness: 1, envMapIntensity: 0.1 });
  for (const m of [ply, felt, well, under]) bin.add(m);
  const broad = o.enamel?.broad ?? 0.03, enamel = (o.enamel?.colors ?? ENAMEL).map((color) => bin.add(new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: o.enamel ? 0.35 : 0, roughness: 0.25, metalness: 0.1, envMapIntensity: 0.9 })));
  let here = rules, pictures: CanvasTexture[] = [];

  const setBoard = (l: Layout, now: Ruleset) => {
    here = now;
    for (const c of [...slab.children]) { (c as Mesh).geometry.dispose(); c.removeFromParent(); }
    pictures.forEach((t) => t.dispose());
    pictures = plain ? [face(l, now, maple, walnut, frame, 1024)] : [face(l, now, maple, walnut, frame, 2048), sheen(l)];
    top.map = pictures[0]!;
    if (!plain) top.roughnessMap = pictures[1]!;
    top.needsUpdate = true;
    const lid = new Mesh(lidGeometry(l, now), top), sides = new Mesh(sideGeometry(l), edge), metal = new Mesh(brassGeometry(l), brass);
    lid.receiveShadow = sides.receiveShadow = metal.receiveShadow = true;
    sides.castShadow = metal.castShadow = true;
    slab.add(lid, sides, metal);
  };
  setBoard(layout, rules);

  const blocks = { dark: block('dark', plain), light: block('light', plain) };
  bin.add(blocks.dark); bin.add(blocks.light);

  return {
    root, setBoard,
    piece(p) {
      const chosen = woodById(o.woods?.()[p.owner]);
      if (chosen) return timberLook(p, o.tier, chosen, { select: o.select ?? 0xffc22e, halo: o.halo ?? 0.045, env: 0.6 });
      const body = blocks[p.owner].clone(), r = seeded(hash(p.id)), b = BLOCK[p.owner];
      body.onBeforeCompile = blocks[p.owner].onBeforeCompile;
      body.customProgramCacheKey = blocks[p.owner].customProgramCacheKey;
      // A block is sawn with its longest side along the grain.
      const sizes = p.type === 'cabeza' ? [1, 0, 0] : [p.w, p.z, p.h], long = sizes.indexOf(Math.max(...sizes));
      body.userData = { at: new Vector3(r() * 7, r() * 1.5, r() * 1.5), along: new Vector3(+(long === 0), +(long === 1), +(long === 2)) };
      const shape = { edge: 0.055, detail: plain ? 2 : 3 }, look = solidLook(p, { body, ...shape, outline: { color: b.line, width: 0.009 } });
      const ring = new Color(o.select ?? 0xffc22e), width = o.halo ?? 0.045;
      let halo: Mesh<BufferGeometry, MeshBasicMaterial> | null = null;
      return {
        ...look,
        highlight(level) {
          if (level && !halo) look.mesh.add((halo = new Mesh(bodyGeometry(p, { ...shape, grow: width }), new MeshBasicMaterial({ side: BackSide, toneMapped: false }))));
          if (halo) { halo.visible = level > 0; halo.material.color.copy(ring).multiplyScalar(level === 2 ? 1 : 0.55); }
          // The lacquer catches a little of the same light.
          body.emissive.set(0xffb060).multiplyScalar([0, 0.012, 0.035][level]!);
        },
        dispose() { look.dispose(); body.dispose(); if (halo) { release(halo.geometry); halo.material.dispose(); } },
      };
    },
    hole(_, index) {
      const g = new Group(), wall = new Mesh(new CylinderGeometry(POCKET, POCKET, SLAB * 0.92, 48, 1, true), felt), floor = new Mesh(new CircleGeometry(POCKET, 48).rotateX(-Math.PI / 2), well);
      wall.position.y = -SLAB * 0.46; floor.position.y = -SLAB * 0.92;
      const ring = new Mesh(new TorusGeometry(POCKET + 0.012, 0.036, 12, 56).rotateX(Math.PI / 2).scale(1, 0.6, 1), brass);
      ring.position.y = 0.006;
      wall.receiveShadow = ring.castShadow = ring.receiveShadow = true;
      g.add(wall, floor, ring);
      if (here.blackHoles.length > 2) {
        const band = new Mesh(new TorusGeometry(POCKET - 0.01 - broad, broad, 10, 56).rotateX(Math.PI / 2).scale(1, 0.018 / broad, 1), enamel[index >> 1]!);
        band.position.y = -0.004;
        g.add(band);
      }
      return g;
    },
    gap() {
      const g = new Group(), h = Q / 2 - 0.012, walls: BufferGeometry[] = [];
      for (let i = 0; i < 4; i++) walls.push(new PlaneGeometry(2 * h, SLAB).translate(0, -SLAB / 2, -h).rotateY((i * Math.PI) / 2));
      const sawn = new Mesh(mergeGeometries(walls)!, ply);
      walls.forEach((w) => w.dispose());
      sawn.receiveShadow = true;
      g.add(sawn);
      if (o.floor !== undefined) {
        const floor = new Mesh(new PlaneGeometry(2 * h, 2 * h).rotateX(-Math.PI / 2), under);
        floor.position.y = -SLAB + 0.002;
        floor.receiveShadow = true;
        g.add(floor);
      }
      return g;
    },
    dispose() {
      for (const c of slab.children) (c as Mesh).geometry.dispose();
      pictures.forEach((t) => t.dispose());
      bin.dispose();
    },
  };
}

/** Gold inlay with a throb; a capture is a red double frame with a cross in it. */
export const woodMarker = (still: boolean): MarkerSkin => ({
  animated: !still,
  glsl: `
    float s = ${still ? '.55' : '.5 - .5 * cos(6.2832 * age / 1.15)'};
    vec2 b = h * mix(.93, .97, s * ${still ? '0.' : '1.'});
    float d = sdBox(p, b - .03) - .03, w = mix(.075, .085, crush);
    vec3 dark = vec3(.018, .008, .004), paint = mix(vec3(.77, .44, .06), vec3(.62, .03, .02), crush), hotp = mix(vec3(1., .58, .04), vec3(.95, .10, .05), crush);
    float core = line(d, w), rim = line(d, w + .075), glow = line(d, w * 2.6 + .04) * s;
    float inner = sdBox(p, h * .60), cross = min(abs(p.x * h.y - p.y * h.x), abs(p.x * h.y + p.y * h.x)) / length(h);
    float x = line(cross, .05) * step(inner, 0.), xr = line(cross, .09) * step(inner, 0.);
    core = max(core, crush * max(line(inner, .045), x)); rim = max(rim, crush * max(line(inner, .09), xr));
    float fill = smoothstep(.0, -.02, d) * mix(.2, .42, hot) * mix(1., 1.3, crush);
    vec3 c = mix(hotp, mix(dark, mix(paint, hotp, max(s * .8, hot)), core), max(rim * .92, core));
    return vec4(c, max(max(rim * .9, core), max(glow * .55, fill)));`,
  tint: { dark: 0xffc22e, light: 0xffc22e },
});

/** Solid wood: every pixel looks up where it lies in the log it was cut from. */
function block(side: Player, plain: boolean): MeshStandardMaterial {
  const b = BLOCK[side];
  const m = plain
    ? new MeshStandardMaterial({ roughness: 0.42, envMapIntensity: 0.55 })
    : new MeshPhysicalMaterial({ roughness: 0.46, clearcoat: b.coat, clearcoatRoughness: 0.32, envMapIntensity: 0.5 });
  const tones = { light: { value: new Color(b.light) }, dark: { value: new Color(b.dark) }, streakTone: { value: new Color(b.streak) }, rings: { value: b.rings } };
  m.customProgramCacheKey = () => `block-${plain}`;
  m.onBeforeCompile = function (this: MeshStandardMaterial, s) {
    Object.assign(s.uniforms, tones, { logAt: { value: this.userData['at'] ?? new Vector3() }, along: { value: this.userData['along'] ?? new Vector3(1, 0, 0) } });
    s.vertexShader = `varying vec3 vLog; uniform vec3 logAt; uniform vec3 along;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
      vLog = logAt + along.x * position.xyz + along.y * position.yzx + along.z * position.zxy;`);
    s.fragmentShader = `
      varying vec3 vLog; uniform vec3 light, dark, streakTone; uniform float rings; float woodLate;
      float wh(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float wn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(mix(wh(i), wh(i + vec3(1., 0., 0.)), f.x), mix(wh(i + vec3(0., 1., 0.)), wh(i + vec3(1., 1., 0.)), f.x), f.y),
                   mix(mix(wh(i + vec3(0., 0., 1.)), wh(i + vec3(1., 0., 1.)), f.x), mix(wh(i + vec3(0., 1., 1.)), wh(i + vec3(1.)), f.x), f.y), f.z); }
      vec3 timber(vec3 q) {
        // Detail finer than a pixel fades out instead of crawling.
        float px = length(fwidth(q));
        float warp = wn(q * vec3(.45, 2.4, 2.4)) * .7 + wn(q * vec3(1.1, 7., 7.)) * .2;
        float r = length(q.yz - vec2(-2.6, 1.3)) + warp * .22 + sin(q.x * 1.3) * .04, g = fract(r * rings);
        woodLate = mix(smoothstep(.62, .84, g) * (1. - smoothstep(.9, 1., g)), .25, smoothstep(.03, .12, px));
        float fibre = mix(wn(vec3(q.x * 2., q.yz * 60.)), .5, smoothstep(.006, .02, px)) * .6 + mix(wn(vec3(q.x * .9, q.yz * 22.)), .5, smoothstep(.02, .06, px)) * .4;
        float streak = smoothstep(.6, .92, wn(vec3(q.x * .3, q.yz * 4.)));
        return mix(mix(light, dark, clamp(woodLate * .5 + (fibre - .5) * .4, 0., 1.)), streakTone, streak * .4);
      }\n${s.fragmentShader}`
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= timber(vLog);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor += woodLate * .12;');
  };
  return m;
}

/** The whole top in one picture: mitred frame, stringing, squares with their grain turned, the fold. */
function face(l: Layout, rules: Ruleset, maple: HTMLCanvasElement, walnut: HTMLCanvasElement, frame: HTMLCanvasElement, res: number): CanvasTexture {
  const u = res / l.span;
  const picture = painted(Math.round(l.slabX * u), Math.round(l.slabZ * u), (g, w, h) => {
    const r = seeded(100), scale = 1024 / 5.6, m = MARGIN * u;
    g.imageSmoothingQuality = 'high';
    /** Lays a piece cut from a plank on a rectangle, grain along x or along z. */
    const lay = (from: HTMLCanvasElement, x: number, y: number, wide: number, deep: number, turned: boolean) => {
      const long = (turned ? deep : wide) / u, across = (turned ? wide : deep) / u, sw = Math.min(1024, long * scale), sh = Math.min(512, across * scale);
      g.save();
      g.translate(x + wide / 2, y + deep / 2);
      if (turned) g.rotate(Math.PI / 2);
      if (r() < 0.5) g.scale(-1, 1);
      g.drawImage(from, r() * (1024 - sw), r() * (512 - sh), sw, sh, (-long * u) / 2, (-across * u) / 2, long * u, across * u);
      g.restore();
    };
    for (const [pts, x, y, wide, deep, turned] of [
      [[0, 0, w, 0, w - m, m, m, m], 0, 0, w, m, false], [[0, h, w, h, w - m, h - m, m, h - m], 0, h - m, w, m, false],
      [[0, 0, m, m, m, h - m, 0, h], 0, 0, m, h, true], [[w, 0, w - m, m, w - m, h - m, w, h], w - m, 0, m, h, true],
    ] as const) {
      g.save();
      g.beginPath();
      for (let i = 0; i < 8; i += 2) g.lineTo(pts[i]!, pts[i + 1]!);
      g.clip();
      lay(frame, x, y, wide, deep, turned);
      g.restore();
    }
    g.strokeStyle = 'rgba(18,10,5,.55)'; g.lineWidth = 0.01 * u;
    for (const [x, y, a, b] of [[0, 0, m, m], [w, 0, w - m, m], [0, h, m, h - m], [w, h, w - m, h - m]] as const) { g.beginPath(); g.moveTo(x, y); g.lineTo(a, b); g.stroke(); }
    const q = Q * u;
    for (let row = 0; row < l.rows; row++) for (let col = 0; col < l.cols; col++) {
      const odd = (row + col) % 2 === 1, x = m + col * q, y = m + row * q, tint = r() - 0.5;
      lay(odd ? walnut : maple, x, y, q, q, (row + col) % 4 >= 2);
      g.fillStyle = tint < 0 ? `rgba(30,14,4,${-tint * 0.26})` : `rgba(255,226,170,${tint * 0.2})`;
      g.fillRect(x, y, q, q);
    }
    g.strokeStyle = 'rgba(30,17,9,.5)'; g.lineWidth = 0.011 * u;
    g.beginPath();
    for (let i = 0; i <= l.cols; i++) { g.moveTo(m + i * q, m); g.lineTo(m + i * q, h - m); }
    for (let i = 0; i <= l.rows; i++) { g.moveTo(m, m + i * q); g.lineTo(w - m, m + i * q); }
    g.stroke();
    for (const [out, wide, c] of [[0.012, 0.016, 'rgba(30,17,9,.9)'], [0.05, 0.026, 'rgba(232,214,176,.88)'], [0.078, 0.012, 'rgba(30,17,9,.7)']] as const) {
      g.strokeStyle = c; g.lineWidth = wide * u;
      g.strokeRect(m - out * u, m - out * u, w - 2 * m + 2 * out * u, h - 2 * m + 2 * out * u);
    }
    g.fillStyle = 'rgba(24,14,8,.62)'; g.fillRect(0, h / 2 - 0.009 * u, w, 0.018 * u);
    g.fillStyle = 'rgba(255,240,210,.2)'; g.fillRect(0, h / 2 + 0.012 * u, w, 0.007 * u);
    const worn = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.min(w, h) * 0.45);
    worn.addColorStop(0, 'rgba(255,240,215,.06)'); worn.addColorStop(1, 'rgba(255,240,215,0)');
    g.fillStyle = worn; g.fillRect(0, 0, w, h);
    // Fresh saw cuts have a pale, sharp lip.
    g.strokeStyle = 'rgba(240,212,160,.75)'; g.lineWidth = 0.02 * u;
    for (const s of rules.missing) g.strokeRect(m + s.col * q, m + s.row * q, q, q);
  });
  picture.anisotropy = 16;
  return picture;
}

/** Lacquer is smooth but not even: rubbed along the middle, duller in the joints. */
function sheen(l: Layout): CanvasTexture {
  const u = 512 / l.span;
  return painted(Math.round(l.slabX * u), Math.round(l.slabZ * u), (g, w, h) => {
    const r = seeded(71), m = MARGIN * u, q = Q * u;
    g.fillStyle = 'rgb(92,92,92)'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) {
      const v = r() < 0.5 ? 40 : 190;
      g.fillStyle = `rgba(${v},${v},${v},.05)`;
      g.beginPath(); g.ellipse(r() * w, r() * h, 8 + 40 * r(), 3 + 9 * r(), r() * Math.PI, 0, 7); g.fill();
    }
    g.strokeStyle = 'rgb(170,170,170)'; g.lineWidth = 1;
    g.beginPath();
    for (let i = 0; i <= l.cols; i++) { g.moveTo(m + i * q, m); g.lineTo(m + i * q, h - m); }
    for (let i = 0; i <= l.rows; i++) { g.moveTo(m, m + i * q); g.lineTo(w - m, m + i * q); }
    g.moveTo(0, h / 2); g.lineTo(w, h / 2);
    g.stroke();
  }, { data: true });
}

/** The top as a grid, with the missing squares left out and round openings for the pockets. */
function lidGeometry(l: Layout, rules: Ruleset): BufferGeometry {
  const xs = [-l.slabX / 2 + BEVEL, ...Array.from({ length: l.cols + 1 }, (_, i) => l.x(i)), l.slabX / 2 - BEVEL];
  const zs = [-l.slabZ / 2 + BEVEL, ...Array.from({ length: l.rows + 1 }, (_, i) => l.z(i)), l.slabZ / 2 - BEVEL];
  const pos: number[] = [], index: number[] = [], add = (x: number, z: number) => { pos.push(x, 0, z); return pos.length / 3 - 1; };
  const is = (list: readonly Square[], r: number, c: number) => list.some((s) => s.row === r && s.col === c);
  for (const z of zs) for (const x of xs) add(x, z);
  const n = xs.length;
  for (let j = 0; j + 1 < zs.length; j++) for (let i = 0; i + 1 < n; i++) {
    const a = j * n + i, b = a + 1, c = a + n + 1, d = a + n;
    if (is(rules.missing, j - 1, i - 1)) continue;
    if (!is(rules.blackHoles, j - 1, i - 1)) { index.push(a, d, c, a, c, b); continue; }
    const [x, z] = l.centre({ row: j - 1, col: i - 1 }), corner = [c, d, a, b], per = 12, ring: number[] = [];
    for (let k = 0; k < 4 * per; k++) { const t = (k / (2 * per)) * Math.PI; ring.push(add(x + Math.cos(t) * POCKET, z + Math.sin(t) * POCKET)); }
    for (let s = 0; s < 4; s++) {
      for (let k = 0; k < per; k++) index.push(ring[s * per + k]!, ring[(s * per + k + 1) % ring.length]!, corner[s]!);
      index.push(ring[((s + 1) * per) % ring.length]!, corner[(s + 1) % 4]!, corner[s]!);
    }
  }
  const uv: number[] = [], up: number[] = [];
  for (let i = 0; i < pos.length; i += 3) { uv.push(pos[i]! / l.slabX + 0.5, 0.5 - pos[i + 2]! / l.slabZ); up.push(0, 1, 0); }
  return pack(pos, up, uv, index);
}

/** The four edges, each with a small chamfer that catches the light. */
function sideGeometry(l: Layout): BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], index: number[] = [];
  const X = l.slabX / 2, Z = l.slabZ / 2, b = BEVEL, k = Math.SQRT1_2;
  for (const [nx, nz, half, out] of [[0, 1, X, Z], [1, 0, Z, X], [0, -1, X, Z], [-1, 0, Z, X]] as const) {
    const strip = (rows: readonly (readonly [inset: number, y: number, v: number, ny: number, nh: number])[]) => {
      const base = pos.length / 3;
      for (const [inset, y, v, ny, nh] of rows) for (const s of [-1, 1]) {
        const along = s * (half - inset), o = out - inset;
        pos.push(nx * o + nz * along, y, nz * o - nx * along);
        nor.push(nx * nh, ny, nz * nh);
        uv.push(along / 5.6 + 0.5 * (nx + 2 * nz), v);
      }
      index.push(base, base + 1, base + 3, base, base + 3, base + 2);
    };
    strip([[0, -SLAB, 0, 0, 1], [0, -b, 0.9, 0, 1]]);
    strip([[0, -b, 0.9, k, k], [b, 0, 1, k, k]]);
  }
  return pack(pos, nor, uv, index);
}

function brassGeometry(l: Layout): BufferGeometry {
  const parts: BufferGeometry[] = [], y = -SLAB / 2;
  for (const s of [-1, 1]) {
    parts.push(new BoxGeometry(1.1, 0.62 * SLAB, 0.05).translate(0, y, s * (l.slabZ / 2 + 0.012)));
    parts.push(new BoxGeometry(0.34, 0.12, 0.09).translate(0, y + 0.02, s * (l.slabZ / 2 + 0.05)));
    for (const [z, long] of [[-0.44, 0.42], [0, 0.42], [0.44, 0.42]] as const) parts.push(new CylinderGeometry(0.075, 0.075, long, 14).rotateX(Math.PI / 2).translate(s * (l.slabX / 2 + 0.045), y + 0.03, z));
  }
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return g;
}

function pack(pos: number[], nor: number[], uv: number[], index: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(index);
  return g;
}
