/**
 * The opening: the wooden set of the den on a plain floor. Every piece rolls in, knocks against
 * the board, tips itself up over the edge and takes its square. All of it is a pure function of
 * time, and it says beforehand what will be heard and when. If Cabeza Nova is chosen, black holes
 * open in the board and other pieces come out of them.
 *
 * Paths are written for the light side, which comes from +z; the dark side's are the same, turned half round.
 */
import { CircleGeometry, Color, DirectionalLight, Fog, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, Scene, Vector3, type BufferAttribute, type Object3D, type WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Ask } from '../audio/scores';
import type { Piece, Ruleset } from '../core/types';
import { classicOpening } from '../game/setup';
import { clamp, quad, smooth } from '../scene/ease';
import { CUBE, DISC, Layout, SLAB } from '../scene/layout';
import type { Tier } from '../scene/world';
import { blockLook, Board, pocket } from '../worlds/den/wood';
import { FIRST, HOP, hopAt, hops, NEXT, type Pose } from './hops';
import type { Mix } from './mix';

/** Something heard: `ease` in dB below its usual loudness; what lands on the floor is duller than what lands on the board. */
export interface Cue { at: number; ask: Ask; ease: number; pan: number; on: 'board' | 'floor' }
export interface Opening {
  scene: Scene; camera: PerspectiveCamera;
  /** Heard as the set arrives, and once Cabeza Nova is chosen, from that moment. */
  cues: Cue[]; later: Cue[];
  /** Seconds from choosing Cabeza Nova until its last piece is down. */
  novaEnds: number;
  pieces: readonly { piece: Piece; o: Object3D }[]; guests: readonly { piece: Piece; o: Object3D }[];
  /** The picture at `t` seconds, `nova` seconds after Cabeza Nova was chosen. */
  at(t: number, nova?: number | null): void;
  fit(aspect: number): void; dispose(): void;
}

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), HALF = new Quaternion().setFromAxisAngle(Y, Math.PI), RIGHT = Math.PI / 2;
const WOOD = { substance: 'wood' } as const;

/** A stretch of a path: where the piece is at `u` of the way through it. */
interface Leg { ms: number; put(u: number, p: Vector3, q: Quaternion): void; cue?: { ask: Ask; ease?: number; /** At the start of the leg, not where it ends. */ first?: boolean; on?: 'floor' }[] }
interface Path { legs: Leg[] }

/** Tipping over: it gathers slowly and comes down with some weight. */
const tip = (u: number): number => u * u * (1.8 - 0.8 * u);
/** Climbing: up to where it balances, a moment there, and over. */
const climb = (top: number) => (u: number): number => (u < 0.64 ? top * smooth(u / 0.64) : top + (1 - top) * ((u - 0.64) / 0.36) ** 1.9);

/**
 * A block's way in. It ends as `p`; `floor` rolls on the floor, up over the edge, then `on` rolls on the
 * board. What is left over between rolling and the squares is made up as it goes, or slid if it does not roll.
 */
