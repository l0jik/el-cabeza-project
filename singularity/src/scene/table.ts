/** The board as it is being played on: pieces, special squares, markers, and everything that moves. */
import {
  CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, ShaderMaterial, SphereGeometry,
  TorusGeometry, Vector3, type Object3D, type Scene,
} from 'three';
import type { Piece, Ruleset } from '../core/types';
import { samePlace, type Step } from '../game/match';
import { clamp, damp, lerp, smooth } from './ease';
import { CUBE, Q, type Layout } from './layout';
import { Markers } from './markers';
import { motionOf, mouthOf, pressed, type Motion } from './motion';
import { attitude, turnOf } from './orient';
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
  nudge: Nudge;
  level: 0 | 1 | 2;
}

type Nudge = [number, number];

interface Play {
  t: number;
  ms: number;
  /** Frames left of its start. */
  fresh?: number;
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
    if (world.crush) this.root.add(world.crush.root);
    scene.add(this.root);
    this.#dressSquares();
  }

  get layout(): Layout { return this.#layout; }
  get busy(): boolean { return this.#plays.length > 0; }

  setBoard(layout: Layout, rules: Ruleset): void {
    this.#spare();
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
    const keep = new Set(pieces.map((p) => p.id)), stayed = new Set<string>();
    if (this.#lost && keep.has(this.#lost)) this.#spare();
    for (const [id, a] of this.#actors) if (!keep.has(id)) this.#remove(a);
    for (const p of pieces) {
      const a = this.#actors.get(p.id);
      if (!a || a.piece.type !== p.type || a.piece.owner !== p.owner) { if (a) this.#remove(a); this.#add(p); } else if (!samePlace(a.piece, p)) this.#stand(a, p, a.turn); else stayed.add(p.id);
    }
    this.#nudges = pressed(pieces, this.#layout);
    // One that has not moved closes up to its neighbours in its own time.
    for (const a of this.#actors.values()) { if (!stayed.has(a.id)) a.nudge = [...(this.#nudges.get(a.id) ?? [0, 0])]; this.#rest(a); }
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

  /** Makes one side's pieces anew where they stand, after its looks have changed. */
  remake(owner: Piece['owner']): void {
    for (const a of this.#actors.values()) if (a.piece.owner === owner) {
      a.look.dispose();
      a.root.clear();
      // Cut as it was first set down: the way it lies now is in its turning.
      a.look = this.#world.piece(a.born);
      a.root.add(a.look.mesh);
      a.look.highlight?.(a.level);
    }
    this.stale = true;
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

  /** The step whose move is under way, up to where it lands. */
  #under: { step: Step; play: Play; set: (t: number) => void; settled: () => void } | null = null;

  /** Everything a step moves, as a function of time: 0 is before it, 1 just as it lands. `stood` and the nudges are as before it. */
  #course(step: Step, a: Actor, stood: Quaternion, before: Nudge, after: Nudge, victim: Actor | undefined): { motion: Motion; set: (t: number) => void } {
    const world = this.#world, layout = this.#layout, from = step.from, way = motionStep(step);
    const motion = motionOf(layout, from, step.teleports ? mouthOf(from, step.key) : step.to, step.key);
    const pushed = step.pushes.flatMap((p) => {
      const actor = this.#actors.get(p.id), old = step.before.find((q) => q.id === p.id);
      if (!actor || !old) return [];
      const to = p.through ? this.#swallowing(old, way) : { ...old, row: p.row, col: p.col };
      return [{ actor, a: new Vector3(...layout.rest(old)), b: new Vector3(...layout.rest(to)) }];
    });
    const lay = (o: Object3D) => { o.position.copy(pos); if (world.heightAt) o.position.y += world.heightAt(pos.x, pos.z); };
    return {
      motion,
      set: (t) => {
        motion.at(t, pos, rot);
        lay(a.root);
        const loose = 1 - smooth(clamp(t * 3)), firm = smooth(clamp(t * 3 - 2));
        a.root.position.x += before[0] * loose + after[0] * firm; a.root.position.z += before[1] * loose + after[1] * firm;
        a.root.quaternion.copy(rot).multiply(stood);
        if (victim) {
          // It gives way under the falling edge.
          const press = clamp((t - 0.55) / 0.45) ** 2, sy = 1 - 0.94 * press, [vx, vy, vz] = layout.rest(victim.piece);
          victim.root.scale.set(1 + 0.24 * press, sy, 1 + 0.24 * press);
          victim.root.position.set(vx, vy * sy + (world.heightAt?.(vx, vz) ?? 0), vz);
        }
        for (const p of pushed) { pos.lerpVectors(p.a, p.b, smooth(clamp((t - 0.12) / 0.88))); lay(p.actor.root); }
        this.stale = true;
      },
    };
  }

  /** The black hole a pushed piece drops into: the first on its way. What rolls may push it there from further off than the next square. */
  #swallowing(from: Piece, way: { row: number; col: number }): Piece {
    const { rows, cols, blackHoles } = this.#rules, down = Math.sign(way.row), across = Math.sign(way.col);
    for (let k = 1; k < Math.max(rows, cols); k++) if (blackHoles.some((h) => h.row === from.row + down * k && h.col === from.col + across * k)) return { ...from, row: from.row + down * k, col: from.col + across * k };
    return { ...from, row: from.row + down, col: from.col + across };
  }

  /** Plays one step on the board. Resolves when the piece has come to rest. */
  play(step: Step): Promise<void> {
    const a = this.#actors.get(step.id);
    if (!a) return Promise.resolve();
    const start = this.#lean?.actor === a ? this.#lean.t : 0;
    this.#dropLean();
    const world = this.#world, layout = this.#layout, stood = a.turn.clone(), { nudge } = a;
    const victim = step.crushes ? this.#actors.get(step.crushes) : undefined;
    const { motion, set } = this.#course(step, a, stood, [...nudge], [0, 0], victim);
    world.onLift?.(step);
    return new Promise((resolve) => {
      const land = () => {
        this.#under = null;
        nudge[0] = nudge[1] = 0;
        if (victim) { this.#lost = victim.id; world.crush?.start(step, layout, world.heightAt?.bind(world)); world.onCrush?.(step); this.#remove(victim); }
        for (const p of step.pushes) {
          const actor = this.#actors.get(p.id);
          if (!actor) continue;
          const now = { ...actor.piece, row: p.row, col: p.col };
          if (p.through) this.#through(actor, now); else this.#stand(actor, now, actor.turn);
        }
        rot.identity();
        motion.at(1, pos, rot);
        const like = rot.clone().multiply(stood);
        if (step.teleports) this.#through(a, step.to, like, resolve);
        else { this.#stand(a, step.to, like); }
        world.onLand?.(step);
        this.#nudges = pressed(step.after, layout);
        if (!step.teleports) resolve();
      };
      const play: Play = { t: start, ms: motion.ms, step: set, done: land };
      this.#under = { step, play, set, settled: resolve };
      this.#plays.push(play);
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

  /** Is this step still on its way, so that taking it back turns it round in the air? */
  under(step: Step): boolean { return this.#under?.step === step; }

  /** Do the pieces stand like this, with nothing on the move? */
  shows(pieces: readonly Piece[]): boolean {
    return !this.#plays.length && pieces.length === this.#actors.size && pieces.every((p) => { const a = this.#actors.get(p.id); return a && a.piece.type === p.type && a.piece.owner === p.owner && samePlace(a.piece, p); });
  }

  /** The Cabeza crushed last, for as long as it is gone. */
  #lost: string | null = null;
  /** It is back, or there is another board: whatever its end set off is over at once. */
  #spare(): void { if (this.#lost) { this.#lost = null; this.#world.crush?.clear(); this.stale = true; } }

  /** Takes one step back: the same movement, run the other way, to the hair. */
  async back(step: Step): Promise<void> {
    const a = this.#actors.get(step.id), under = this.#under;
    if (!a) return;
    this.#dropLean();
    if (under?.step === step) {
      this.#under = null;
      this.#plays = this.#plays.filter((p) => p !== under.play);
      const t0 = clamp(under.play.t);
      // It slows, turns and falls back; nothing has landed yet, so nothing need be put back.
      const over = this.#run(under.play.ms * (0.45 + 0.55 * t0), (u) => under.set(t0 * (1 - u * u)), () => this.#backTo(step, a, a.turn));
      under.settled();
      return over;
    }
    if (!this.shows(step.after)) this.setPieces(step.after);
    if (step.crushes) this.#spare();
    const cut = this.#cuts;
    let victim: Actor | undefined;
    const lost = step.crushes ? step.before.find((p) => p.id === step.crushes) : undefined;
    if (lost) victim = this.#actors.get(lost.id) ?? this.#add(lost);
    // As it stood before: what it stands like now, less the turn it made.
    const { axis, angle } = turnOf(step.key), made = new Quaternion();
    if (step.from.type !== 'cabeza' && angle) made.setFromAxisAngle(pos.set(+(axis === 'x'), +(axis === 'y'), +(axis === 'z')), angle);
    const stood = made.invert().multiply(a.turn), course = this.#course(step, a, stood, pressed(step.before, this.#layout).get(a.id) ?? [0, 0], [...a.nudge], victim);
    // What came out of a black hole goes in there again, and comes up where it was swallowed.
    const swallowed = [...(step.teleports ? [a] : []), ...step.pushes.flatMap((p) => { const o = p.through ? this.#actors.get(p.id) : undefined; return o ? [o] : []; })];
    if (victim) course.set(1);
    this.#world.onLift?.({ ...step, from: step.to, to: step.from, before: step.after, after: step.before, crushes: null });
    if (swallowed.length) {
      const from = swallowed.map((o) => o.root.position.clone());
      course.set(1);
      const to = swallowed.map((o) => o.root.position.clone());
      const put = (at: Vector3[], s: number) => { swallowed.forEach((o, i) => { o.root.position.copy(at[i]!); o.root.position.y *= s; o.root.scale.setScalar(Math.max(0.001, s)); }); this.stale = true; };
      put(from, 1);
      await this.#run(320, (u) => put(from, 1 - smooth(u)), () => put(from, 0.001));
      if (cut !== this.#cuts) return;
      await this.#run(280, (u) => put(to, smooth(u)), () => put(to, 1));
      if (cut !== this.#cuts) return;
    }
    await this.#run(course.motion.ms, (u) => course.set(1 - u), () => this.#backTo(step, a, stood));
  }

  /** How often everything has been cut short, so that what comes in several parts knows not to go on. */
  #cuts = 0;

  /** A movement of its own, from 0 to 1. */
  #run(ms: number, step: (u: number) => void, done: () => void): Promise<void> {
    return new Promise((resolve) => { this.#plays.push({ t: 0, ms, step, done: () => { done(); resolve(); } }); });
  }

  /** The board as it was before a step, now that its piece is back. */
  #backTo(step: Step, a: Actor, stood: Quaternion): void {
    this.#nudges = pressed(step.before, this.#layout);
    a.nudge = [...(this.#nudges.get(a.id) ?? [0, 0])];
    this.#stand(a, step.from, stood.clone());
    for (const id of [step.crushes, ...step.pushes.map((p) => p.id)]) {
      const o = id ? this.#actors.get(id) : undefined, p = o && step.before.find((q) => q.id === id);
      if (o && p) this.#stand(o, p, o.turn);
    }
    this.#world.onLand?.({ ...step, from: step.to, to: step.from, before: step.after, after: step.before, crushes: null, pushes: [], teleports: false });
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
    this.#cuts++;
    this.#dropLean();
    this.#under = null;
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
        // The first frames often come late, after the work that set it going: a movement starts from rest, not with a leap.
        p.t += (Math.min(dt, p.fresh !== 0 ? 1 / 60 : dt) * 1000 * this.rate) / p.ms;
        p.fresh = Math.max(0, (p.fresh ?? 2) - 1);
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
    if (this.#world.crush?.update(dt)) busy = true;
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
    this.#world.crush?.dispose();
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
