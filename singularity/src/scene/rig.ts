/**
 * The camera. Input moves a goal; what is drawn chases it, or glides to it on a curve
 * when a button asks for a view. The board never turns: the camera goes round it. The
 * aim is kept in the viewer's own axes, so a turn always spins the board about its middle.
 */
import { PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three';
import type { Player } from '../core/types';
import { clamp, cubic, damp, wrap } from './ease';
import type { Layout } from './layout';

export interface CameraLimits {
  /** Pitch of the player's view, from straight down, on a wide and on a tall screen. */
  pitch: number;
  tallPitch: number;
  maxPitch: number;
  /** Height the player's view looks at on a wide screen, so that a place shows its sky. */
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
export interface Insets { top: number; right: number; bottom: number; left: number }
export type View = 'player' | 'top' | 'room';

const FOV = 42;
export const FLAT = 0.012;
const TALLEST = 1.74;
const KEYS = ['theta', 'phi', 'radius', 'x', 'y', 'z'] as const;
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
  #layout: Layout;
  #glide: { from: Pose; to: Pose; t: number; s: number; lift: number } | null = null;
  #size = { w: 1, h: 1 };
  #insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

  constructor(layout: Layout) { this.#layout = layout; }

  set layout(l: Layout) { this.#layout = l; }

  resize(w: number, h: number, insets: Insets = this.#insets): void {
    this.#size = { w: Math.max(1, w), h: Math.max(1, h) };
    this.#insets = insets;
    this.#project(this.camera);
    this.#project(this.#scratch);
  }

  get tall(): boolean { return this.#size.h > 1.25 * this.#size.w; }
  get playerPitch(): number { return this.tall ? this.limits.tallPitch : this.limits.pitch; }

  /** The picture is centred in the part of the screen no bar covers, at an unchanged scale. */
  #project(camera: PerspectiveCamera): void {
    const { w, h } = this.#size, i = this.#insets, free = Math.max(80, h - i.top - i.bottom);
    camera.aspect = w / h;
    camera.fov = (Math.atan((Math.tan((FOV * Math.PI) / 360) * h) / free) * 360) / Math.PI;
    camera.setViewOffset(w, h, (i.right - i.left) / 2, (i.bottom - i.top) / 2, w, h);
  }

  #place(camera: PerspectiveCamera, p: Pose): void {
    const s = Math.sin(p.theta), c = Math.cos(p.theta), out = p.radius * Math.sin(p.phi);
    const tx = p.x * c + p.z * s, tz = p.z * c - p.x * s;
    camera.position.set(tx + out * s, p.y + p.radius * Math.cos(p.phi), tz + out * c);
    camera.up.set(0, 1, 0);
    camera.lookAt(tx, p.y, tz);
    camera.updateMatrixWorld();
  }

  get gliding(): boolean { return this.#glide !== null; }

  /** One frame; true while the picture is still moving. */
  update(dt: number): boolean {
    this.#clampGoal();
    const { goal, pose } = this, before = { ...pose };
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
    return this.#glide !== null || KEYS.some((k) => pose[k] !== before[k]);
  }

  /** The goal, at once. */
  settle(): void {
    this.#glide = null;
    this.#clampGoal();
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
    const half = g.radius * Math.tan(Math.min(this.camera.fov / 2, 90) * (Math.PI / 180)) * Math.min(1, this.camera.aspect);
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

  viewPose(view: View, side: Player | null): Pose {
    const theta = side === null ? this.goal.theta : side === 'dark' ? Math.PI : 0, at = { x: 0, y: 0, z: 0 };
    if (view === 'room' && this.limits.room) return { theta: this.goal.theta, phi: this.limits.room.pitch, radius: this.limits.room.radius, ...at };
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
    this.touched = false;
    this.go(this.viewPose(view, side), how);
  }

  go(to: Pose, how: 'glide' | 'cut' | 'ease' = 'glide', ms?: number): void {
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
