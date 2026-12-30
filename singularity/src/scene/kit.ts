/** Shared raw material for worlds: painted textures, studio reflections, lights, lifetimes. */
import {
  BackSide, BoxGeometry, CanvasTexture, Color, DirectionalLight, DoubleSide, Group, HemisphereLight, Mesh, MeshBasicMaterial,
  PlaneGeometry, PMREMGenerator, RepeatWrapping, Scene, SRGBColorSpace, NoColorSpace, AmbientLight,
  type ColorRepresentation, type Object3D, type Texture, type WebGLRenderer,
type WebGLRenderTarget,
} from 'three';
import type { Layout } from './layout';

/** Collects things to dispose of together. */
export class Bin {
  #items: { dispose(): void }[] = [];
  add<T extends { dispose(): void }>(item: T): T { this.#items.push(item); return item; }
  /** Everything under an object: geometries, materials and their textures. */
  tree<T extends Object3D>(root: T): T { this.#items.push({ dispose: () => disposeTree(root) }); return root; }
  dispose(): void { for (const i of this.#items.splice(0)) i.dispose(); }
}

export function disposeTree(root: Object3D): void {
  root.traverse((o) => {
    const m = o as Mesh & { isInstancedMesh?: boolean; isLight?: boolean; dispose?: () => void };
    m.geometry?.dispose();
    for (const mat of m.material ? [m.material].flat() : []) {
      for (const value of Object.values(mat)) if ((value as Texture | null)?.isTexture) (value as Texture).dispose();
      mat.dispose();
    }
    // A light keeps its shadow map.
    if (m.isInstancedMesh || m.isLight) m.dispose?.();
  });
}

/** The same numbers every time, so a world looks the same on every visit. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hash = (text: string): number => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
};

export type Paint = (g: CanvasRenderingContext2D, w: number, h: number) => void;

export function painted(w: number, h: number, paint: Paint, opts: { data?: boolean; repeat?: boolean; anisotropy?: number } = {}): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  paint(canvas.getContext('2d')!, w, h);
  const t = new CanvasTexture(canvas);
  t.colorSpace = opts.data ? NoColorSpace : SRGBColorSpace;
  t.anisotropy = opts.anisotropy ?? 8;
  if (opts.repeat) t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

/** Fractal value noise in 0..1 that tiles; `paint` turns each value into a colour. */
export function noiseField(size: number, cells: number, octaves: number, random: () => number): Float32Array {
  const out = new Float32Array(size * size);
  let amp = 1, total = 0, n = cells;
  for (let o = 0; o < octaves; o++, n *= 2, amp *= 0.5) {
    const g = Float32Array.from({ length: n * n }, random);
    total += amp;
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * n, y0 = Math.floor(fy), ty = fy - y0, wy = ty * ty * (3 - 2 * ty), ya = (y0 % n) * n, yb = ((y0 + 1) % n) * n;
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * n, x0 = Math.floor(fx), tx = fx - x0, wx = tx * tx * (3 - 2 * tx), xa = x0 % n, xb = (x0 + 1) % n;
        const a = g[ya + xa]! + (g[ya + xb]! - g[ya + xa]!) * wx, b = g[yb + xa]! + (g[yb + xb]! - g[yb + xa]!) * wx;
        out[y * size + x]! += (a + (b - a) * wy) * amp;
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i]! /= total;
  return out;
}

/** Writes a value per pixel straight into a canvas. */
export function pixels(g: CanvasRenderingContext2D, w: number, h: number, at: (x: number, y: number, i: number) => readonly [number, number, number]): void {
  const img = g.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const [r, gr, b] = at(x, y, i);
    img.data[i * 4] = r; img.data[i * 4 + 1] = gr; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

export interface Panel {
  color: ColorRepresentation;
  level: number;
  /** Direction from the board, angles in degrees: 0 = towards the viewer, 90 = right. */
  bearing: number;
  height: number;
  /** Angular size, in units at distance 10. */
  w: number;
  h: number;
}

/** Reflections of a photographer's studio: soft boxes in a dim room. Costs nothing per frame. */
/** What was drawn into `target`; letting go of the picture lets go of the target too. */
export function pictureOf(target: WebGLRenderTarget): Texture {
  target.texture.addEventListener('dispose', () => target.dispose());
  return target.texture;
}

export function studio(renderer: WebGLRenderer, sky: ColorRepresentation, ground: ColorRepresentation, panels: readonly Panel[], blur = 0.03): Texture {
  const scene = new Scene();
  const mats = [sky, sky, sky, ground, sky, sky].map((c) => new MeshBasicMaterial({ color: c, side: BackSide }));
  scene.add(new Mesh(new BoxGeometry(24, 24, 24), mats));
  for (const p of panels) {
    const m = new Mesh(new PlaneGeometry(p.w, p.h), new MeshBasicMaterial({ color: new Color(p.color).multiplyScalar(p.level), side: DoubleSide }));
    const a = (p.bearing * Math.PI) / 180, e = (p.height * Math.PI) / 180;
    m.position.set(Math.sin(a) * Math.cos(e) * 10, Math.sin(e) * 10, Math.cos(a) * Math.cos(e) * 10);
    m.lookAt(0, 0, 0);
    scene.add(m);
  }
  const gen = new PMREMGenerator(renderer), target = gen.fromScene(scene, blur, 0.1, 50);
  gen.dispose();
  disposeTree(scene);
  return pictureOf(target);
}

export interface Lighting {
  ambient?: [ColorRepresentation, number];
  hemisphere?: [sky: ColorRepresentation, ground: ColorRepresentation, level: number];
  key: [ColorRepresentation, number];
  fill?: [ColorRepresentation, number];
  back?: [ColorRepresentation, number];
  /** Where the key stands; the fill and back have fixed places. */
  from?: [number, number, number];
  softness?: number;
}

/** Intensities are in the units the old worlds were tuned in. */
export const LEGACY = Math.PI;

/** The five shared lamps. None lines up with the grid, so every face of a cube shades differently. */
export function lamps(l: Lighting, layout: Layout, shadowSize: number): Group & { key: DirectionalLight } {
  const g = new Group();
  if (l.ambient) g.add(new AmbientLight(l.ambient[0], l.ambient[1] * LEGACY));
  if (l.hemisphere) g.add(new HemisphereLight(l.hemisphere[0], l.hemisphere[1], l.hemisphere[2] * LEGACY));
  const key = new DirectionalLight(l.key[0], l.key[1] * LEGACY);
  key.position.set(...(l.from ?? [9, 13, 5]));
  castShadows(key, layout, shadowSize, l.softness);
  g.add(key);
  for (const [spec, at] of [[l.fill, [-7, 5, 10]], [l.back, [-5, 4, -11]]] as const) {
    if (!spec) continue;
    const d = new DirectionalLight(spec[0], spec[1] * LEGACY);
    d.position.set(at[0]!, at[1]!, at[2]!);
    g.add(d);
  }
  return Object.assign(g, { key });
}

export function castShadows(light: DirectionalLight, layout: Layout, size: number, softness = 2, half = Math.max(9.5, (layout.span * Math.SQRT2) / 2 + 1.5)): void {
  light.castShadow = true;
  const cam = light.shadow.camera;
  cam.left = cam.bottom = -half; cam.right = cam.top = half;
  cam.near = 1; cam.far = light.position.length() + half + 6;
  cam.updateProjectionMatrix();
  light.shadow.mapSize.set(size, size);
  light.shadow.bias = 0;
  light.shadow.normalBias = 0.004 * (4096 / size) * (half / 9.5);
  light.shadow.radius = softness;
}
