/**
 * Repaints what the camera sees, stroke by stroke, eight times a second, and holds the
 * picture in between: true stop-motion. While the player turns the board it paints
 * twelve times a second, all at once; at rest one painting is spread over several
 * frames, so no single frame carries it all.
 */
import {
  AddEquation, CustomBlending, DepthTexture, HalfFloatType, InstancedBufferGeometry, LinearFilter, Matrix4, Mesh, NearestFilter, NoBlending, NoColorSpace,
  OneFactor, OneMinusSrcAlphaFactor, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, UnsignedByteType, UnsignedIntType, Vector2, Vector3, Vector4,
  WebGLRenderTarget, type IUniform, type PerspectiveCamera, type Texture, type WebGLRenderer,
} from 'three';
import { Q } from '../../scene/layout';
import type { Tier } from '../../scene/world';
import { BLUR, BRIGHT, COPY, DEVELOP, ECHO, FINISH, FLOW, OIL, SCREEN, SKY, STROKE_FRAGMENT, STROKE_VERTEX } from './glsl';
import type { Look, Rgb } from './looks';

/** The layer of the camera that sees only the finished painting. */
export const SHOWN = 5;
const REST_MS = 1000 / 8, MOVING_MS = 1000 / 12, ECHO_HALF_LIFE = 0.6, STEPS = 4;

interface Layer {
  spacing: number; stroke: [number, number]; where: [number, number]; keep: [strength: number, chance: number];
  tolerance: number; jitter: number; diagonal: number; accent: number; boil: number; bend: number; wander: number; alpha: number; bends: number;
  knife?: boolean; board?: boolean;
}
/** In pixels of a picture 900 high: three layers for the world, two finer ones for the board and pieces. */
const LAYERS: readonly Layer[] = [
  { spacing: 52, stroke: [240, 72], where: [-1, 0.5], keep: [-1, 1], tolerance: 0.6, jitter: 0.2, diagonal: 0.6, accent: 0.16, boil: 0.08, bend: 0.35, wander: 0.9, alpha: 0.82, bends: 8, knife: true },
  { spacing: 30, stroke: [110, 34], where: [-1, 0.5], keep: [-1, 0.85], tolerance: 0.45, jitter: 0.16, diagonal: 0.45, accent: 0.1, boil: 0.12, bend: 0.35, wander: 0.9, alpha: 0.82, bends: 8, knife: true },
  { spacing: 26, stroke: [64, 16], where: [-1, 0.55], keep: [0.35, 0.45], tolerance: 0.3, jitter: 0.1, diagonal: 0.3, accent: 0.04, boil: 0.2, bend: 0.25, wander: 0.5, alpha: 0.85, bends: 4 },
  { spacing: 10, stroke: [36, 12], where: [0.4, 2], keep: [-1, 1], tolerance: 0.17, jitter: 0.12, diagonal: 0.12, accent: 0.03, boil: 0.3, bend: 0.25, wander: 0.45, alpha: 0.9, bends: 2, board: true },
  { spacing: 6, stroke: [17, 6], where: [0.4, 2], keep: [0.12, 0.9], tolerance: 0.11, jitter: 0.08, diagonal: 0, accent: 0.01, boil: 0.35, bend: 0.15, wander: 0.35, alpha: 0.9, bends: 1, board: true },
];
/** Pixels per CSS pixel, and the footage's share of the canvas. */
const FINE: Record<Tier, { most: number; share: number }> = { low: { most: 1, share: 0.55 }, mid: { most: 1.25, share: 0.62 }, high: { most: 1.5, share: 0.72 } };
const LEAST = 0.7;
/** A square must be this many pixels wide on the canvas, and in the footage, or a big board loses its checks; under FULL its strokes shrink with it. */
const SQUARE = 14, SHOT = 11, FULL = 42;

type Pass = 'sky' | 'develop' | 'flow' | 'oil' | 'echo' | 'bright' | 'blur' | 'copy' | 'finish';
const v3 = (c: Rgb) => new Vector3(...c);

