/**
 * Landing markers. A piece's landings overlap, so their outlines are never drawn together:
 * each landing has a dot in its middle, and only the one under the pointer or the finger,
 * and those that crush, show the whole place. All are one instanced quad with one shader,
 * so forty moves cost one draw. What a whole place looks like is a few lines of GLSL from
 * the world, given:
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
  AdditiveBlending, Color, DynamicDrawUsage, GreaterDepth, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, NormalBlending,
  PlaneGeometry, ShaderMaterial, TorusGeometry, ConeGeometry, type Object3D,
} from 'three';
import { isPivot, plainKey, PIVOT_CW, PIVOT_HALF } from '../core/directions';
import { parseVox } from '../core/poses';
import type { Move } from '../game/match';
import { isWalk } from '../game/walks';
import { clamp } from './ease';
import { CUBE, Q, type Layout } from './layout';
import { moveOn } from './picker';
import type { MarkerSkin } from './world';

const COVER = 0.94, FADE = 0.13, MOST = 256;
/** Half the width of a dot, and how strongly it shows. More than one step away it is smaller and fainter. */
const DOT = 0.18 * Q, FAR_DOT = 0.1 * Q, NEAR = 0.8, FAR = 0.5;
/** What is drawn of them: every place, the next step alone, or nothing until it is pointed at. All can be tapped all the same. */
export type Shown = 'all' | 'next' | 'none';

export const PLAIN_MARKER: MarkerSkin = {
  glsl: `
    float d = sdBox(p, h - .12) - .1;
    vec3 c = mix(vec3(.98, .96, .92), vec3(.93, .23, .16), crush);
    float ring = line(d, .035), fill = smoothstep(.01, -.01, d);
    return vec4(c, max(ring * mix(.75, 1., hot), fill * mix(.16, .34, max(hot, crush * .6))));`,
};

interface Mark { move: Move; /** Its outline, and its dot if it has one. */ i: number; dot: number }
interface Arrow { move: Move; mesh: Group; material: MeshBasicMaterial; hot: number }

