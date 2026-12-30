/** The board as it is being played on: pieces, special squares, markers, and everything that moves. */
import {
  CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, ShaderMaterial, SphereGeometry,
  TorusGeometry, Vector3, type Object3D, type Scene,
} from 'three';
import { inverseKey } from '../core/directions';
import type { Piece, Ruleset } from '../core/types';
import { samePlace, type Step } from '../game/match';
import { clamp, damp, lerp, smooth } from './ease';
import { CUBE, Q, type Layout } from './layout';
import { Markers } from './markers';
import { motionOf, mouthOf, pressed, type Motion } from './motion';
import { attitude } from './orient';
import { disposeTree } from './kit';
import type { PieceLook, WorldScene } from './world';

/** One piece on the board, for as long as it is in the game. */
interface Actor {
  id: string;
  piece: Piece;
  /** The pose its mesh was made in. */
  born: Piece;
  look: PieceLook;
  /** Position and attitude are set on this; the look's mesh hangs inside it. */
  root: Group;
  turn: Quaternion;
  nudge: [number, number];
  level: 0 | 1 | 2;
}

interface Play {
  t: number;
  ms: number;
  step(t: number): void;
  done(): void;
}

const pos = new Vector3(), rot = new Quaternion();

export class Table {
  readonly root = new Group();
  readonly markers: Markers;
  readonly #world: WorldScene;
  #layout: Layout;
  #rules: Ruleset;
  #actors = new Map<string, Actor>();
  #specials = new Group();
  #plays: Play[] = [];
  #nudges = new Map<string, [number, number]>();
  #gapTime = { value: 0 };
  #lean: { actor: Actor; motion: Motion; to: number; t: number } | null = null;
  /** The shadows are out of date. */
  stale = true;
  /** 1 = as designed; replays can run faster or slower. */
  rate = 1;