function blockPath(p: Piece, layout: Layout, floor: number, on: number, pace: number): Path {
  const cubes = p.vox ? p.vox.split(';').length : p.w * p.h * p.z, rim = layout.slabZ / 2, [x, , end] = layout.rest(p), turns = floor + 1 + on;
  // Its depth and height, which change places at every turn.
  let h = (turns % 2 ? p.z : p.h) * CUBE, z = (turns % 2 ? p.h : p.z) * CUBE, left = turns * RIGHT;
  const legs: Leg[] = [];
  let c = rim + h / 2;
  { let a = h, b = z; for (let i = 0; i < floor; i++) { c += (a + b) / 2; [a, b] = [b, a]; } }
  /** Over its lower front edge, or over the edge of the board, `under` above its own underside. */
  const turn = (ms: number, level: number, under: number, slip: number, ease: (u: number) => number, cue: Leg['cue']): void => {
    const hinge = c - h / 2, ry = z / 2 - under, rz = h / 2, from = left;
    legs.push({ ms, ...(cue ? { cue } : {}), put: (u, o, q) => {
      const a = ease(u) * RIGHT;
      o.set(x, level + ry * Math.cos(a) + rz * Math.sin(a), hinge + rz * Math.cos(a) - ry * Math.sin(a) - slip * smooth(u) ** 2);
      q.setFromAxisAngle(X, from - a);
    } });
    c = hinge - ry - slip; left -= RIGHT; [h, z] = [z, h];
  };
  const area = (): number => Math.max(1, Math.round((p.w * z) / CUBE));
  for (let i = 0; i < floor; i++) turn(pace, -SLAB, 0, 0, tip, [{ ask: ['landing', WOOD, cubes, area(), true], ease: 6 + 1.6 * (floor - 1 - i), on: 'floor' }]);
  // Its foot is against the board now: a knock, and it leans back a hair before it tries.
  { const at = c, y = -SLAB + z / 2, was = left; legs.push({ ms: 170, cue: [{ ask: ['landing', WOOD, Math.max(1, cubes / 2), 1, true], ease: 4, first: true }], put: (_u, o, q) => { o.set(x, y, at); q.setFromAxisAngle(X, was); } }); }
  const over = clamp(Math.atan2(h / 2, z / 2 - SLAB) / RIGHT, 0.5, 0.74), up = pace * 1.75;
  turn(up, 0, SLAB, 0, climb(over), [{ ask: ['moving', WOOD, cubes, up * 0.62, false], ease: -3, first: true }, { ask: ['landing', WOOD, cubes, area(), true] }]);
  const slack = c - on * ((h + z) / 2) - end;
  for (let i = 0; i < on; i++) turn(pace * (1.05 + 0.12 * i), 0, 0, slack / on, tip, [{ ask: ['landing', WOOD, cubes, area(), true], ease: 1.5 }]);
  if (!on) { const from = c, y = z / 2, ms = 360 + Math.abs(slack) * 260; legs.push({ ms, cue: [{ ask: ['moving', WOOD, cubes, ms, true], ease: -2, first: true }, { ask: ['landing', WOOD, cubes, 1, false] }], put: (u, o, q) => { o.set(x, y, from - slack * quad(u)); q.identity(); } }); }
  return { legs };
}

/** The Cabeza cannot climb lying down: it comes on its edge like a wheel, hops up, and topples into its square. */
function discPath(p: Piece, layout: Layout): Path {
  const [cx, , end] = layout.rest(p), rim = layout.slabZ / 2, r = DISC.radius, half = DISC.height / 2, disc = { ...WOOD, pitch: 1.2 };
  // Where the wheel's middle is when it touches the board's edge, and the arc it then climbs through.
  const low = Math.asin((r - SLAB) / r), stop = rim + r * Math.cos(low), away = 42, start = stop + away, x0 = cx - r - half + 0.12, legs: Leg[] = [];
  const spun = away / r, risen = spun + (RIGHT - low), done = risen + (rim - end) / r;
  const wheel = (o: Vector3, q: Quaternion, y: number, z: number, spin: number): void => { o.set(x0, y, z); q.setFromAxisAngle(Z, RIGHT).multiply(turned.setFromAxisAngle(Y, spin - done)); };
  legs.push({ ms: 5200, put: (u, o, q) => { const e = 1 - (1 - u) ** 1.35; wheel(o, q, -SLAB + r, start - away * e, spun * e); } });
  legs.push({ ms: 420, cue: [{ ask: ['landing', disc, 1, 1, true], ease: 4, first: true }], put: (u, o, q) => { const a = low + (RIGHT - low) * (1 - (1 - u) ** 1.7); wheel(o, q, r * Math.sin(a), rim + r * Math.cos(a), spun + a - low); } });
  legs.push({ ms: 620, cue: [{ ask: ['moving', disc, 1, 560, false], ease: 0, first: true }], put: (u, o, q) => { const e = u * (2 - u); wheel(o, q, r, rim - (rim - end) * e, risen + (done - risen) * e); } });
  /** Leaning over by `tilt`, its lower edge on the board. */
  const lean = (o: Vector3, q: Quaternion, tilt: number, slip: number): void => {
    o.set(cx - r + slip + r * Math.sin(tilt) - half * Math.cos(tilt), r * Math.cos(tilt) + half * Math.sin(tilt), end);
    q.setFromAxisAngle(Z, RIGHT - tilt);
  };
  legs.push({ ms: 520, cue: [{ ask: ['landing', disc, 1, 1, true] }], put: (u, o, q) => lean(o, q, RIGHT * u ** 2.4, 0.12 * (1 - smooth(u))) });
  // And rattles flat, as coins do.
  for (const [ms, high] of [[190, 0.17], [130, 0.07], [80, 0.025]] as const) legs.push({ ms, cue: [{ ask: ['landing', disc, 1, 1, true], ease: 4 + (190 - ms) / 14 }], put: (u, o, q) => lean(o, q, RIGHT - high * 4 * u * (1 - u), 0) });
  return { legs };
}
const turned = new Quaternion();

