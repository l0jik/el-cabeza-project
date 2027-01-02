/**
 * The camera. Input moves a goal; what is drawn chases it, or glides to it on a curve
 * when a button asks for a view. The board never turns: the camera goes round it. The
 * aim is kept in the viewer's own axes, so a turn always spins the board about its middle.
 */
import { PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three';
import type { Player } from '../core/types';
import { clamp, cubic, damp, wrap } from './ease';
import { SLAB, type Layout } from './layout';

export interface CameraLimits {
  /** Pitch of the player's view, from straight down, on a wide and on an upright screen. */
  pitch: number;
  tallPitch: number;
  maxPitch: number;
  /** Height the player's view looks at on a desk, so that a place shows its sky. */
  aim: number;
  zoomMin: number;
  /** For a world with a room round the board: how far the aim may wander from the board. */
  free: { reach: number; low: number; high: number; zoomMax: number } | null;
  /** The whole room at once, if there is something to see. */
  room: { radius: number; pitch: number } | null;
  /** Keeps the camera inside a box (x, z half extents; y from, to). */
  walls: { x: number; z: number; low: number; high: number } | null;
  /** The camera stays this far above the ground. */
  clearance: number;
}

export const DEFAULT_LIMITS: CameraLimits = {
  pitch: 0.86, tallPitch: 0.86, maxPitch: 1.3, aim: 0, zoomMin: 7, free: null, room: null, walls: null, clearance: 0.5,
};

export interface Pose { theta: number; phi: number; radius: number; x: number; y: number; z: number }
/**
 * What is taken of the screen along each edge. `up` and `over`: how much higher, and how much further left, than in the middle of the rest the picture
 * is to be. The strip a device keeps for its camera is part of what one sees, and nothing may lie there: the middle is then the middle of the whole, not
 * of what the strip leaves.
 */
export interface Insets { top: number; right: number; bottom: number; left: number; up?: number; over?: number }
/** Something small that lies over the picture: from where to where across, and from where to where down. */
export interface Spot { left: number; right: number; top: number; bottom: number }
export type View = 'player' | 'top' | 'room';
/** Something on the board: its left, foot and back, then its right, top and front, in the scene. */
export type Box = readonly [number, number, number, number, number, number];

const FOV = 42;
export const FLAT = 0.012;
/**
 * What is nearer to the eye than this is left out: the more, the farther off one is, for what is kept of the
 * depth has then the finer steps, and surfaces close on each other don't flicker. Never so much that it could
 * reach a piece four cubes high, or one on its way, when one looks along the board from low down.
 */
const NEAR = { least: 0.5, most: 2, per: 1 / 20, above: 4 };
const TALLEST = 1.74;
const KEYS = ['theta', 'phi', 'radius', 'x', 'y', 'z'] as const, SIDES = ['top', 'right', 'bottom', 'left', 'up', 'over'] as const;
/** To be in the middle a picture may be this much further off than it need be. */
const GIVE = 1.12;
const v = new Vector3(), ray = new Raycaster(), ndc = new Vector2();

export class Rig {
  readonly camera = new PerspectiveCamera(FOV, 1, 0.5, 400);
  readonly #scratch = new PerspectiveCamera(FOV, 1, 0.5, 400);
  readonly goal: Pose = { theta: 0, phi: 0.86, radius: 17, x: 0, y: 0, z: 0 };
  readonly pose: Pose = { ...this.goal };
  limits: CameraLimits = DEFAULT_LIMITS;
  reducedMotion = false;
  /** Set by any touch of the camera, so automatic framing leaves the player's own view alone. */
  touched = false;
  /** While a world leads the camera about by itself: where it goes once that is over. */
  away: Pose | null = null;
  /** Room view: walls and pan limits are lifted. */
  roomView = false;
  /** How far a piece hangs out past the board's edge. */
  over = 0;
  /** On a phone, an open fold or a tablet a view fills all that the bars leave free. On a desk it keeps some air, and a place its sky. */
  handheld = false;
  /** What stands on the board just now. None of it may be lost where a view fills the screen. */
  standing: () => readonly Box[] = () => [];
  /** The plain game's mark in the corner. Nothing may lie under it either. */
  spot: Spot | null = null;
  /** The camera is, or is on its way, where a view put it: nobody has led it elsewhere since. */
  framed = false;
  /** The view has stepped back for something that would have been out of sight. */
  #stepped = false;
  #layout: Layout;
  #glide: { from: Pose; to: Pose; t: number; s: number; lift: number } | null = null;
  #size = { w: 1, h: 1 };
  #insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  /** The insets as they are drawn: a bar that comes or goes slides the picture over, it doesn't jump. */
  #drawn: Insets = { ...this.#insets };

  constructor(layout: Layout) { this.#layout = layout; }

  set layout(l: Layout) { this.#layout = l; }
  /** What the bars take of the screen, once they stand still. */
  get insets(): Insets { return this.#insets; }

  resize(w: number, h: number, insets: Insets = this.#insets): void {
    const { w: was, h: had } = this.#size;
    this.#size = { w: Math.max(1, w), h: Math.max(1, h) };
    this.#insets = insets;
    // On another screen there is nothing to slide from.
    if (was !== this.#size.w || had !== this.#size.h) this.#drawn = { ...insets };
    this.#project(this.camera, this.#drawn);
    this.#project(this.#scratch, insets);
  }

  get tall(): boolean { return this.#size.h > 1.25 * this.#size.w; }
  /** An open fold is about as wide as it is high, and looked at like a phone. */
  get upright(): boolean { return this.tall || (this.handheld && this.#size.h > 0.8 * this.#size.w); }
  get playerPitch(): number { return this.upright ? this.limits.tallPitch : this.limits.pitch; }

  /** The picture is centred in the part of the screen no bar covers, at an unchanged scale; or, for the eye's sake, a little off it. */
  #project(camera: PerspectiveCamera, i: Insets): void {
    const { w, h } = this.#size, free = Math.max(80, h - i.top - i.bottom);
    camera.aspect = w / h;
    camera.fov = (Math.atan((Math.tan((FOV * Math.PI) / 360) * h) / free) * 360) / Math.PI;
    camera.setViewOffset(w, h, (i.right - i.left) / 2 + (i.over ?? 0), (i.bottom - i.top) / 2 + (i.up ?? 0), w, h);
  }

  #place(camera: PerspectiveCamera, p: Pose): void {
    const s = Math.sin(p.theta), c = Math.cos(p.theta), out = p.radius * Math.sin(p.phi);
    const tx = p.x * c + p.z * s, tz = p.z * c - p.x * s;
    camera.position.set(tx + out * s, p.y + p.radius * Math.cos(p.phi), tz + out * c);
    camera.up.set(0, 1, 0);
    camera.lookAt(tx, p.y, tz);
    camera.updateMatrixWorld();
    // In a room, and while a world leads the camera about, something may stand close by.
    const near = this.roomView || this.away ? NEAR.least : clamp(Math.min(p.radius * NEAR.per, (camera.position.y - NEAR.above) * 0.8), NEAR.least, NEAR.most);
    if (camera.near !== near) { camera.near = near; camera.updateProjectionMatrix(); }
  }

  get gliding(): boolean { return this.#glide !== null; }

  /** One frame; true while the picture is still moving. */
  update(dt: number): boolean {
    this.#clampGoal();
    const { goal, pose } = this, before = { ...pose }, room = this.#drawn;
    let slides = false;
    for (const k of SIDES) {
      const to = this.#insets[k] ?? 0, is = room[k] ?? 0, d = to - is;
      if (d) { room[k] = Math.abs(d) < 0.25 ? to : is + d * damp(dt, 9); slides = true; }
    }
    if (slides) this.#project(this.camera, room);
    if (this.#glide && KEYS.some((k) => Math.abs(goal[k] - this.#glide!.to[k]) > 1e-6)) this.#glide = null;
    if (this.#glide) {
      const g = this.#glide;
      g.t = Math.min(1, g.t + dt / g.s);
      const e = cubic(g.t);
      for (const k of KEYS) pose[k] = g.from[k] + (g.to[k] - g.from[k]) * e;
      pose.radius *= 1 + g.lift * Math.sin(Math.PI * g.t);
      if (g.t === 1) this.#glide = null;
    } else {
      const k = damp(dt, 9);
      for (const key of KEYS) {
        const d = goal[key] - pose[key];
        pose[key] = Math.abs(d) < 1e-4 ? goal[key] : pose[key] + d * k;
      }
    }
    this.#place(this.camera, pose);
    const floor = this.limits.clearance;
    if (this.camera.position.y < floor) { this.camera.position.y = floor; this.camera.updateMatrixWorld(); }
    return slides || this.#glide !== null || KEYS.some((k) => pose[k] !== before[k]);
  }

  /** The goal, at once. */
  settle(): void {
    this.#glide = null;
    this.#clampGoal();
    this.#drawn = { ...this.#insets };
    this.#project(this.camera, this.#drawn);
    Object.assign(this.pose, this.goal);
    this.#place(this.camera, this.pose);
  }

  /** How near the camera is to what it looks at: 1 as close as it goes, 0 well back. */
  get nearness(): number { return clamp(1 - Math.log(this.pose.radius / this.limits.zoomMin) / Math.log(45 / this.limits.zoomMin), 0, 1); }
  get zoomMax(): number { return this.roomView && this.limits.room ? this.limits.room.radius : this.limits.free?.zoomMax ?? Math.max(55, this.#layout.span * 4.8); }

  #clampGoal(): void {
    const g = this.goal, { free, walls } = this.limits;
    g.phi = clamp(g.phi, FLAT, this.limits.maxPitch);
    g.radius = clamp(g.radius, this.limits.zoomMin, this.zoomMax);
    if (this.roomView) return;
    const half = g.radius * Math.tan(Math.min(this.#scratch.fov / 2, 90) * (Math.PI / 180)) * Math.min(1, this.#scratch.aspect);
    // At least half the board stays in sight; zoomed in, any part of it may be the middle of the picture.
    const reach = free ? free.reach : Math.max(half, this.#layout.span / 2);
    const far = Math.hypot(g.x, g.z);
    if (far > reach) { g.x *= reach / far; g.z *= reach / far; }
    if (free) g.y = clamp(g.y, free.low, free.high);
    else { const top = 0.45 * half * Math.sqrt(Math.max(0, 1 - Math.min(1, far / reach) ** 2)); g.y = clamp(g.y, -top, top); }
    if (walls) {
      const s = Math.sin(g.theta), c = Math.cos(g.theta), tx = g.x * c + g.z * s, tz = g.z * c - g.x * s;
      const dx = Math.sin(g.phi) * s, dy = Math.cos(g.phi), dz = Math.sin(g.phi) * c;
      const hit = (p: number, d: number, lo: number, hi: number) => (d > 1e-6 ? (hi - p) / d : d < -1e-6 ? (lo - p) / d : Infinity);
      const most = Math.min(hit(tx, dx, -walls.x, walls.x), hit(tz, dz, -walls.z, walls.z), hit(g.y, dy, walls.low, walls.high));
      if (most > this.limits.zoomMin) g.radius = Math.min(g.radius, most);
    }
  }

  // --------------------------------------------------------------- the hand

  turn(dx: number, dy: number): void {
    this.touched = true;
    this.goal.theta += dx * 0.0046;
    this.goal.phi = clamp(this.goal.phi - dy * 0.0038, FLAT, this.limits.maxPitch);
  }

  /** Moves the board with the pointer, in the plane of the screen. */
  pan(dx: number, dy: number): void {
    this.touched = true;
    const g = this.goal, k = (2 * g.radius * Math.tan((this.camera.fov * Math.PI) / 360)) / this.#size.h;
    g.x -= dx * k;
    // In the ground plane where that is near the screen's, else up and down the view.
    const flat = Math.cos(g.phi);
    if (this.limits.free) { g.y += dy * k * Math.sin(g.phi); g.z -= dy * k * flat; } else g.z -= (dy * k) / Math.max(0.35, flat);
  }

  zoom(factor: number, at?: { x: number; y: number }): void {
    this.touched = true;
    const anchor = at && this.ground(at.x, at.y, this.goal);
    this.goal.radius = clamp(this.goal.radius * factor, this.limits.zoomMin, this.zoomMax);
    if (anchor) this.hold(anchor, at);
  }

  /** Shifts the aim so that a point of the board lies under a point of the screen. */
  hold(board: { x: number; z: number }, screen: { x: number; y: number }): void {
    const now = this.ground(screen.x, screen.y, this.goal);
    if (!now || Math.hypot(now.x, now.z) > 4 * this.goal.radius) return;
    const dx = board.x - now.x, dz = board.z - now.z, s = Math.sin(this.goal.theta), c = Math.cos(this.goal.theta);
    this.goal.x += dx * c - dz * s;
    this.goal.z += dx * s + dz * c;
  }

  /** The point of the board's plane under a screen point (CSS pixels in the canvas). */
  ground(x: number, y: number, pose: Pose = this.pose): { x: number; z: number } | null {
    const { origin, direction } = this.ray(x, y, pose);
    if (direction.y > -1e-4) return null;
    const t = -origin.y / direction.y;
    return { x: origin.x + direction.x * t, z: origin.z + direction.z * t };
  }

  ray(x: number, y: number, pose?: Pose): Raycaster['ray'] {
    const cam = pose ? this.#scratch : this.camera;
    if (pose) this.#place(cam, pose);
    ndc.set((x / this.#size.w) * 2 - 1, 1 - (y / this.#size.h) * 2);
    ray.setFromCamera(ndc, cam);
    return ray.ray;
  }

  /** Where a point of the scene is on the screen, in CSS pixels; null behind the camera. */
  toScreen(x: number, y: number, z: number): { x: number; y: number } | null {
    v.set(x, y, z).applyMatrix4(this.camera.matrixWorldInverse);
    if (v.z >= 0) return null;
    v.applyMatrix4(this.camera.projectionMatrix);
    return { x: ((v.x + 1) / 2) * this.#size.w, y: ((1 - v.y) / 2) * this.#size.h };
  }

  // ------------------------------------------------------------- framing

  /** Smallest distance at which the board, pieces included, fills `share` of the free screen. */
  fit(theta: number, phi: number, share: number, height = TALLEST, y = 0): number {
    const { w, h } = this.#size, i = this.#insets, fw = Math.max(80, w - i.left - i.right), fh = Math.max(80, h - i.top - i.bottom);
    const X = this.#layout.slabX / 2 + this.over, Z = this.#layout.slabZ / 2 + this.over, cx = i.left + fw / 2, cy = i.top + fh / 2;
    const ok = (radius: number) => {
      this.#place(this.#scratch, { theta, phi, radius, x: 0, y, z: 0 });
      for (const x of [-X, X]) for (const z of [-Z, Z]) for (const y of [0, height]) {
        v.set(x, y, z).applyMatrix4(this.#scratch.matrixWorldInverse);
        if (v.z > -0.5) return false;
        v.applyMatrix4(this.#scratch.projectionMatrix);
        const px = ((v.x + 1) / 2) * w - cx, py = ((1 - v.y) / 2) * h - cy;
        if (Math.abs(px) > (fw / 2) * share || Math.abs(py) > (fh / 2) * share) return false;
      }
      return true;
    };
    let lo = 4, hi = 400;
    for (let n = 0; n < 26; n++) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; }
    return hi;
  }

  /** The board, and all that stands on it. */
  #everything(): Box[] { const X = this.#layout.slabX / 2, Z = this.#layout.slabZ / 2; return [[-X, -SLAB, -Z, X, 0, Z], ...this.standing()]; }

  /** The eight corners of each thing on the screen from there, in CSS pixels; null if some of it is behind the camera. */
  #seen(pose: Pose): { x: number; y: number }[][] | null {
    this.#place(this.#scratch, pose);
    const { w, h } = this.#size, out: { x: number; y: number }[][] = [];
    for (const b of this.#everything()) {
      const at: { x: number; y: number }[] = [];
      for (let c = 0; c < 8; c++) {
        v.set(b[c & 1 ? 3 : 0], b[c & 2 ? 4 : 1], b[c & 4 ? 5 : 2]).applyMatrix4(this.#scratch.matrixWorldInverse);
        if (v.z > -0.5) return null;
        v.applyMatrix4(this.#scratch.projectionMatrix);
        at.push({ x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h });
      }
      out.push(at);
    }
    return out;
  }

  /** Does any of it lie under the mark, seen from there? */
  #marked(pose: Pose): boolean {
    const s = this.spot, all = s && this.#seen(pose);
    if (!s || !all) return false;
    const mark = [s.left, s.right].flatMap((x) => [s.top, s.bottom].map((y) => ({ x, y })));
    return all.some((at) => {
      // Two such shapes are apart if some line has one on either side of it, and then one along an edge has.
      const apart = (nx: number, ny: number): boolean => { const of = (l: typeof at) => l.map((q) => q.x * nx + q.y * ny), a = of(at), m = of(mark); return Math.max(...a) <= Math.min(...m) || Math.max(...m) <= Math.min(...a); };
      return !apart(1, 0) && !apart(0, 1) && !at.some((q, n) => at.some((o, k) => k > n && Math.hypot(o.x - q.x, o.y - q.y) > 0.01 && apart(o.y - q.y, q.x - o.x)));
    });
  }

  /** Half the width of the picture, for each unit of the distance. */
  spread(i: Insets = this.#insets): number { return (Math.tan((FOV * Math.PI) / 360) * this.#size.w) / Math.max(80, this.#size.h - i.top - i.bottom); }

  /** From this side, at this slant: as near as one can be with all of it in the free part of the screen, a hair from its edges, and in the middle. */
  fill(theta: number, phi: number, i: Insets = this.#insets): Pose {
    const { w, h } = this.#size, fw = Math.max(80, w - i.left - i.right), fh = Math.max(80, h - i.top - i.bottom), rim = Math.max(4, 0.01 * Math.min(fw, fh)), { up: higher = 0, over = 0 } = i;
    const px = fh / 2 / Math.tan((FOV * Math.PI) / 360), s = Math.sin(theta), c = Math.cos(theta), sp = Math.sin(phi), cp = Math.cos(phi);
    // Every corner of it as the camera has things: how far across, how far up, how far towards it.
    const corners = this.#everything().flatMap((b) => Array.from({ length: 8 }, (_, n) => {
      const x = b[n & 1 ? 3 : 0]!, y = b[n & 2 ? 4 : 1]!, z = b[n & 4 ? 5 : 2]!, out = x * s + z * c;
      return [x * c - z * s, y * sp - out * cp, y * cp + out * sp] as const;
    }));
    const most = (f: (p: readonly [number, number, number]) => number) => corners.reduce((n, p) => Math.max(n, f(p)), -Infinity);
    // The picture reaches so far to either side of the middle, for each unit of the distance. So the corner furthest out on either side says how near the camera may come.
    const axis = (k: 0 | 1, on: number, back: number) => { const a = most((p) => on * p[2] + p[k]), b = most((p) => back * p[2] - p[k]); return { k, on, back, a, b, far: (a + b) / (on + back) }; };
    const across = axis(0, (fw / 2 - rim + over) / px, (fw / 2 - rim - over) / px), up = axis(1, (fh / 2 - rim - higher) / px, (fh / 2 - rim + higher) / px);
    /** From so far: how much further it reaches to one side than to the other, with the middle of the picture there; and between where that may be. */
    const lean = (k: 0 | 1, far: number, at: number) => { const seen = (p: readonly [number, number, number]) => (p[k] - at) / (far - p[2]); return most(seen) - most((p) => -seen(p)); };
    const room = ({ on, back, a, b }: typeof up, far: number) => [a - on * far, back * far - b] as const;
    // As much on one side as on the other, where there is room to spare for it.
    const middle = (x: typeof up, far: number): number => { let [lo, hi] = room(x, far); for (let n = 0; n < 26; n++) { const at = (lo + hi) / 2; if (lean(x.k, far, at) > 0) lo = at; else hi = at; } return (lo + hi) / 2; };
    // The aim is where the middle of the picture meets the board's plane.
    const from = (far: number): Pose => { const high = middle(up, far); return { theta, phi, radius: far + high * Math.tan(phi), x: middle(across, far), y: 0, z: -high / cp }; };
    /** The nearest it can be and be right, if that is no more than so many times as far. */
    const nearest = (far: number, most: number, right: (far: number) => boolean): number => { if (right(far)) return far; let lo = far, hi = far * most; for (let n = 0; n < 22; n++) { const at = (lo + hi) / 2; if (right(at)) hi = at; else lo = at; } return hi; };
    let far = Math.max(across.far, up.far);
    const off = [...(higher ? [up] : []), ...(over ? [across] : [])];
    if (off.length) far = nearest(far, GIVE, (d) => off.every((x) => { const [lo, hi] = room(x, d); return lean(x.k, d, lo) >= 0 && lean(x.k, d, hi) <= 0; }));
    if (this.spot && i === this.#insets) far = nearest(far, 2, (d) => !this.#marked(from(d)));
    return from(far);
  }

  /** Would bars of this size lie on any of it, or the screen end before it does, once the camera is where it is going? */
  covered(i: Insets = this.#insets): boolean {
    const all = this.#seen(this.goal)?.flat(), { w, h } = this.#size;
    return !all || all.some((q) => q.x < i.left - 1 || q.x > w - i.right + 1 || q.y < i.top - 1 || q.y > h - i.bottom + 1) || this.#marked(this.goal);
  }

  /** In a view that fills the screen: fits it again when something would be out of sight, and once more when that has gone. True if it did. */
  keepInSight(view: View, side: Player | null): boolean {
    if (!this.handheld || !this.framed || this.touched || this.away || view === 'room') return false;
    const lost = this.covered();
    if (!lost && !(this.#stepped && this.viewPose(view, side).radius < 0.94 * this.goal.radius)) return false;
    this.show(view, side, 'ease');
    this.#stepped = lost;
    return true;
  }

  viewPose(view: View, side: Player | null): Pose {
    const theta = side === null ? this.goal.theta : side === 'dark' ? Math.PI : 0, at = { x: 0, y: 0, z: 0 };
    if (view === 'room' && this.limits.room) return { theta: this.goal.theta, phi: this.limits.room.pitch, radius: this.limits.room.radius, ...at };
    if (this.handheld) return this.fill(theta, view === 'top' ? FLAT : this.playerPitch);
    if (view === 'top') return { theta, phi: FLAT, radius: this.fit(theta, FLAT, this.tall ? 0.94 : 0.84), ...at };
    const phi = this.playerPitch, y = this.tall ? 0 : this.limits.aim;
    return { theta, phi, radius: this.fit(theta, phi, this.tall ? 1.02 : 0.86, TALLEST, y), ...at, y };
  }

  /** A view nobody asked for, because the board or the sides have changed. A camera that is being led about is not called back for it. */
  frame(view: View, side: Player | null, how: 'glide' | 'cut' | 'ease' = 'glide'): void {
    if (this.away) Object.assign(this.away, this.viewPose(view, side)); else this.show(view, side, how);
  }

  show(view: View, side: Player | null, how: 'glide' | 'cut' | 'ease' = 'glide'): void {
    this.away = null;
    this.roomView = view === 'room' && this.limits.room !== null;
    this.touched = this.#stepped = false;
    this.go(this.viewPose(view, side), how);
    this.framed = true;
  }

  go(to: Pose, how: 'glide' | 'cut' | 'ease' = 'glide', ms?: number): void {
    this.framed = false;
    // By the shortest way round.
    const theta = this.pose.theta + wrap(to.theta - this.pose.theta);
    Object.assign(this.goal, to, { theta });
    this.#clampGoal();
    if (how === 'cut') { this.settle(); return; }
    this.#glide = null;
    if (how === 'ease') return;
    const a = this.pose, b = this.goal, round = Math.abs(b.theta - a.theta) / Math.PI;
    const auto = Math.min(1600, 700 + 450 * round + 300 * Math.abs(b.phi - a.phi) + 350 * Math.min(1, Math.abs(b.radius - a.radius) / Math.max(1, a.radius)));
    this.#glide = { from: { ...a }, to: { ...b }, t: 0, s: (this.reducedMotion ? 200 : ms ?? auto) / 1000, lift: ms ? 0 : 0.06 * round };
  }
}