  constructor(scene: Scene, world: WorldScene, layout: Layout, rules: Ruleset) {
    this.#world = world;
    this.#layout = layout;
    this.#rules = rules;
    this.markers = new Markers(world.marker);
    this.markers.heightAt = world.heightAt?.bind(world);
    this.root.add(world.root, this.#specials, this.markers.root);
    scene.add(this.root);
    this.#dressSquares();
  }

  get layout(): Layout { return this.#layout; }
  get busy(): boolean { return this.#plays.length > 0; }

  setBoard(layout: Layout, rules: Ruleset): void {
    this.#layout = layout;
    this.#rules = rules;
    this.#world.setBoard(layout, rules);
    this.#dressSquares();
    this.stale = true;
  }

  #dressSquares(): void {
    disposeTree(this.#specials);
    this.#specials.clear();
    const y = (x: number, z: number) => this.#world.heightAt?.(x, z) ?? 0;
    this.#rules.blackHoles.forEach((s, i) => {
      const [x, z] = this.#layout.centre(s), o = this.#world.hole?.(s, i) ?? standardHole();
      o.position.add(pos.set(x, y(x, z), z));
      this.#specials.add(o);
    });
    for (const s of this.#rules.missing) {
      const [x, z] = this.#layout.centre(s), o = this.#world.gap?.(s) ?? standardGap(this.#gapTime);
      o.position.add(pos.set(x, y(x, z), z));
      this.#specials.add(o);
    }
  }

  // -------------------------------------------------------------- the pieces

  /** Puts every piece where it belongs, at once. Pieces already there are left alone. */
  setPieces(pieces: readonly Piece[]): void {
    this.cancel();
    const keep = new Set(pieces.map((p) => p.id));
    for (const [id, a] of this.#actors) if (!keep.has(id)) this.#remove(a);
    for (const p of pieces) {
      const a = this.#actors.get(p.id);
      if (!a || a.piece.type !== p.type || a.piece.owner !== p.owner) { if (a) this.#remove(a); this.#add(p); } else if (!samePlace(a.piece, p)) this.#stand(a, p, a.turn);
    }
    this.#nudges = pressed(pieces, this.#layout);
    for (const a of this.#actors.values()) { a.nudge = [...(this.#nudges.get(a.id) ?? [0, 0])]; this.#rest(a); }
    this.#world.onPieces?.(pieces);
    this.stale = true;
  }

  #add(p: Piece): Actor {
    const look = this.#world.piece(p), root = new Group();
    root.add(look.mesh);
    const a: Actor = { id: p.id, piece: p, born: p, look, root, turn: new Quaternion(), nudge: [0, 0], level: 0 };
    this.#actors.set(p.id, a);
    this.root.add(root);
    this.#rest(a);
    return a;
  }

  #remove(a: Actor): void {
    a.root.removeFromParent();
    a.look.dispose();
    this.#actors.delete(a.id);
  }

  /** Comes to rest in a pose; `like` is the attitude it arrived in. */
  #stand(a: Actor, p: Piece, like: Quaternion): void {
    const turned = a.piece.w !== p.w || a.piece.h !== p.h || a.piece.z !== p.z || (a.piece.vox ?? '') !== (p.vox ?? '');
    a.piece = p;
    if (this.#world.pieces === 'upright') {
      if (turned) {
        a.look.dispose();
        a.root.clear();
        a.look = this.#world.piece(p);
        a.root.add(a.look.mesh);
        a.look.highlight?.(a.level);
        a.born = p;
      }
      a.turn.identity();
    } else a.turn.copy(attitude(a.born, p, like));
    this.#rest(a);
    this.stale = true;
  }

  #rest(a: Actor): void {
    const [x, y, z] = this.#layout.rest(a.piece);
    a.root.position.set(x + a.nudge[0], y + (this.#world.heightAt?.(x, z) ?? 0), z + a.nudge[1]);
    a.root.quaternion.copy(a.turn);
    a.root.scale.setScalar(1);
    a.root.visible = true;
  }

  actor(id: string): Object3D | undefined { return this.#actors.get(id)?.root; }

  highlight(level: (id: string) => 0 | 1 | 2): void {
    for (const a of this.#actors.values()) {
      const l = level(a.id);
      if (l !== a.level) { a.level = l; a.look.highlight?.(l); }
    }
  }

  /** Lifts a piece off the board and holds it over a point (used when placing by hand). */
  #carried: string | null = null;
  carry(id: string, x: number, z: number, lift: number): void {
    const a = this.#actors.get(id);
    if (!a) return;
    const [, y] = this.#layout.rest(a.piece);
    if (this.#carried !== id) { this.#carried = id; this.#world.onCarry?.(id); }
    a.root.position.set(x, y + lift, z);
    this.stale = true;
  }

  // ------------------------------------------------------------------ motion

  /** Plays one step on the board. Resolves when the piece has come to rest. */
  play(step: Step): Promise<void> {
    const a = this.#actors.get(step.id);
    if (!a) return Promise.resolve();
    const start = this.#lean?.actor === a ? this.#lean.t : 0;
    this.#dropLean();
    const world = this.#world, layout = this.#layout, from = step.from;
    const mouth = step.teleports ? mouthOf(from, step.key) : null;
    const motion = motionOf(layout, from, mouth ?? step.to, step.key), stood = a.turn.clone();
    const { nudge } = a, had: [number, number] = [...nudge];
    const victim = step.crushes ? this.#actors.get(step.crushes) : undefined;
    const pushed = step.pushes.map((p) => {
      const actor = this.#actors.get(p.id)!, old = actor.piece, now = { ...old, row: p.row, col: p.col };
      const dir = p.through ? { ...old, row: old.row + Math.sign(motionStep(step).row), col: old.col + Math.sign(motionStep(step).col) } : now;
      return { actor, now, through: p.through, a: new Vector3(...layout.rest(old)), b: new Vector3(...layout.rest(dir)) };
    });
    world.onLift?.(step);
    return new Promise((resolve) => {
      const land = () => {
        nudge[0] = nudge[1] = 0;
        if (victim) { world.onCrush?.(step); this.#remove(victim); }
        for (const p of pushed) {
          if (p.through) this.#through(p.actor, p.now); else this.#stand(p.actor, p.now, p.actor.turn);
        }
        rot.identity();
        motion.at(1, pos, rot);
        const like = rot.clone().multiply(stood);
        if (mouth) this.#through(a, step.to, like, resolve);
        else { this.#stand(a, step.to, like); }
        world.onLand?.(step);
        this.#nudges = pressed(step.after, layout);
        if (!mouth) resolve();
      };
      this.#plays.push({
        t: start, ms: motion.ms, done: land,
        step: (t) => {
          motion.at(t, pos, rot);
          a.root.position.copy(pos);
          if (world.heightAt) a.root.position.y += world.heightAt(pos.x, pos.z);
          const loose = 1 - smooth(clamp(t * 3));
          a.root.position.x += had[0] * loose; a.root.position.z += had[1] * loose;
          a.root.quaternion.copy(rot).multiply(stood);
          if (victim) {
            // It gives way under the falling edge.
            const press = clamp((t - 0.55) / 0.45) ** 2, sy = 1 - 0.94 * press, [vx, vy, vz] = layout.rest(victim.piece);
            victim.root.scale.set(1 + 0.24 * press, sy, 1 + 0.24 * press);
            victim.root.position.set(vx, vy * sy, vz);
          }
          for (const p of pushed) {
            const e = smooth(clamp((t - 0.12) / 0.88));
            p.actor.root.position.lerpVectors(p.a, p.b, e);
          }
          this.stale = true;
        },
      });
    });
  }

  /** Sinks into one hole and rises from the other. */
  #through(a: Actor, to: Piece, like: Quaternion = a.turn.clone(), done: () => void = () => {}): void {
    const y0 = a.root.position.y;
    this.#plays.push({
      t: 0, ms: 240,
      step: (t) => { const s = 1 - smooth(t); a.root.scale.setScalar(Math.max(0.001, s)); a.root.position.y = y0 * s; this.stale = true; },
      done: () => {
        this.#stand(a, to, like);
        const y1 = a.root.position.y;
        this.#plays.push({
          t: 0, ms: 320, done: () => { this.#rest(a); this.stale = true; done(); },
          step: (t) => { const s = 1 - (1 - t) ** 3; a.root.scale.setScalar(Math.max(0.001, s)); a.root.position.y = lerp(0, y1, s); this.stale = true; },
        });
        a.root.scale.setScalar(0.001);
      },
    });
  }

