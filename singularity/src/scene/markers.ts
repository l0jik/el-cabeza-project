/**
 * Landing markers. Where a piece can roll or step to is outlined, in the shape it will have
 * there; those places lie on different sides of it, so their outlines never cross. A slide,
 * which ends half on the piece itself, is outlined only on a side it cannot roll to; the other
 * slides are made by dragging, and with everything shown a soft
 * light lies on every square within reach, each step further out fainter by the same factor. The one under the pointer or the finger, and those that crush, show the whole place
 * in the world's own way. All are one instanced quad with one shader, so forty moves cost one
 * draw. What a whole place looks like is a few lines of GLSL from the world, given:
 *
 *   p      position on the marker, in scene units from its middle
 *   h      half its size
 *   crush  1 where the move crushes a Cabeza
 *   hot    0..1 as the pointer comes to rest on it
 *   age    seconds since it appeared
 *   time   seconds, for anything that moves
 *
 * and returning straight colour and alpha. A turn on the spot has no place of its own, so a
 * thin curved arrow above the chosen piece stands for it, and can be tapped like a place. Helpers: sdBox(p, b), line(d, width).
 */
import {
  AdditiveBlending, Color, ConeGeometry, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, NormalBlending, PlaneGeometry, type Ray,
  ShaderMaterial, TorusGeometry,
} from 'three';
import { isPivot, isSlide, plainKey, PIVOT_CW, PIVOT_HALF } from '../core/directions';
import { parseVox } from '../core/poses';
import type { Move } from '../game/match';
import { isWalk } from '../game/walks';
import { clamp } from './ease';
import { CUBE, Q, type Layout } from './layout';
import type { MarkerSkin } from './world';

const COVER = 0.94, FADE = 0.13, MOST = 512;
/** How strongly the next step shows, and what lies further off. */
const NEAR = 0.6, FAR = 0.4, ON = 0.85;
/** The light on a square one step away, and what is left of it with each step more. */
const LIGHT = 1, FALL = 0.62;
export const lightOf = (steps: number): number => LIGHT * FALL ** (steps - 1);
/** The arrows of a turn: half their thickness, the length of the head, and how strongly they show. */
const THIN = 0.023 * Q, HEAD = 0.2 * Q, FAINT = 0.52;
/** How far round from the arm an arrow begins: a tap between the two is a tap on the arm. */
const CLEAR = 0.2;
/** What one quad is: a place as the world draws it, an outline in the piece's own shape, or a lit square. */
const PLACE = 0, OUTLINE = 1, LIT = 2;
/** What is drawn of them: every place, the next step alone, or nothing at all. All can be tapped all the same. */
export type Shown = 'all' | 'next' | 'none';

export const PLAIN_MARKER: MarkerSkin = {
  glsl: `
    float d = sdBox(p, h - .12) - .1;
    vec3 c = mix(vec3(.98, .96, .92), vec3(.93, .23, .16), crush);
    float ring = line(d, .035), fill = smoothstep(.01, -.01, d);
    return vec4(c, max(ring * mix(.75, 1., hot), fill * mix(.16, .34, max(hot, crush * .6))));`,
};

interface Mark { move: Move; /** The whole place, and what stands for it until it is pointed at: the same one for an odd shape. */ i: number; rest: number }

/** Its squares seen from above, a bit for each; 0 for a plain box. */
export function silhouette(p: Move['to']): number {
  if (!p.vox) return 0;
  let mask = 0;
  for (const [x, y] of parseVox(p.vox)) mask |= 1 << (y * p.w + x);
  return mask === 2 ** (p.w * p.h) - 1 ? 0 : mask;
}

/** Every square a landing covers, and the fewest steps that take the piece there. Turns on the spot have their arrows. */
export function reachOf(moves: readonly Move[]): Map<string, { row: number; col: number; steps: number }> {
  const out = new Map<string, { row: number; col: number; steps: number }>();
  for (const m of moves) {
    if (!isWalk(m) && isPivot(m.key)) continue;
    const p = m.to, mask = silhouette(p), steps = isWalk(m) ? m.by.length : 1;
    for (let r = 0; r < p.h; r++) for (let c = 0; c < p.w; c++) {
      if (mask && !((mask >> (r * p.w + c)) & 1)) continue;
      const row = p.row + r, col = p.col + c, key = `${row},${col}`, was = out.get(key);
      if (!was || steps < was.steps) out.set(key, { row, col, steps });
    }
  }
  return out;
}