/** What each piece does and when it is at the board's edge; the big one first, the Cabeza last. All of them are under way when the picture opens. */
function cast(p: Piece, layout: Layout): { path: Path; from: number } {
  const come = (at: number, pace: number, on: number) => { const floor = Math.ceil((at * 1000 + 150) / pace); return { path: blockPath(p, layout, floor, on, pace), from: at - (floor * pace) / 1000 }; };
  switch (p.type) {
    case 'opa': return come(1.35, 520, 1);
    case 'chato': return come(1.95, 470, 0);
    case 'flaco': return come(2.75, 400, 1);
    case 'turrito': return come(3.35, 300, 1);
    case 'cabeza': return { path: discPath(p, layout), from: 4.2 - 5.2 };
    default: throw new Error(`${p.type} has no way in`);
  }
}

const GROUND = 0x3c5a55, SIZE = 10;
/** Everybody is in place by now, and has stopped rattling. */
export const ARRIVED = 6.4;
/** The camera has come to rest, and nothing at all moves any more. */
export const RESTS = 11;
/** Cabeza Nova: its holes open one after another, and out of them come its pieces. */
const OPEN = 0.36, EACH = 0.07;
const plain: Ruleset = { rows: SIZE, cols: SIZE, missing: [], blackHoles: [], laws: {} } as unknown as Ruleset;
/** The other side's piece as if it were on this one. */
const across = (p: Piece): Piece => ({ ...p, row: SIZE - p.row - p.h, col: SIZE - p.col - p.w });