export class Markers {
  readonly root = new Group();
  readonly #mesh: InstancedMesh;
  readonly #material: ShaderMaterial;
  readonly #behind: ShaderMaterial;
  readonly #ghost: InstancedMesh;
  readonly #info: InstancedBufferAttribute;
  /** Opacity, heat, birth. */
  readonly #life: InstancedBufferAttribute;
  readonly #target = new Float32Array(MOST);
  #marks: Mark[] = [];
  #used = 0;
  #arrows: Arrow[] = [];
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
      uniforms: { time: { value: 0 }, veil: { value: 1 }, tint: { value: new Color() } },
      vertexShader: `
        attribute vec4 info; attribute vec3 life;
        varying vec2 vP; varying vec2 vH; varying vec4 vLife; varying float vDot;
        void main() {
          vDot = info.w; vH = info.xy; vP = position.xz * 2. * (info.xy + .1); vLife = vec4(life, info.z);
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(vP.x, 0., vP.y, 1.);
        }`,
      fragmentShader: `
        uniform float time; uniform float veil; uniform vec3 tint; varying float vDot; varying vec2 vP; varying vec2 vH; varying vec4 vLife;
        float sdBox(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }
        float line(float d, float w) { float a = fwidth(d) + 1e-5; return 1. - smoothstep(w * .5 - a * .5, w * .5 + a, abs(d)); }
        vec4 mark(vec2 p, vec2 h, float crush, float hot, float age, float time) { ${skin.glsl} }
        void main() {
          if (vLife.x < .004) discard;
          vec4 c;
          if (vDot > .5) {
            // The dark rim keeps a pale dot readable on a pale square.
            float r = length(vP), w = fwidth(r) + 1e-4, core = 1. - smoothstep(vH.x * .78 - w, vH.x * .78 + w, r);
            c = vec4(mix(vec3(.02), tint, core), max(core, .55 * (1. - smoothstep(vH.x - w, vH.x + w, r))));
          } else c = mark(vP, vH, vLife.w, vLife.y, max(0., time - vLife.z), time);
          gl_FragColor = vec4(c.rgb, clamp(c.a, 0., 1.) * vLife.x * (vDot > .5 ? sqrt(veil) : veil));
          #include <colorspace_fragment>
        }`,
    });
    const quad = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.#info = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage);
    this.#life = new InstancedBufferAttribute(new Float32Array(MOST * 3), 3).setUsage(DynamicDrawUsage);
    quad.setAttribute('info', this.#info);
    quad.setAttribute('life', this.#life);
    this.#mesh = new InstancedMesh(quad, this.#material, MOST);
    this.#mesh.count = 0;
    this.#mesh.frustumCulled = false;
    this.#mesh.renderOrder = 5;
    this.root.add(this.#mesh);
    // Behind a tall piece a marker still shows, faintly, so no move is ever out of sight.
    this.#behind = this.#material.clone();
    this.#behind.uniforms = { time: this.#material.uniforms['time']!, veil: { value: 0.38 }, tint: this.#material.uniforms['tint']! };
    this.#behind.depthFunc = GreaterDepth;
    this.#behind.polygonOffset = false;
    this.#ghost = Object.assign(new InstancedMesh(quad, this.#behind, MOST), { instanceMatrix: this.#mesh.instanceMatrix, count: 0, frustumCulled: false, renderOrder: 5.1 });
    this.root.add(this.#ghost);
  }

  /** The moves to offer. Marks that stay stay; the rest cross-fade. */
  show(moves: readonly Move[], layout: Layout): void {
    const same = moves.length === this.#marks.length + this.#arrows.length && [...this.#marks, ...this.#arrows].every((m, i) => moves.includes(m.move) || (moves[i]?.key === m.move.key && moves[i]?.id === m.move.id));
    if (same) return;
    for (const m of this.#marks) { this.#target[m.i] = 0; if (m.dot >= 0) this.#target[m.dot] = 0; }
    for (const a of this.#arrows) drop(a.mesh);
    this.#marks = []; this.#arrows = []; this.#hover = null;
    if (this.#used + moves.length * 2 > MOST) this.#used = 0;
    if (this.#fadedOut()) this.#used = 0;
    const m4 = new Matrix4(), owner = moves[0]?.from.owner;
    if (owner) this.#material.uniforms['tint']!.value.setHex(this.#skin.arrow?.[owner] ?? (owner === 'dark' ? 0x4de8ff : 0xffb454));
    for (const move of moves) {
      const far = isWalk(move);
      if (!far && isPivot(move.key)) { this.#arrows.push(this.#arrow(move, layout, moves)); continue; }
      if (this.#used + 2 > MOST) break;
      const p = move.to, x = layout.x(p.col + p.w / 2), z = layout.z(p.row + p.h / 2);
      m4.makeTranslation(x, (this.heightAt?.(x, z) ?? 0) + 0.012, z);
      const add = (w: number, h: number, dot: 0 | 1): number => {
        const i = this.#used++;
        this.#mesh.setMatrixAt(i, m4);
        this.#info.setXYZW(i, w, h, move.crushes ? 1 : 0, dot);
        this.#life.setXYZ(i, 0, 0, this.#time);
        return i;
      };
      const i = add((p.w * Q * COVER) / 2, (p.h * Q * COVER) / 2, 0), r = far ? FAR_DOT : DOT;
      // A dot stands only where a tap on it takes the piece there.
      const own = !move.crushes && (!far || moveOn(moves, p.row + p.h / 2, p.col + p.w / 2) === move);
      this.#marks.push({ move, i, dot: own ? add(r, r, 1) : -1 });
    }
    this.#mesh.count = this.#ghost.count = this.#used;
    this.#mesh.instanceMatrix.needsUpdate = this.#info.needsUpdate = this.#life.needsUpdate = true;
  }

  /** Sets what each mark is on its way to. */
  #aim(): void {
    for (const { move, i, dot } of this.#marks) {
      const far = isWalk(move), on = move.key === this.#hover, veil = far ? (this.shown === 'all' ? FAR : 0) : this.shown === 'none' ? 0 : NEAR;
      this.#target[i] = on ? 1 : move.crushes ? veil : 0;
      if (dot >= 0) this.#target[dot] = on ? 0 : veil;
    }
  }

  get moves(): Move[] { return [...this.#marks, ...this.#arrows].map((m) => m.move); }

  hover(key: number | null): void { this.#hover = key; }

  clear(): void {
    for (const m of this.#marks) { this.#target[m.i] = 0; if (m.dot >= 0) this.#target[m.dot] = 0; }
    for (const a of this.#arrows) drop(a.mesh);
    this.#marks = []; this.#arrows = []; this.#hover = null;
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
    for (const a of this.#arrows) {
      const to = a.move.key === this.#hover ? 1 : 0;
      a.hot = clamp(a.hot + clamp(to - a.hot, -dt * 9, dt * 9));
      a.material.opacity = this.shown === 'none' ? a.hot : 0.6 + 0.4 * a.hot;
      a.mesh.scale.setScalar(1);
      if (a.hot !== to) busy = true;
    }
    if (busy) this.#life.needsUpdate = true;
    if (!this.#marks.length && this.#fadedOut()) this.#mesh.count = this.#ghost.count = this.#used = 0;
    return busy || (this.#skin.animated === true && this.#marks.some((m) => this.#target[m.i]! > 0));
  }

  /** A curved arrow round the cube the piece stands on. */
  #arrow(move: Move, layout: Layout, all: readonly Move[]): Arrow {
    const p = move.from, k = plainKey(move.key), cw = (k & 1) === (PIVOT_CW & 1), half = k >= PIVOT_CW + PIVOT_HALF;
    const cells = parseVox(p.vox!), [fx, fy] = cells.find((c) => c[2] === 0)!;
    let ax = 0, ay = 0, n = 0;
    for (const [x, y] of cells) if (x !== fx || y !== fy) { ax += x - fx; ay += y - fy; n++; }
    ax /= n || 1; ay /= n || 1;
    const [cx, , cz] = layout.rest(p), x = cx + (fx + 0.5 - p.w / 2) * CUBE, z = cz + (fy + 0.5 - p.h / 2) * CUBE;
    const r = Math.max(0.62, Math.hypot(ax, ay) * CUBE), way = cw ? 1 : -1, from = Math.atan2(ay, ax);
    const twins = all.filter((m) => !isWalk(m) && isPivot(m.key)).length > 1 && !half;
    const a0 = from + way * 0.2, a1 = from + way * ((half ? Math.PI : twins ? Math.PI / 2 : Math.PI / 2) - 0.12), sweep = Math.abs(a1 - a0);
    const color = this.#skin.arrow?.[p.owner] ?? (p.owner === 'dark' ? 0x4de8ff : 0xffb454);
    const material = new MeshBasicMaterial({ color, transparent: true, opacity: this.shown === 'none' ? 0 : 0.6, depthTest: true, toneMapped: false });
    const mesh = new Group(), start = Math.min(a0, a1);
    // Torus lies in x-y; laid flat, its angle runs the way atan2(z, x) does.
    const arc = new Mesh(new TorusGeometry(r, 0.034 * Q, 8, 28, sweep), material);
    arc.rotation.set(Math.PI / 2, 0, start);
    const head = new Mesh(new ConeGeometry(0.105 * Q, 0.24 * Q, 14), material);
    head.position.set(Math.cos(a1) * r, 0, Math.sin(a1) * r);
    head.rotation.set(Math.PI / 2, 0, a1 + (way > 0 ? 0 : Math.PI));
    head.rotation.order = 'XYZ';
    mesh.add(arc, head);
    mesh.position.set(x, p.z * CUBE + 0.16, z);
    mesh.renderOrder = 6;
    this.root.add(mesh);
    return { move, mesh, material, hot: 0 };
  }

  /** The arrow nearest a ray, if it passes close by. */
  arrowAt(ray: { origin: { x: number; y: number; z: number }; direction: { x: number; y: number; z: number } }): Move | null {
    let best: Move | null = null, least = 0.42 * Q;
    for (const a of this.#arrows) {
      const o = a.mesh.position, t = (o.y - ray.origin.y) / ray.direction.y;
      if (!(t > 0)) continue;
      const x = ray.origin.x + ray.direction.x * t - o.x, z = ray.origin.z + ray.direction.z * t - o.z;
      const arc = a.mesh.children[0] as Mesh<TorusGeometry>, { radius, arc: sweep } = arc.geometry.parameters;
      const off = Math.atan2(z, x) - arc.rotation.z - sweep / 2, turn = Math.abs(off - 2 * Math.PI * Math.round(off / (2 * Math.PI)));
      const d = Math.abs(Math.hypot(x, z) - radius) + Math.max(0, turn - sweep / 2) * radius;
      if (d < least) { least = d; best = a.move; }
    }
    return best;
  }

  dispose(): void {
    for (const a of this.#arrows) drop(a.mesh);
    this.#mesh.geometry.dispose();
    this.#mesh.dispose();
    this.#material.dispose();
    this.#behind.dispose();
    this.root.removeFromParent();
  }
}

function drop(o: Object3D): void {
  o.removeFromParent();
  o.traverse((c) => { const m = c as Mesh; m.geometry?.dispose(); (m.material as MeshBasicMaterial | undefined)?.dispose(); });
}