/** The way the arm goes in a turn on the spot, seen from above: round the cube it stands on, from one angle to another, x to z. */
export interface Arc { x: number; y: number; z: number; r: number; from: number; to: number }
export function arcOf(move: Move, layout: Layout): Arc {
  const p = move.from, k = plainKey(move.key), cells = parseVox(p.vox!), [fx, fy] = cells.find((c) => c[2] === 0)!;
  const arm = cells.filter(([x, y]) => x !== fx || y !== fy), mean = (i: 0 | 1, f: number) => arm.reduce((n, c) => n + c[i] - f, 0) / (arm.length || 1);
  const ax = mean(0, fx), az = mean(1, fy), [cx, , cz] = layout.rest(p), from = Math.atan2(az, ax);
  const way = (k & 1) === (PIVOT_CW & 1) ? 1 : -1;
  return {
    x: cx + (fx + 0.5 - p.w / 2) * CUBE, y: p.z * CUBE + 0.16, z: cz + (fy + 0.5 - p.h / 2) * CUBE,
    r: Math.max(0.62, Math.hypot(ax, az) * CUBE), from, to: from + way * (k >= PIVOT_CW + PIVOT_HALF ? Math.PI : Math.PI / 2),
  };
}

interface Arrow { move: Move; arc: Arc; root: Group; core: MeshBasicMaterial; rim: MeshBasicMaterial; alpha: number; gone: boolean }

export class Markers {
  readonly root = new Group();
  readonly #mesh: InstancedMesh;
  readonly #material: ShaderMaterial;
  readonly #info: InstancedBufferAttribute;
  /** Squares across and down and which of them are its own. */
  readonly #shape: InstancedBufferAttribute;
  /** Opacity, heat, birth. */
  readonly #life: InstancedBufferAttribute;
  readonly #target = new Float32Array(MOST);
  #marks: Mark[] = [];
  #lit: { i: number; light: number }[] = [];
  #arrows: Arrow[] = [];
  #used = 0;
  #skin: MarkerSkin;
  #hover: number | null = null;
  #time = 0;
  shown: Shown = 'all';
  heightAt: ((x: number, z: number) => number) | undefined;

