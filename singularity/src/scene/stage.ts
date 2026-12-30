/**
 * The one canvas, the one renderer and the one clock. Draws a frame only when
 * something asked for it, redraws shadows only when something that casts one moved,
 * and gives up resolution before it gives up smoothness.
 */
import {
  ACESFilmicToneMapping, BufferAttribute, BufferGeometry, Color, DataTexture, Group, LinearFilter, Mesh, MeshBasicMaterial, NoToneMapping, PCFShadowMap, Scene, Texture, WebGLRenderer,
} from 'three';
import type { Ruleset } from '../core/types';
import { disposeTree } from './kit';
import { Layout } from './layout';
import { DEFAULT_LIMITS, Rig, type Insets } from './rig';
import { Table } from './table';
import type { Tier, World, WorldScene } from './world';

const TIERS: Record<Tier, { most: number; least: number; shadow: number }> = {
  low: { most: 1.25, least: 0.75, shadow: 1024 },
  mid: { most: 1.75, least: 1, shadow: 2048 },
  high: { most: 2, least: 1, shadow: 2048 },
};

/**
 * The first thing to cast a shadow in every scene: nothing at all, with a picture on it. Three keeps
 * one material for all shadows, with the last picture it was given, and would hand the picture of a
 * world that is gone back to the graphics card. Shared, so it is never disposed with a scene.
 */
const FIRST = (() => {
  const shape = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(9), 3)).setAttribute('uv', new BufferAttribute(new Float32Array(6), 2));
  const map = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1), first = new Mesh(shape, new MeshBasicMaterial({ map }));
  map.needsUpdate = true;
  first.castShadow = true;
  first.frustumCulled = false;
  return first;
})();

export interface FrameStats { fps: number; worst: number; cpu: number; calls: number; triangles: number; ratio: number; geometries: number; textures: number }

export class Stage {
  readonly renderer: WebGLRenderer;
  readonly rig: Rig;
  scene = new Scene();
  table: Table | null = null;
  world: World | null = null;
  worldScene: WorldScene | null = null;
  tier: Tier;
  reducedMotion = false;
  /** Called with each drawn frame, after the camera has moved. */
  onFrame: ((dt: number) => void) | null = null;
  onLost: ((lost: boolean) => void) | null = null;
  /** Set to hold the picture still, e.g. while the page is hidden. */
  paused = false;
  #follow = new Group();
  #until = 0;
  #asked = false;
  #last = 0;
  #time = 0;
  #size = { w: 0, h: 0 };
  #ratio = 1;
  /** The last frame asked for this one at once, so the time between them says how fast we are. */
  #steady = false;
  #slow = 0;
  #easy = 0;
  #frames: number[] = [];
  #cpu = 0;
  /** Milliseconds between the last two frames drawn one straight after the other. */
  #gap = 0;
  #loading = 0;
  /** Worlds being built just now. */
  #building = 0;
  #layout = new Layout(10, 10);