export class Painter {
  /** A full-screen sheet with the last finished painting on it. Lives on the SHOWN layer. */
  readonly sheet: Mesh<PlaneGeometry, ShaderMaterial>;
  #r: WebGLRenderer;
  #tier: Tier;
  #still: boolean;
  #screen = new Mesh(new PlaneGeometry(2, 2));
  #easel = new Scene();
  #flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  #strokes = LAYERS.map(() => new Scene());
  #footage: WebGLRenderTarget; #sky: WebGLRenderTarget; #view: WebGLRenderTarget; #flow: WebGLRenderTarget; #oil: WebGLRenderTarget;
  #glowA: WebGLRenderTarget; #glowB: WebGLRenderTarget; #canvas: WebGLRenderTarget; #back: WebGLRenderTarget; #front: WebGLRenderTarget;
  #echoA: WebGLRenderTarget; #echoB: WebGLRenderTarget;
  #size = { value: new Vector2(1, 1) }; #texel = { value: new Vector2() }; #lens = { value: new Vector2(1, 0) };
  #seed = { value: 7 }; #scale = { value: 1 }; #unproject = { value: new Matrix4() }; #eye = { value: new Vector3() }; #drift = { value: 0 };
  #echo: IUniform<Texture | null>; #keep = { value: 0 }; #last: IUniform<Texture | null>;
  #blurFrom: IUniform<Texture | null>; #blurGo = { value: new Vector2() };
  #mat: Record<Pass, ShaderMaterial>;
  #brush: { layer: Layer; mesh: Mesh<InstancedBufferGeometry, ShaderMaterial> }[] = [];
  #step = 0;
  #begun = -1e9;
  #finished = -1e9;
  #box = new Vector4(0, 0, 1, 1);
  #ratio: number;
  #slow = 0; #easy = 0;
  /** Where even the coarsest picture comes late, the paintings themselves come slower: 1 to 2. */
  #pace = 1;
  #css = new Vector2();
  #square = 30; #share = 0;
  #shot = new Matrix4();