  constructor(skin: MarkerSkin) {
    this.#skin = skin;
    this.#material = new ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
      blending: skin.glow ? AdditiveBlending : NormalBlending,
      uniforms: { time: { value: 0 }, tint: { value: new Color() }, light: { value: new Color() } },
      vertexShader: `
        attribute vec4 info; attribute vec3 life; attribute vec3 shape; flat out highp vec3 vShape;
        varying vec2 vP; varying vec2 vH; varying vec4 vLife; varying float vKind;
        void main() {
          vKind = info.w; vShape = shape; vH = info.xy; vP = position.xz * 2. * (info.xy + .1); vLife = vec4(life, info.z);
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(vP.x, 0., vP.y, 1.);
        }`,
      fragmentShader: `
        uniform float time; uniform vec3 tint, light; flat in highp vec3 vShape; varying float vKind; varying vec2 vP; varying vec2 vH; varying vec4 vLife;
        float sdBox(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }
        float line(float d, float w) { float a = fwidth(d) + 1e-5; return 1. - smoothstep(w * .5 - a * .5, w * .5 + a, abs(d)); }
        vec4 mark(vec2 p, vec2 h, float crush, float hot, float age, float time) { ${skin.glsl} }
        // How far it is to the edge of the piece's own shape, square by square.
        float edgeOf(vec2 p) {
          if (vShape.z < .5) return sdBox(p, vShape.xy * ${(Q / 2).toFixed(4)});
          highp int mask = int(vShape.z + .5), w = int(vShape.x + .5), h = int(vShape.y + .5);
          vec2 g = p / ${Q.toFixed(4)} + vShape.xy * .5; float into = 1e3, out_ = 1e3;
          for (int y = -1; y <= h; y++) for (int x = -1; x <= w; x++) {
            bool own = x >= 0 && y >= 0 && x < w && y < h && ((mask >> (y * w + x)) & 1) == 1;
            float d = max(sdBox(g - vec2(x, y) - .5, vec2(.5)), 0.);
            if (own) into = min(into, d); else out_ = min(out_, d);
          }
          return (into > 0. ? into : -out_) * ${Q.toFixed(4)};
        }
        void main() {
          if (vLife.x < .004) discard;
          vec4 c;
          if (vKind > 1.5) {
            float d = sdBox(vP, vH - .1) - .1;
            // A fine dark edge, for a pale light on a pale square.
            float edge = line(d + .03, .035), fill = smoothstep(.01, -.01, d);
            c = vec4(mix(light, vec3(.02), edge * .8), fill * mix(.38, .5, edge));
          } else if (vKind > .5) {
            // The dark rim keeps a pale line readable on a pale square.
            float s = edgeOf(vP) + .075, d = abs(s), w = (.04 + .02 * vLife.y) * ${(skin.weight ?? 1).toFixed(2)}, fill = smoothstep(.01, -.01, s) * mix(.09, .3, vLife.y);
            float a = fwidth(d) + 1e-4, core = 1. - smoothstep(w * .5 - a * .5, w * .5 + a, d), rim = .4 * (1. - smoothstep(w * .5 + .02, w * .5 + .045 + a, d));
            c = vec4(mix(vec3(.02), tint, max(core, step(rim, fill))), max(max(core, rim), fill));
          } else c = mark(vP, vH, vLife.w, vLife.y, max(0., time - vLife.z), time);
          gl_FragColor = vec4(c.rgb, clamp(c.a, 0., 1.) * vLife.x);
          #include <colorspace_fragment>
        }`,
    });
    const quad = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.#info = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage);
    this.#life = new InstancedBufferAttribute(new Float32Array(MOST * 3), 3).setUsage(DynamicDrawUsage);
    quad.setAttribute('info', this.#info);
    this.#shape = new InstancedBufferAttribute(new Float32Array(MOST * 3), 3).setUsage(DynamicDrawUsage);
    quad.setAttribute('life', this.#life);
    quad.setAttribute('shape', this.#shape);
    this.#mesh = new InstancedMesh(quad, this.#material, MOST);
    this.#mesh.count = 0;
    this.#mesh.frustumCulled = false;
    this.#mesh.renderOrder = 5;
    this.root.add(this.#mesh);
  }

  /** The moves to offer. Marks that stay stay; the rest cross-fade. `turns`: with arrows for the turns on the spot. */
  show(moves: readonly Move[], layout: Layout, turns = false): void {
    const same = moves.length === this.#marks.length && this.#marks.every((m, i) => moves.includes(m.move) || (moves[i]?.key === m.move.key && moves[i]?.id === m.move.id));
    if (!same) this.clear();
    const arrows = this.#arrows.filter((a) => !a.gone);
    if (!turns) for (const a of arrows) a.gone = true;
    else if (!arrows.length) for (const m of moves) if (!isWalk(m) && isPivot(m.key)) this.#arrows.push(this.#arrow(m, layout));
    if (same) return;
    if (this.#used + moves.length * 2 + layout.rows * layout.cols > MOST) this.#used = 0;
    if (this.#fadedOut()) this.#used = 0;
    const m4 = new Matrix4(), owner = moves[0]?.from.owner;
    if (owner) {
      const tint = this.#skin.tint?.[owner] ?? (owner === 'dark' ? 0x4de8ff : 0xffb454);
      this.#material.uniforms['tint']!.value.setHex(tint);
      this.#material.uniforms['light']!.value.setHex(this.#skin.light?.[owner] ?? tint);
    }
    const add = (row: number, col: number, w: number, h: number, kind: number, crush: boolean, a: number, b: number, mask: number): number => {
      const i = this.#used++, x = layout.x(col), z = layout.z(row);
      this.#mesh.setMatrixAt(i, m4.makeTranslation(x, (this.heightAt?.(x, z) ?? 0) + 0.012, z));
      this.#info.setXYZW(i, (w * Q * COVER) / 2, (h * Q * COVER) / 2, crush ? 1 : 0, kind);
      this.#shape.setXYZ(i, a, b, mask);
      this.#life.setXYZ(i, 0, 0, this.#time);
      return i;
    };
    const rolls = new Set(moves.filter((m) => !isWalk(m) && !isSlide(m.key) && !isPivot(m.key)).map((m) => m.key & 7));
    const outlined = (m: Move): boolean => !isPivot(m.key) && !(isSlide(m.key) && ((m.key & 1) === 1 || rolls.has(m.key & 7)));
    for (const move of moves) {
      const far = isWalk(move);
      if (this.#used + 2 > MOST) break;
      const p = move.to, row = p.row + p.h / 2, col = p.col + p.w / 2, mask = silhouette(p), odd = mask > 0 && !move.crushes;
      const i = add(row, col, p.w, p.h, odd ? OUTLINE : PLACE, move.crushes !== null, p.w, p.h, mask);
      let rest = -1;
      if (move.crushes) { /* shown whole from the start */ }
      else if (!far && outlined(move)) rest = odd ? i : add(row, col, p.w, p.h, OUTLINE, false, p.w, p.h, 0);
      this.#marks.push({ move, i, rest });
    }
    for (const { row, col, steps } of reachOf(moves).values()) if (this.#used < MOST) this.#lit.push({ i: add(row + 0.5, col + 0.5, 0.9, 0.9, LIT, false, 1, 1, 0), light: lightOf(steps) });
    this.#mesh.count = this.#used;
    this.#mesh.instanceMatrix.needsUpdate = this.#info.needsUpdate = this.#life.needsUpdate = this.#shape.needsUpdate = true;
  }

  /** Sets what each mark is on its way to. */
  #aim(): void {
    for (const { move, i, rest } of this.#marks) {
      const far = isWalk(move), on = move.key === this.#hover, veil = far ? (this.shown === 'all' ? FAR : 0) : this.shown === 'none' ? 0 : NEAR;
      this.#target[i] = on ? ON : move.crushes ? veil : 0;
      if (rest >= 0) this.#target[rest] = !on ? veil : rest === i ? ON : 0;
    }
    for (const { i, light } of this.#lit) this.#target[i] = this.shown === 'all' ? light : 0;
  }

  get moves(): Move[] { return this.#marks.map((m) => m.move); }

  /** With the marks off only the keyboard shows one: without it there is no telling which move is being chosen. */
  hover(key: number | null, keys = false): void { this.#hover = this.shown === 'none' && !keys ? null : key; }

  clear(): void {
    for (const m of this.#marks) { this.#target[m.i] = 0; if (m.rest >= 0) this.#target[m.rest] = 0; }
    for (const { i } of this.#lit) this.#target[i] = 0;
    for (const a of this.#arrows) a.gone = true;
    this.#lit = []; this.#marks = []; this.#hover = null;
  }

  #fadedOut(): boolean {
    for (let i = 0; i < this.#used; i++) if (this.#life.getX(i) > 0.004) return false;
    return true;
  }

  /** True while anything is still changing. */
  update(dt: number): boolean {
    this.#time += dt;
    this.#material.uniforms['time']!.value = this.#time;
    let busy = false;
    this.#aim();
    for (let i = 0; i < this.#used; i++) {
      const now = this.#life.getX(i), to = this.#target[i]!, step = dt / FADE;
      const next = to > now ? Math.min(to, now + step) : Math.max(to, now - step);
      if (next !== now) { this.#life.setX(i, next); busy = true; }
    }
    for (const m of this.#marks) {
      const now = this.#life.getY(m.i), to = m.move.key === this.#hover ? 1 : 0;
      if (now !== to) { this.#life.setY(m.i, clamp(now + Math.sign(to - now) * dt * 9)); busy = true; }
    }
    if (busy) this.#life.needsUpdate = true;
    for (const a of this.#arrows) {
      const on = a.move.key === this.#hover, to = a.gone ? 0 : on ? 1 : this.shown === 'none' ? 0 : FAINT ** (1 / (this.#skin.weight ?? 1) ** 2);
      if (a.alpha !== to) { a.alpha = to > a.alpha ? Math.min(to, a.alpha + dt / FADE) : Math.max(to, a.alpha - dt / FADE); busy = true; }
      a.core.opacity = a.alpha; a.rim.opacity = a.alpha * 0.4; a.root.visible = a.alpha > 0;
    }
    this.#arrows = this.#arrows.filter((a) => { const done = a.gone && a.alpha === 0; if (done) drop(a); return !done; });
    if (!this.#marks.length && this.#fadedOut()) this.#mesh.count = this.#used = 0;
    return busy || (this.#skin.animated === true && this.#marks.some((m) => this.#target[m.i]! > 0));
  }

  #arrow(move: Move, layout: Layout): Arrow {
    const arc = arcOf(move, layout), { r } = arc, way = Math.sign(arc.to - arc.from), color = this.#skin.arrow?.[move.from.owner] ?? this.#skin.tint?.[move.from.owner] ?? (move.from.owner === 'dark' ? 0x4de8ff : 0xffb454);
    const paint = (c: number) => new MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    // The dark rim keeps a pale arrow readable over a pale piece, as it does the outlines.
    const core = paint(color), rim = paint(0x050505), root = new Group();
    // It starts clear of the arm, and the two ways round do not touch at their ends.
    const wide = (this.#skin.weight ?? 1) ** 1.3, long = HEAD * Math.sqrt(wide), a0 = arc.from + way * CLEAR, tip = arc.to - way * 0.06, a1 = tip - way * (long / r);
    for (const [material, more, order] of [[rim, 0.014 * Q, 6], [core, 0, 6.1]] as const) {
      const line = new Mesh(new TorusGeometry(r, THIN * wide + more, 8, 36, Math.abs(a1 - a0)), material), head = new Mesh(new ConeGeometry(0.076 * Q * Math.sqrt(wide) + more, long + 2 * more, 14), material), mid = (a1 + tip) / 2;
      // A torus lies in x-y; laid flat, its angle runs from x to z.
      line.rotation.set(Math.PI / 2, 0, Math.min(a0, a1));
      head.position.set(Math.cos(mid) * r, 0, Math.sin(mid) * r);
      head.rotation.set(Math.PI / 2, 0, mid + (way > 0 ? 0 : Math.PI));
      line.renderOrder = head.renderOrder = order;
      root.add(line, head);
    }
    root.position.set(arc.x, arc.y, arc.z);
    root.visible = false;
    this.root.add(root);
    return { move, arc, root, core, rim, alpha: 0, gone: false };
  }

  /** The arrow a ray passes close by: how far along the ray, and how far off. Arrows not drawn are not there. */
  arrowAt(ray: Ray): { move: Move; at: number; off: number } | null {
    let best: { move: Move; at: number; off: number } | null = null;
    if (this.shown === 'none') return null;
    for (const { move, arc, gone } of this.#arrows) {
      const at = (arc.y - ray.origin.y) / ray.direction.y;
      if (gone || !(at > 0)) continue;
      const x = ray.origin.x + ray.direction.x * at - arc.x, z = ray.origin.z + ray.direction.z * at - arc.z, from = arc.from + Math.sign(arc.to - arc.from) * CLEAR, half = Math.abs(arc.to - from) / 2;
      const a = Math.atan2(z, x) - (from + arc.to) / 2, turn = Math.max(0, Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) - half);
      const off = Math.hypot(Math.hypot(x, z) - arc.r, turn * arc.r);
      if (!best || off < best.off) best = { move, at, off };
    }
    return best;
  }

  dispose(): void {
    for (const a of this.#arrows) drop(a);
    this.#mesh.geometry.dispose();
    this.#mesh.dispose();
    this.#material.dispose();
    this.root.removeFromParent();
  }
}

function drop(a: Arrow): void {
  a.root.removeFromParent();
  for (const m of a.root.children) (m as Mesh).geometry.dispose();
  a.core.dispose(); a.rim.dispose();
}