  constructor(readonly canvas: HTMLCanvasElement, tier: Tier = guessTier()) {
    this.tier = tier;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.info.autoReset = false;
    // Asking the driver whether a shader is sound makes everything wait for it.
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.rig = new Rig(this.#layout);
    this.#ratio = Math.min(devicePixelRatio || 1, TIERS[tier].most);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.onLost?.(true); });
    canvas.addEventListener('webglcontextrestored', () => { this.onLost?.(false); this.shade(); this.wake(1); });
  }

  /** Builds a world round a board. The old one stays on screen until the new one is ready. */
  async enter(world: World, rules: Ruleset): Promise<boolean> {
    const turn = ++this.#loading, layout = new Layout(rules.rows, rules.cols), scene = new Scene(), follow = new Group();
    scene.add(follow);
    this.#building++;
    try {
      const made = await world.create({
        renderer: this.renderer, scene, rig: follow, camera: this.rig, layout, rules, tier: this.tier, shadowSize: TIERS[this.tier].shadow,
        reducedMotion: this.reducedMotion, wake: (s) => this.wake(s), reshade: () => this.shade(),
      });
      const table = turn === this.#loading ? new Table(scene, made, layout, rules) : null;
      if (table) {
        // Shaders are linked while the old world is still up, so the new one appears at once and whole.
        const r = this.renderer, was = r.toneMapping;
        r.toneMapping = world.tone === 'none' ? NoToneMapping : ACESFilmicToneMapping;
        const ready = r.compileAsync(scene, this.rig.camera).catch(() => {});
        r.toneMapping = was;
        await ready;
      }
      if (!table || turn !== this.#loading) { if (table) table.dispose(); else made.dispose(); disposeTree(scene); return false; }
      this.leave();
      scene.add(FIRST);
      // Shadows are drawn in the order things were added.
      scene.children.unshift(scene.children.pop()!);
      this.world = world;
      this.worldScene = made;
      this.scene = scene;
      this.#follow = follow;
      this.#layout = this.rig.layout = layout;
      this.rig.limits = { ...DEFAULT_LIMITS, ...world.camera };
      this.rig.roomView = false;
      this.renderer.toneMapping = world.tone === 'none' ? NoToneMapping : ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = world.exposure ?? 1.15;
      scene.background ??= new Color(world.skin.page);
      // A backdrop is stretched over the screen, never seen at a slant: anything finer is wasted on every pixel.
      if (scene.background instanceof Texture && !(scene.background as { isCubeTexture?: boolean }).isCubeTexture) { const b = scene.background; b.anisotropy = 1; b.generateMipmaps = false; b.minFilter = LinearFilter; b.needsUpdate = true; }
      this.table = table;
      this.shade();
      this.wake(0.5);
      return true;
    } finally { this.#building--; }
  }

  leave(): void {
    FIRST.removeFromParent();
    this.table?.dispose();
    this.table = null;
    if (this.world) { this.scene.environment?.dispose(); if (this.scene.background instanceof Texture) this.scene.background.dispose(); disposeTree(this.scene); }
    this.worldScene = null;
    this.world = null;
  }

  setBoard(rules: Ruleset): void {
    this.#layout = this.rig.layout = new Layout(rules.rows, rules.cols);
    this.table?.setBoard(this.#layout, rules);
    this.shade();
    this.wake();
  }

  get layout(): Layout { return this.#layout; }

  resize(w: number, h: number, insets?: Insets): void {
    this.#size = { w, h };
    this.rig.resize(w, h, insets);
    this.renderer.setPixelRatio(this.#ratio);
    this.renderer.setSize(w, h, false);
    this.wake();
  }

  shade(): void { this.renderer.shadowMap.needsUpdate = true; this.wake(); }

  /** Asks for a frame, or for frames over the next so many seconds. */
  wake(seconds = 0): void {
    this.#until = Math.max(this.#until, performance.now() + seconds * 1000);
    if (this.#asked) return;
    this.#asked = true;
    // While another world is being built, a slow machine draws the old one less often, or the building never gets a turn.
    if (this.#building && this.#gap > 40) setTimeout(() => requestAnimationFrame(this.#frame), Math.min(1000, this.#gap * 3)); else requestAnimationFrame(this.#frame);
  }

  #frame = (now: number): void => {
    this.#asked = false;
    if (this.paused || !this.#size.w) return;
    // After a rest the first frame has no past; a stalled one must not skip an animation.
    const gap = now - this.#last, resumed = gap > 250, dt = resumed ? 1 / 60 : Math.min(0.1, Math.max(0, gap / 1000));
    this.#last = now;
    if (this.#steady && !this.#building) this.#gap = gap;
    this.#time += dt;
    const began = performance.now();
    let more = this.rig.update(dt);
    const { table, worldScene } = this;
    if (table?.update(dt)) more = true;
    if (table?.stale) { table.stale = false; this.renderer.shadowMap.needsUpdate = true; }
    if (this.world?.light === 'viewer') {
      const theta = this.rig.pose.theta;
      if (this.#follow.rotation.y !== theta) {
        this.#follow.rotation.y = theta;
        this.scene.environmentRotation.y = theta;
        this.renderer.shadowMap.needsUpdate = true;
      }
    }
    if (worldScene?.update?.(dt, this.#time)) more = true;
    this.onFrame?.(dt);
    // A new size clears the canvas, so it is taken just before drawing, never after.
    if (this.#steady && !resumed) this.#govern(gap);
    this.renderer.info.reset();
    this.renderer.render(this.scene, this.rig.camera);
    this.#cpu += (performance.now() - began - this.#cpu) * 0.1;
    this.#steady = more || now < this.#until;
    if (this.#steady) this.wake();
  };

  /** Lowers the resolution when frames come late, and carefully raises it again. */
  #govern(gap: number): void {
    this.#frames.push(gap);
    if (this.#frames.length > 120) this.#frames.shift();
    const { most, least } = TIERS[this.tier], top = Math.min(devicePixelRatio || 1, most);
    this.#slow = gap > 22 ? this.#slow + 1 : Math.max(0, this.#slow - 2);
    this.#easy = gap < 18 ? this.#easy + gap : 0;
    let next = this.#ratio;
    if (this.#slow > 24) next = Math.max(Math.min(least, top), this.#ratio * 0.85);
    else if (this.#easy > 8000) next = Math.min(top, this.#ratio * 1.1);
    if (next !== this.#ratio) {
      this.#ratio = next;
      this.renderer.setPixelRatio(next);
      this.renderer.setSize(this.#size.w, this.#size.h, false);
    }
    if (this.#slow > 24) this.#slow = 0;
    if (this.#easy > 8000) this.#easy = 0;
  }

  /** Compiles every shader in the scene up front, so the first move doesn't stutter. */
  async warm(): Promise<void> { await this.renderer.compileAsync(this.scene, this.rig.camera).catch(() => {}); }

  get stats(): FrameStats {
    const f = [...this.#frames].sort((a, b) => a - b), mean = f.reduce((a, b) => a + b, 0) / (f.length || 1), { render, memory } = this.renderer.info;
    return {
      fps: mean ? 1000 / mean : 0, worst: f[Math.floor(f.length * 0.99)] ?? 0, cpu: this.#cpu, calls: render.calls, triangles: render.triangles,
      ratio: this.#ratio, geometries: memory.geometries, textures: memory.textures,
    };
  }
}

export function guessTier(): Tier {
  const touch = matchMedia('(pointer: coarse)').matches, cores = navigator.hardwareConcurrency || 4, memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
  if (memory <= 3 || cores <= 3) return 'low';
  return touch || memory <= 4 ? 'mid' : 'high';
}