  constructor(r: WebGLRenderer, look: Look, tier: Tier, still: boolean) {
    this.#r = r; this.#tier = tier; this.#still = still;
    this.#ratio = Math.min(devicePixelRatio || 1, FINE[tier].most);
    const plate = (opts = {}) => {
      const t = new WebGLRenderTarget(4, 4, { minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, type: UnsignedByteType, ...opts });
      t.texture.colorSpace = NoColorSpace;
      return t;
    };
    this.#footage = plate({ depthBuffer: true, type: HalfFloatType });
    this.#footage.depthTexture = new DepthTexture(4, 4, UnsignedIntType);
    this.#footage.depthTexture.minFilter = this.#footage.depthTexture.magFilter = NearestFilter;
    [this.#sky, this.#view, this.#flow, this.#oil, this.#glowA, this.#glowB, this.#canvas, this.#back, this.#front, this.#echoA, this.#echoB] = Array.from({ length: 11 }, () => plate()) as [WebGLRenderTarget, WebGLRenderTarget, WebGLRenderTarget, WebGLRenderTarget, WebGLRenderTarget, WebGLRenderTarget, WebGLRenderTarget, WebGLRenderTarget, WebGLRenderTarget, WebGLRenderTarget, WebGLRenderTarget];
    const tex = (t: WebGLRenderTarget): IUniform<Texture | null> => ({ value: t.texture });
    const view = tex(this.#view), flow = tex(this.#flow), oil = tex(this.#oil), depth: IUniform<Texture | null> = { value: this.#footage.depthTexture };
    const field = { value: look.field.map(v3) }, seed = this.#seed, size = this.#size, texel = this.#texel, lens = this.#lens, scale = this.#scale;
    const pass = (fragmentShader: string, uniforms: Record<string, IUniform>) => new ShaderMaterial({ vertexShader: SCREEN, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: NoBlending });
    this.#echo = tex(this.#echoA); this.#last = tex(this.#echoA); this.#blurFrom = tex(this.#glowA);
    this.#mat = {
      sky: pass(SKY, {
        field, blot: { value: v3(look.blot) }, blot2: { value: v3(look.blot2) }, dawn: { value: v3(look.dawn) }, dawnLevel: { value: look.dawnLevel }, bias: { value: look.bias },
        unproject: this.#unproject, eye: this.#eye, drift: this.#drift,
      }),
      develop: pass(DEVELOP, { footage: tex(this.#footage), sky: tex(this.#sky), toneMappingExposure: { value: 1.15 } }),
      flow: pass(FLOW, { view, texel, seed }),
      oil: pass(OIL, { view, flow, depth, lens, field, texel, seed, echo: this.#echo, gamma: { value: look.gamma }, edge: { value: look.edge }, lift: { value: v3(look.lift) }, shade: { value: v3(look.shade) }, sun: { value: v3(look.sun) } }),
      echo: pass(ECHO, { last: this.#last, view, depth, texel, keep: this.#keep, unproject: this.#unproject }),
      bright: pass(BRIGHT, { source: oil }),
      blur: pass(BLUR, { source: this.#blurFrom, go: this.#blurGo }),
      copy: pass(COPY, { source: oil }),
      finish: pass(FINISH, { canvas: tex(this.#canvas), oil, flow, view, depth, lens, size, seed, scale, glow: tex(this.#glowA), glowLevel: { value: look.glow }, vignette: { value: v3(look.vignette) } }),
    };
    this.#screen.frustumCulled = false;
    this.#easel.add(this.#screen);
    const accents = { value: look.accents.map(v3) };
    LAYERS.forEach((layer, i) => {
      const quad = new PlaneGeometry(2, 2, layer.bends, 1), geometry = new InstancedBufferGeometry();
      geometry.setIndex(quad.index);
      geometry.setAttribute('position', quad.attributes['position']!);
      const value = (x: unknown) => ({ value: x });
      const material = new ShaderMaterial({
        vertexShader: STROKE_VERTEX, fragmentShader: STROKE_FRAGMENT, depthTest: false, depthWrite: false, transparent: true,
        blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
        uniforms: {
          oil, flow, view, size, seed, scale: value(1), accents, origin: value(new Vector2()), columns: value(1), spacing: value(1), layer: value(i + 1),
          stroke: value(new Vector2(...layer.stroke)), where: value(new Vector2(...layer.where)), keep: value(new Vector3(...layer.keep, 0)),
          tolerance: value(layer.tolerance), jitter: value(layer.jitter), diagonal: value(layer.diagonal), accent: value(layer.accent), boil: value(still ? 0 : layer.boil),
          bend: value(layer.bend), wander: value(layer.wander), alpha: value(layer.alpha), knife: value(layer.knife ? 1 : 0), stay: value(layer.board ? 0 : 1),
        },
      });
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      this.#strokes[i]!.add(mesh);
      this.#brush.push({ layer, mesh });
    });
    this.sheet = new Mesh(new PlaneGeometry(2, 2), pass(COPY, { source: tex(this.#front) }));
    this.sheet.frustumCulled = false;
    this.sheet.layers.set(SHOWN);
  }

  /** What the scene is filmed on. */
  get film(): WebGLRenderTarget { return this.#footage; }

  /** Strokes laid in one painting, before the ones that fall outside their place. */
  get count(): number { return this.#brush.reduce((n, b) => n + b.mesh.geometry.instanceCount, 0); }

  /** True when the next painting should begin. */
  due(now: number, moving: boolean): boolean {
    return this.#step === 0 && now - this.#begun >= (moving || this.#still ? MOVING_MS : REST_MS) * this.#pace - 6;
  }
  get painting(): boolean { return this.#step > 0; }
  get blank(): boolean { return this.#finished < 0; }
  /** Milliseconds until the next painting at rest. */
  rest(now: number): number { return Math.max(1, this.#begun + REST_MS * this.#pace - now); }

  /** Sets up a painting: shoots the footage. `corners` bound the board and everything on it. */
  begin(scene: Scene, camera: PerspectiveCamera, corners: readonly Vector3[], now: number, time: number): void {
    // How wide a square is in the middle of the board, in CSS pixels.
    this.#r.getSize(this.#css);
    this.#square = (this.#css.y * camera.projectionMatrix.elements[5]! * Q) / 2 / Math.max(1, camera.position.length());
    this.#fit();
    // Echoes live on the picture plane, so they are dropped when the view itself moves.
    const held = this.#shot.equals(camera.matrixWorld);
    this.#shot.copy(camera.matrixWorld);
    this.#keep.value = held && this.#begun > 0 ? 0.5 ** (Math.min(0.5, (now - this.#begun) / 1000) / ECHO_HALF_LIFE) : 0;
    this.#begun = now;
    this.#seed.value = this.#still ? 7 : Math.floor(now / 80) % 997;
    this.#drift.value = this.#still ? 0 : time * 0.012;
    this.#unproject.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    this.#eye.value.setFromMatrixPosition(camera.matrixWorld);
    this.#lens.value.set(1 / camera.near, (camera.far - camera.near) / (camera.near * camera.far));
    this.#frame(corners, camera);
    const r = this.#r, alpha = r.getClearAlpha();
    this.#pass('sky', this.#sky);
    r.setRenderTarget(this.#footage);
    r.setClearAlpha(0);
    r.clear();
    r.render(scene, camera);
    r.setClearAlpha(alpha);
    r.setRenderTarget(null);
    this.#step = 1;
  }

  /** One part of the work. True when the painting is finished and on show. */
  carryOn(): boolean {
    const n = this.#step;
    if (n === 1) {
      this.#pass('develop', this.#view);
      this.#pass('flow', this.#flow);
      this.#echo.value = this.#echoA.texture;
      this.#pass('oil', this.#oil);
    } else if (n === 2) {
      this.#last.value = this.#echoA.texture;
      this.#pass('echo', this.#echoB);
      [this.#echoA, this.#echoB] = [this.#echoB, this.#echoA];
      this.#pass('bright', this.#glowA);
      this.#blurFrom.value = this.#glowA.texture; this.#blurGo.value.set(1 / this.#glowA.width, 0); this.#pass('blur', this.#glowB);
      this.#blurFrom.value = this.#glowB.texture; this.#blurGo.value.set(0, 1 / this.#glowA.height); this.#pass('blur', this.#glowA);
      this.#pass('copy', this.#canvas);
      this.#lay(0, 3);
    } else if (n === 3) this.#lay(3, 5);
    else {
      this.#back.setSize(this.#canvas.width, this.#canvas.height);
      this.#pass('finish', this.#back);
      [this.#front, this.#back] = [this.#back, this.#front];
      this.sheet.material.uniforms['source']!.value = this.#front.texture;
      this.#finished = this.#begun;
    }
    this.#r.setRenderTarget(null);
    this.#step = n === STEPS ? 0 : n + 1;
    return this.#step === 0;
  }

  finish(): void { while (this.#step) this.carryOn(); }

  /** `gap` is from one frame to the next that followed at once. Paints more coarsely when frames come late, and finer again when there is time. */
  judge(gap: number): void {
    if (this.#still || gap > 400) return;
    this.#slow = gap > 34 ? this.#slow + 1 : Math.max(0, this.#slow - 0.5);
    this.#easy = gap < 20 ? this.#easy + gap : 0;
    if (this.#slow > 14) {
      if (this.#ratio > LEAST) this.#ratio = Math.max(LEAST, this.#ratio - 0.15); else this.#pace = Math.min(2, this.#pace + 0.25);
      this.#slow = 0;
    } else if (this.#easy > 6000) {
      if (this.#pace > 1) this.#pace = Math.max(1, this.#pace - 0.25); else this.#ratio = Math.min(devicePixelRatio || 1, FINE[this.#tier].most, this.#ratio + 0.1);
      this.#easy = 0;
    }
  }

  #lay(from: number, to: number): void {
    const r = this.#r, auto = r.autoClear;
    r.setRenderTarget(this.#canvas);
    r.autoClear = false;
    for (let i = from; i < to; i++) r.render(this.#strokes[i]!, this.#flat);
    r.autoClear = auto;
  }

  #pass(name: Pass, to: WebGLRenderTarget): void {
    this.#screen.material = this.#mat[name];
    this.#r.setRenderTarget(to);
    this.#r.render(this.#easel, this.#flat);
  }

  #fit(): void {
    // In steps, so that a slow zoom does not make new plates for every picture.
    const step = (x: number) => Math.min(1, Math.ceil(x * 5) / 5), ratio = Math.max(this.#ratio, step(SQUARE / this.#square)), share = Math.max(FINE[this.#tier].share, step(SHOT / (this.#square * ratio)));
    const w = Math.max(2, Math.round(this.#css.x * ratio)), h = Math.max(2, Math.round(this.#css.y * ratio));
    if (this.#size.value.x === w && this.#size.value.y === h && this.#share === share) return;
    this.#share = share;
    this.#size.value.set(w, h);
    this.#scale.value = Math.max(0.6, Math.min(w, h) / 900);
    const pw = Math.max(2, Math.round(w * share)), ph = Math.max(2, Math.round(h * share));
    const cut = (t: WebGLRenderTarget, k: number) => t.setSize(Math.max(2, Math.round(pw * k)), Math.max(2, Math.round(ph * k)));
    for (const t of [this.#footage, this.#view, this.#oil]) t.setSize(pw, ph);
    cut(this.#sky, 0.4); cut(this.#flow, 0.5); cut(this.#echoA, 0.5); cut(this.#echoB, 0.5); cut(this.#glowA, 0.35); cut(this.#glowB, 0.35);
    // The two that are shown keep their size, and their picture, until the next one is finished.
    this.#canvas.setSize(w, h);
    this.#texel.value.set(1 / pw, 1 / ph);
  }

  /** Each layer's grid of strokes covers only the part of the picture it has work in. */
  #frame(corners: readonly Vector3[], camera: PerspectiveCamera): void {
    const box = this.#box.set(1, 1, 0, 0), { x: w, y: h } = this.#size.value;
    for (const c of corners) {
      corner.copy(c).applyMatrix4(camera.matrixWorldInverse);
      if (corner.z > -camera.near) { box.set(0, 0, 1, 1); break; }
      corner.applyMatrix4(camera.projectionMatrix);
      const x = Math.min(1, Math.max(0, (corner.x + 1) / 2)), y = Math.min(1, Math.max(0, (corner.y + 1) / 2));
      box.set(Math.min(box.x, x), Math.min(box.y, y), Math.max(box.z, x), Math.max(box.w, y));
    }
    const scale = this.#scale.value, fine = scale * Math.max(0.4, Math.min(1, (this.#square * h) / this.#css.y / (FULL * scale)));
    for (const { layer, mesh } of this.#brush) {
      // Closer together too, but not by as much: there is only so much time.
      const s = layer.spacing * (layer.board ? Math.sqrt(fine * scale) : scale), [x0, y0, x1, y1] = layer.board ? [box.x, box.y, box.z, box.w] : [0, 0, 1, 1];
      const c0 = Math.floor((x0 * w) / s) - 1, r0 = Math.floor((y0 * h) / s) - 1, columns = Math.max(1, Math.ceil((x1 * w) / s) + 1 - c0), rows = Math.max(1, Math.ceil((y1 * h) / s) + 1 - r0);
      const u = mesh.material.uniforms;
      (u['origin']!.value as Vector2).set(c0, r0);
      u['columns']!.value = columns; u['spacing']!.value = s; u['scale']!.value = layer.board ? fine : scale;
      mesh.geometry.instanceCount = columns * rows;
    }
  }

  dispose(): void {
    this.#footage.depthTexture?.dispose();
    for (const t of [this.#footage, this.#sky, this.#view, this.#flow, this.#oil, this.#glowA, this.#glowB, this.#canvas, this.#back, this.#front, this.#echoA, this.#echoB]) t.dispose();
    for (const m of Object.values(this.#mat)) m.dispose();
    for (const b of this.#brush) { b.mesh.geometry.dispose(); b.mesh.material.dispose(); }
    this.#screen.geometry.dispose();
  }
}

const corner = new Vector3();
