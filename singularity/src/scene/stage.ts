/**
 * The one canvas, the one renderer and the one clock. Draws a frame only when
 * something asked for it, redraws shadows only when something that casts one moved,
 * and gives up resolution before it gives up smoothness.
 */
import {
  ACESFilmicToneMapping, BufferAttribute, BufferGeometry, Color, CustomToneMapping, DataTexture, Group, LinearFilter, type Material, Mesh, MeshBasicMaterial, NoToneMapping, type Object3D, PCFShadowMap, Scene, ShaderChunk, Texture, WebGLRenderer,
} from 'three';
import type { Ruleset } from '../core/types';
import { disposeTree } from './kit';
import { Layout } from './layout';
import { DEFAULT_LIMITS, Rig, type Insets } from './rig';
import { Table } from './table';
import { OWN_WOODS, type Woods } from './woods';
import type { Tier, World, WorldScene } from './world';

const TIERS: Record<Tier, { most: number; least: number; shadow: number; slant: number }> = {
  low: { most: 1.25, least: 0.75, shadow: 1024, slant: 2 },
  mid: { most: 1.75, least: 1, shadow: 2048, slant: 4 },
  high: { most: 2, least: 1, shadow: 2048, slant: 8 },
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

/**
 * Solid things are drawn from the smallest to the widest and from near to far, so a floor is not painted
 * where a table will cover it. Three goes by material instead, which saves it work but costs every hidden
 * pixel. Whatever leaves no depth behind, a backdrop, still comes first.
 */
const rank = (o: Object3D, m: Material): number => {
  if (!m.depthTest || !m.depthWrite) return -1;
  const mesh = o as Mesh & { boundingSphere?: { radius: number } | null }, r = (mesh.boundingSphere ?? mesh.geometry?.boundingSphere)?.radius ?? 0;
  return r > 30 ? 2 : r > 14 ? 1 : 0;
};
type Item = { groupOrder: number; renderOrder: number; z: number; id: number; object: Object3D; material: Material };
const nearFirst = (a: Item, b: Item): number => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || rank(a.object, a.material) - rank(b.object, b.material)
  || (rank(a.object, a.material) < 0 ? a.material.id - b.material.id : 0) || a.z - b.z || a.id - b.id;

/** Sharpness at a slant is paid for in every pixel: no more of it than the tier affords. */
function capSlant(root: Object3D, most: number): void {
  const cap = (t: unknown): void => { if (t instanceof Texture && t.anisotropy > most) t.anisotropy = most; };
  root.traverse((o) => {
    for (const m of [(o as Mesh).material ?? []].flat()) {
      Object.values(m).forEach(cap);
      Object.values((m as { uniforms?: Record<string, { value: unknown }> }).uniforms ?? {}).forEach((u) => cap(u?.value));
    }
  });
}

export interface FrameStats { fps: number; worst: number; cpu: number; calls: number; triangles: number; ratio: number; geometries: number; textures: number }

// Film with its colours held back: lamplight on orange tiles would otherwise glow like neon.
ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
  'vec3 CustomToneMapping( vec3 color ) { vec3 c = ACESFilmicToneMapping( color ); return mix( dot( c, vec3( .2126, .7152, .0722 ) ) * vec3( 1.08, 1., .74 ), c, .74 ); }');