  /** Takes one step back, the way it came. */
  async back(step: Step): Promise<void> {
    const a = this.#actors.get(step.id);
    if (!a) return;
    if (step.teleports || !motionStep(step)) { this.setPieces(step.before); return; }
    if (step.crushes) {
      const c = step.before.find((p) => p.id === step.crushes);
      if (c && !this.#actors.has(c.id)) { this.#add(c); this.stale = true; }
    }
    const through = new Set(step.pushes.filter((p) => p.through).map((p) => p.id));
    await this.play({
      ...step, key: inverseKey(step.key), from: step.to, to: step.from, before: step.after, after: step.before, crushes: null,
      pushes: step.pushes.filter((p) => !through.has(p.id)).map((p) => { const b = step.before.find((x) => x.id === p.id)!; return { id: p.id, row: b.row, col: b.col, through: false }; }),
    });
    this.setPieces(step.before);
  }

  /** Lets a piece lean a little into a move the finger is pointing at. */
  lean(id: string, to: Piece | null, key = 0, amount = 0): void {
    const a = this.#actors.get(id);
    if (!a || !to) { if (this.#lean) this.#lean.to = 0; return; }
    if (this.#lean && (this.#lean.actor !== a || this.#lean.motion !== this.#leanMotion(a, to, key))) { const t = this.#lean.t; this.#dropLean(); this.#lean = { actor: a, motion: this.#leanMotion(a, to, key), to: amount, t: Math.min(t, 0.05) }; }
    this.#lean ??= { actor: a, motion: this.#leanMotion(a, to, key), to: amount, t: 0 };
    this.#lean.to = amount;
  }

  #cache: { id: string; key: number; from: Piece; motion: Motion } | null = null;
  #leanMotion(a: Actor, to: Piece, key: number): Motion {
    const c = this.#cache;
    if (c && c.id === a.id && c.key === key && c.from === a.piece) return c.motion;
    const motion = motionOf(this.#layout, a.piece, to, key);
    this.#cache = { id: a.id, key, from: a.piece, motion };
    return motion;
  }

  #dropLean(): void {
    const l = this.#lean;
    this.#lean = null;
    if (l && this.#actors.get(l.actor.id) === l.actor) { this.#rest(l.actor); this.stale = true; }
  }

  /** Stops everything where it would have ended up. The caller sets the pieces next. */
  cancel(): void {
    this.#dropLean();
    for (let guard = 0; this.#plays.length && guard < 9; guard++) for (const p of this.#plays.splice(0)) p.done();
  }

  /** One frame; true while something is moving. */
  update(dt: number): boolean {
    let busy = false;
    const now = this.#plays;
    if (now.length) {
      busy = true;
      this.#plays = [];
      const going: Play[] = [];
      for (const p of now) {
        p.t += (dt * 1000 * this.rate) / p.ms;
        if (p.t >= 1) { p.step(1); p.done(); } else { p.step(p.t); going.push(p); }
      }
      this.#plays = [...going, ...this.#plays];
    }
    if (this.#lean) {
      const l = this.#lean, t = l.t + (l.to - l.t) * damp(dt, 22);
      if (Math.abs(t - l.t) > 1e-5 || t > 1e-3) {
        l.t = t;
        l.motion.at(t, pos, rot);
        l.actor.root.position.copy(pos);
        l.actor.root.quaternion.copy(rot).multiply(l.actor.turn);
        busy ||= Math.abs(l.to - t) > 1e-4;
        this.stale = true;
      }
      if (l.to === 0 && t < 2e-3) this.#dropLean();
    }
    if (!this.#plays.length) for (const a of this.#actors.values()) {
      const [x, z] = this.#nudges.get(a.id) ?? [0, 0], n = a.nudge;
      if (n[0] === x && n[1] === z) continue;
      const k = damp(dt, 12);
      n[0] = Math.abs(x - n[0]) < 0.002 ? x : lerp(n[0], x, k);
      n[1] = Math.abs(z - n[1]) < 0.002 ? z : lerp(n[1], z, k);
      this.#rest(a);
      this.stale = busy = true;
    }
    if (this.markers.update(dt)) busy = true;
    if (this.#rules.missing.length && !this.#world.gap) this.#gapTime.value += dt;
    return busy;
  }

  dispose(): void {
    // Whoever waits for a move to land must hear of it.
    this.cancel();
    for (const a of this.#actors.values()) this.#remove(a);
    this.markers.dispose();
    disposeTree(this.#specials);
    this.#world.dispose();
    disposeTree(this.#world.root);
    this.root.removeFromParent();
  }
}

/** Which way a step goes, in rows and columns. */
function motionStep(s: Step): { row: number; col: number } {
  const m = mouthOf(s.from, s.key);
  return { row: m.row - s.from.row, col: m.col - s.from.col };
}

export function standardHole(): Object3D {
  const g = new Group();
  const ball = new Mesh(new SphereGeometry(0.42, 40, 24), new MeshStandardMaterial({ color: 0x07080b, emissive: 0x161b22, emissiveIntensity: 0.35, roughness: 0.22, metalness: 0.55 }));
  ball.position.y = 0.42;
  ball.castShadow = true;
  const ring = new Mesh(new TorusGeometry(0.4956, 0.0315, 12, 56), new MeshStandardMaterial({ color: 0x2a2f37, emissive: 0xaeb6c2, emissiveIntensity: 0.85 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.02;
  g.add(ball, ring);
  return g;
}

/** A square that isn't there: dead static, and a shaft going down out of sight. */
export function standardGap(time: { value: number }): Object3D {
  const g = new Group(), vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
  const top = new Mesh(new PlaneGeometry(0.96 * Q, 0.96 * Q).rotateX(-Math.PI / 2), new ShaderMaterial({
    transparent: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, uniforms: { time }, vertexShader,
    fragmentShader: `uniform float time; varying vec2 vUv;
      float h(vec3 p) { p = fract(p * .1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
      void main() {
        vec2 c = floor(vUv * 16.), f = fract(vUv * 16.);
        float beat = floor(time * mix(.56, 1.2, h(vec3(c, 7.))) + h(vec3(c, 3.)) * 9.), r = h(vec3(c, beat));
        float v = r < .6 ? .015 : r < .96 ? .13 : .5;
        v *= step(.04, min(min(f.x, f.y), min(1. - f.x, 1. - f.y)));
        gl_FragColor = vec4(vec3(v), .96);
        #include <colorspace_fragment>
      }`,
  }));
  top.position.y = 0.006;
  const shaft = new Mesh(new CylinderGeometry((0.96 * Q) / Math.SQRT2, (0.96 * Q) / Math.SQRT2, 21, 4, 1, true).rotateY(Math.PI / 4), new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, vertexShader,
    fragmentShader: 'varying vec2 vUv; void main() { gl_FragColor = vec4(0., 0., 0., .72 * pow(vUv.y, 1.6)); }',
  }));
  shaft.position.y = -10.5 - 0.38;
  g.add(top, shaft);
  return g;
}

/** Height of the top of whatever stands at a square. */
export const topOf = (p: Piece): number => (p.type === 'cabeza' ? 0.21 : p.z * CUBE);
