/**
 * Landing markers. Where a piece can roll or step to is outlined, in the shape it will have
 * there; those places lie on different sides of it, so their outlines never cross. A slide,
 * which ends half on the piece itself, is outlined only on a side it cannot roll to; the other
 * slides and the turns are made by dragging, and what takes several steps is at most a soft
 * light on the squares. The one under the pointer or the finger, and those that crush, show the whole place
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
 * and returning straight colour and alpha. Helpers: sdBox(p, b), line(d, width).
 */
import {
  AdditiveBlending, Color, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, NormalBlending, PlaneGeometry, ShaderMaterial,
} from 'three';
import { isPivot, isSlide } from '../core/directions';
import { parseVox } from '../core/poses';
import type { Move } from '../game/match';
import { isWalk } from '../game/walks';
import { clamp } from './ease';
import { Q, type Layout } from './layout';
import type { MarkerSkin } from './world';

const COVER = 0.94, FADE = 0.13, MOST = 512;
/** How strongly the next step shows, and what lies further off. */
const NEAR = 0.6, FAR = 0.4, ON = 0.85;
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
  #lit: number[] = [];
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
      uniforms: { time: { value: 0 }, tint: { value: new Color() } },
      vertexShader: `
        attribute vec4 info; attribute vec3 life; attribute vec3 shape; flat out highp vec3 vShape;
        varying vec2 vP; varying vec2 vH; varying vec4 vLife; varying float vKind;
        void main() {
          vKind = info.w; vShape = shape; vH = info.xy; vP = position.xz * 2. * (info.xy + .1); vLife = vec4(life, info.z);
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(vP.x, 0., vP.y, 1.);
        }`,
      fragmentShader: `
        uniform float time; uniform vec3 tint; flat in highp vec3 vShape; varying float vKind; varying vec2 vP; varying vec2 vH; varying vec4 vLife;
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
            c = vec4(tint, smoothstep(.02, -.02, d) * .34);
          } else if (vKind > .5) {
            // The dark rim keeps a pale line readable on a pale square.
            float s = edgeOf(vP) + .075, d = abs(s), w = .04 + .02 * vLife.y, fill = smoothstep(.01, -.01, s) * mix(.09, .3, vLife.y);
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

  /** The moves to offer. Marks that stay stay; the rest cross-fade. */
  show(moves: readonly Move[], layout: Layout): void {
    const same = moves.length === this.#marks.length && this.#marks.every((m, i) => moves.includes(m.move) || (moves[i]?.key === m.move.key && moves[i]?.id === m.move.id));
    if (same) return;
    this.clear();
    if (this.#used + moves.length * 2 + layout.rows * layout.cols > MOST) this.#used = 0;
    if (this.#fadedOut()) this.#used = 0;
    const m4 = new Matrix4(), owner = moves[0]?.from.owner;
    if (owner) this.#material.uniforms['tint']!.value.setHex(this.#skin.tint?.[owner] ?? (owner === 'dark' ? 0x4de8ff : 0xffb454));
    const add = (row: number, col: number, w: number, h: number, kind: number, crush: boolean, a: number, b: number, mask: number): number => {
      const i = this.#used++, x = layout.x(col), z = layout.z(row);
      this.#mesh.setMatrixAt(i, m4.makeTranslation(x, (this.heightAt?.(x, z) ?? 0) + 0.012, z));
      this.#info.setXYZW(i, (w * Q * COVER) / 2, (h * Q * COVER) / 2, crush ? 1 : 0, kind);
      this.#shape.setXYZ(i, a, b, mask);
      this.#life.setXYZ(i, 0, 0, this.#time);
      return i;
    };
    const near = new Set<string>(), beyond = new Map<string, { row: number; col: number }>();
    const rolls = new Set(moves.filter((m) => !isWalk(m) && !isSlide(m.key) && !isPivot(m.key)).map((m) => m.key & 7));
    const outlined = (m: Move): boolean => !isPivot(m.key) && !(isSlide(m.key) && ((m.key & 1) === 1 || rolls.has(m.key & 7)));
    for (const move of moves) {
      const far = isWalk(move);
      if (this.#used + 2 > MOST) break;
      const p = move.to, row = p.row + p.h / 2, col = p.col + p.w / 2, mask = silhouette(p), odd = mask > 0 && !move.crushes;
      const i = add(row, col, p.w, p.h, odd ? OUTLINE : PLACE, move.crushes !== null, p.w, p.h, mask);
      let rest = -1;
      if (move.crushes) { /* shown whole from the start */ }
      else if (far) { for (let r = 0; r < p.h; r++) for (let c = 0; c < p.w; c++) if (!mask || (mask >> (r * p.w + c)) & 1) beyond.set(`${p.row + r},${p.col + c}`, { row: p.row + r, col: p.col + c }); }
      else if (outlined(move)) rest = odd ? i : add(row, col, p.w, p.h, OUTLINE, false, p.w, p.h, 0);
      if (rest >= 0) for (let r = 0; r < p.h; r++) for (let c = 0; c < p.w; c++) near.add(`${p.row + r},${p.col + c}`);
      this.#marks.push({ move, i, rest });
    }
    for (const [key, { row, col }] of beyond) if (!near.has(key) && this.#used < MOST) this.#lit.push(add(row + 0.5, col + 0.5, 0.9, 0.9, LIT, false, 1, 1, 0));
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
    for (const i of this.#lit) this.#target[i] = this.shown === 'all' ? FAR : 0;
  }

  get moves(): Move[] { return this.#marks.map((m) => m.move); }

  /** With the marks off only the keyboard shows one: without it there is no telling which move is being chosen. */
  hover(key: number | null, keys = false): void { this.#hover = this.shown === 'none' && !keys ? null : key; }

  clear(): void {
    for (const m of this.#marks) { this.#target[m.i] = 0; if (m.rest >= 0) this.#target[m.rest] = 0; }
    for (const i of this.#lit) this.#target[i] = 0;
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
    if (!this.#marks.length && this.#fadedOut()) this.#mesh.count = this.#used = 0;
    return busy || (this.#skin.animated === true && this.#marks.some((m) => this.#target[m.i]! > 0));
  }

  dispose(): void {
    this.#mesh.geometry.dispose();
    this.#mesh.dispose();
    this.#material.dispose();
    this.root.removeFromParent();
  }
}