const TONES = { film: ACESFilmicToneMapping, soft: CustomToneMapping, none: NoToneMapping } as const;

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
  /** The picture on screen is a still one, at full resolution. */
  #sharp = false;
  #still: ReturnType<typeof setTimeout> | undefined;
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
  woods: Woods = OWN_WOODS;

  constructor(readonly canvas: HTMLCanvasElement, tier: Tier = guessTier()) {
    this.tier = tier;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.info.autoReset = false;
    this.renderer.setOpaqueSort(nearFirst as unknown as Parameters<WebGLRenderer['setOpaqueSort']>[0]);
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
        reducedMotion: this.reducedMotion, woods: () => this.woods, wake: (s) => this.wake(s), reshade: () => this.shade(),
      });
      const table = turn === this.#loading ? new Table(scene, made, layout, rules) : null;
      if (table) {
        capSlant(scene, TIERS[this.tier].slant);
        // Shaders are linked while the old world is still up, so the new one appears at once and whole.
        const r = this.renderer, was = r.toneMapping;
        r.toneMapping = TONES[world.tone ?? 'film'];
        const ready = this.#link(scene, made);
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
      this.renderer.toneMapping = TONES[world.tone ?? 'film'];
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
    const other = this.#size.w !== w || this.#size.h !== h;
    this.#size = { w, h };
    this.rig.resize(w, h, insets);
    // Setting a canvas's size clears it, so not for a bar that comes or goes.
    if (other) { this.#sharp = false; this.#fitCanvas(this.#ratio); }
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
    // After a rest the first frame has no past. A stalled one must not skip an animation, but where all are slow, time still passes.
    const gap = now - this.#last, dt = this.#steady ? Math.min(this.#gap > 100 ? 0.25 : 0.1, Math.max(0, gap / 1000)) : 1 / 60;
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
    if (this.#steady) this.#govern(gap);
    if (this.#sharp) { this.#sharp = false; this.#fitCanvas(this.#ratio); }
    this.#draw();
    this.#cpu += (performance.now() - began - this.#cpu) * 0.1;
    this.#steady = more || now < this.#until;
    if (this.#steady) this.wake(); else this.#sharpen();
  };

  /** Resolution given up for the sake of motion comes back as soon as nothing moves: one more frame, at its best. */
  #sharpen(): void {
    clearTimeout(this.#still);
    if (this.#sharp || this.#ratio >= this.#top) return;
    this.#still = setTimeout(() => {
      if (this.#asked || this.paused || this.#building || !this.worldScene) return;
      this.#sharp = true;
      this.#fitCanvas(this.#top);
      this.#draw();
    }, 180);
  }
  get #top(): number { return Math.min(devicePixelRatio || 1, TIERS[this.tier].most); }
  #fitCanvas(ratio: number): void { this.renderer.setPixelRatio(ratio); this.renderer.setSize(this.#size.w, this.#size.h, false); }
  #draw(): void { this.renderer.info.reset(); this.renderer.render(this.scene, this.rig.camera); }

  /** Lowers the resolution when frames come late, and carefully raises it again. */
  #govern(gap: number): void {
    this.#frames.push(gap);
    if (this.#frames.length > 120) this.#frames.shift();
    const { least } = TIERS[this.tier], top = this.#top, low = Math.min(top, gap > 50 ? 0.6 : least);
    this.#slow = gap > 22 ? this.#slow + 1 : Math.max(0, this.#slow - 2);
    this.#easy = gap < 18 ? this.#easy + gap : 0;
    let next = this.#ratio;
    if (this.#slow > 24) next = Math.min(this.#ratio, Math.max(low, this.#ratio * 0.85));
    else if (this.#easy > 8000) next = Math.min(top, this.#ratio * 1.1);
    if (next !== this.#ratio) {
      this.#ratio = next;
      this.#fitCanvas(next);
    }
    if (this.#slow > 24) this.#slow = 0;
    if (this.#easy > 8000) this.#easy = 0;
  }

  /** Compiles every shader in the scene up front, so the first move doesn't stutter. */
  async warm(): Promise<void> { await this.#link(this.scene, this.worldScene); }
  #link(scene: Scene, world: WorldScene | null): Promise<unknown> {
    const r = this.renderer;
    const ready = [...new Set(world?.onto ?? [null])].map((to) => { r.setRenderTarget(to); return r.compileAsync(scene, this.rig.camera).catch(() => {}); });
    r.setRenderTarget(null);
    return Promise.all(ready);
  }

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