export function opening(renderer: WebGLRenderer, tier: Tier, mix: Mix): Opening {
  const layout = new Layout(SIZE, SIZE), scene = new Scene(), camera = new PerspectiveCamera(30, 1, 0.5, 200), sun = new DirectionalLight(0xfff0dc, 2.45);
  scene.background = new Color(GROUND); scene.fog = new Fog(GROUND, 34, 70);
  sun.position.set(-13, 15, 6); sun.castShadow = true; sun.shadow.mapSize.setScalar(tier === 'low' ? 1024 : 2048); sun.shadow.radius = 5; sun.shadow.normalBias = 0.02;
  { const c = sun.shadow.camera; c.left = c.bottom = -17; c.right = c.top = 17; c.near = 1; c.far = 60; }
  const ground = new Mesh(new PlaneGeometry(400, 400).rotateX(-RIGHT), new MeshStandardMaterial({ color: GROUND, roughness: 1, envMapIntensity: 0 }));
  ground.position.y = -SLAB; ground.receiveShadow = true;
  // The brass and the lacquer need something to reflect.
  const gen = new PMREMGenerator(renderer), room = new RoomEnvironment(), light = gen.fromScene(room, 0.04);
  gen.dispose(); room.dispose();
  scene.environment = light.texture; scene.environmentIntensity = 0.32;
  const board = new Board(renderer, tier);
  board.set(layout, plain);
  scene.add(sun, new HemisphereLight(0xeef4fa, 0x4a625c, 1.25), ground, board.root);

  const cues: Cue[] = [], later: Cue[] = [], looks: { dispose(): void }[] = [];
  const runs = classicOpening(SIZE, SIZE).map((p) => {
    const dark = p.owner === 'dark', { path, from } = cast(dark ? across(p) : p, layout), look = blockLook(p, tier), o: Object3D = look.mesh, [x] = layout.rest(p);
    looks.push(look); scene.add(o);
    let t = from + (dark ? 0.24 : 0);
    const legs = path.legs.map((leg) => {
      const at = t; t += leg.ms / 1000;
      // Only the near side is heard. The far one does the same a moment later, and would sound like its echo.
      if (!dark) for (const c of leg.cue ?? []) if ((c.first ? at : t) > 0.05) cues.push({ at: c.first ? at : t, ask: c.ask, ease: c.ease ?? 0, pan: (x / layout.width) * 0.5, on: c.on ?? 'board' });
      return { leg, at, till: t };
    });
    return { piece: p, o, legs, dark };
  });

  // Cabeza Nova waits unseen, so that nothing has to be made ready when it is asked for.
  const holes = mix.holes.map((s, i) => {
    const [x, z] = layout.centre(s), rim = pocket(i >> 1), plug = new Mesh(new CircleGeometry(0.42, 48).rotateX(-RIGHT), (board.root.children[0] as Mesh).material), at = plug.geometry.getAttribute('position'), uv = plug.geometry.getAttribute('uv') as BufferAttribute;
    for (let k = 0; k < at.count; k++) uv.setXY(k, (x + at.getX(k)) / layout.slabX + 0.5, 0.5 - (z + at.getZ(k)) / layout.slabZ);
    rim.position.set(x, 0, z); plug.position.set(x, 0, z); plug.receiveShadow = true;
    rim.visible = plug.visible = false;
    scene.add(rim, plug);
    if (i % 2 === 0) later.push({ at: i * EACH, ask: ['passage', WOOD], ease: 7, pan: 0, on: 'board' });
    return { rim, plug, from: i * EACH };
  });
  const guests = hops(mix.guests, mix.holes, layout).map((hop) => {
    const { piece: p, to, from } = hop, look = blockLook(p, tier), o: Object3D = look.mesh;
    looks.push(look); scene.add(o); o.visible = false;
    later.push({ at: from + HOP, ask: ['landing', WOOD, p.vox ? p.vox.split(';').length : p.w * p.h * p.z, 1, true], ease: p.owner === 'dark' ? 5 : 2, pan: (to.x / layout.width) * 0.5, on: 'board' });
    return { piece: p, o, hop };
  });
  cues.sort((a, b) => a.at - b.at);

  let near = 1, bored = false;
  const pose: Pose = { p: new Vector3(), q: new Quaternion(), size: 1 };
  return {
    scene, camera, cues, later, pieces: runs, guests, novaEnds: FIRST + (guests.length - 1) * NEXT + HOP,
    fit: (a) => { near = Math.max(0.86, 1.2 / Math.min(a, 1.4)) * (a < 0.8 ? 0.94 : 1); },
    at: (t, nova = null) => {
      for (const { o, legs, dark } of runs) {
        const now = legs.find((l) => t < l.till) ?? legs.at(-1)!;
        now.leg.put(clamp((t - now.at) / (now.till - now.at)), o.position, o.quaternion);
        if (dark) { o.position.x *= -1; o.position.z *= -1; o.quaternion.premultiply(HALF); }
      }
      if (nova !== null) {
        if (!bored) { bored = true; board.set(layout, { ...plain, blackHoles: mix.holes }); }
        for (const { rim, plug, from } of holes) {
          const u = clamp((nova - from) / OPEN);
          plug.visible = u < 1; plug.position.y = -0.36 * u * u; plug.scale.setScalar(1 - 0.12 * u);
          rim.visible = u > 0; rim.position.y = -0.09 * (1 - smooth(clamp(u * 1.3)));
        }
        for (const { o, hop } of guests) { o.visible = hopAt(hop, nova, pose); o.position.copy(pose.p); o.quaternion.copy(pose.q); o.scale.setScalar(pose.size); }
      }
      const u = smooth(clamp(t / 6.5)), a = 0.62 - 0.4 * u + 0.03 * smooth(clamp((t - 5) / (RESTS - 5))), up = 0.34 + 0.32 * u, d = (24 + 3.5 * u) * near;
      camera.position.set(Math.sin(a) * Math.cos(up) * d, Math.sin(up) * d, Math.cos(a) * Math.cos(up) * d);
      camera.lookAt(0, 0.2, 0);
    },
    dispose: () => {
      for (const l of looks) l.dispose();
      for (const { rim, plug } of holes) { plug.geometry.dispose(); rim.traverse((o) => { const m = o as Mesh; m.geometry?.dispose(); if (m.material) (m.material as MeshStandardMaterial).dispose(); }); }
      ground.geometry.dispose(); ground.material.dispose(); board.dispose(); light.dispose(); sun.dispose();
    },
  };
}
