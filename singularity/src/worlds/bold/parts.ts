/** What the four constructed looks share: marks printed on pieces, cast tiles, bars, flat shadows and one-off flashes. */
import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, PlaneGeometry, Quaternion, ShaderMaterial, Vector2, Vector3, Vector4,
  type ColorRepresentation, type DirectionalLight, type IUniform, type Fog, type Material, type MeshStandardMaterial, type Object3D, type Texture,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PIECE_NAMES, PIECE_TYPES } from '../../core/pieces';
import { parseVox } from '../../core/poses';
import type { Piece, PieceType, Player, Ruleset } from '../../core/types';
import type { Step } from '../../game/match';
import { noiseField, painted, pixels, seeded, type Bin } from '../../scene/kit';
import { CUBE, DISC, Q, type Layout } from '../../scene/layout';
import type { Tier } from '../../scene/world';

export const letterOf = (t: PieceType): string => PIECE_NAMES[t].abbr;
/** Columns are lettered from the left, rows numbered up from Light's end. */
export const squareName = (row: number, col: number, rows: number): string => `${String.fromCharCode(65 + col)}${rows - row}`;
export const fonts = (...specs: string[]): Promise<unknown> => Promise.all(specs.map((s) => document.fonts.load(s))).catch(() => []);
export const sheetSize = (tier: Tier): number => (tier === 'low' ? 1024 : 2048);

/** Coloured boxes as one geometry: crisp at any size and a single draw. */
export function paintedBoxes(list: readonly (Slab & { color: ColorRepresentation })[]): BufferGeometry {
  const g = boxes(list), c = new Color(), n = g.getAttribute('position').count / list.length, col = new Float32Array(n * list.length * 3);
  list.forEach((b, i) => { c.set(b.color); for (let k = 0; k < n; k++) c.toArray(col, (i * n + k) * 3); });
  return g.setAttribute('color', new BufferAttribute(col, 3));
}
export interface Slab { x?: number; y?: number; z?: number; w: number; h: number; d: number }
/** Boxes, each given by its middle and its size, as one geometry. */
export function boxes(list: readonly Slab[]): BufferGeometry {
  const parts = list.map((b) => new BoxGeometry(b.w, b.h, b.d).translate(b.x ?? 0, b.y ?? 0, b.z ?? 0)), g = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return g;
}

/** The grid as raised bars standing `high` above the board. */
export function bars(l: Layout, wide: number, high: number, border = wide): BufferGeometry {
  const list: Slab[] = [];
  for (let c = 0; c <= l.cols; c++) { const w = c % l.cols ? wide : border; list.push({ x: l.x(c), y: high / 2 - 0.01, w, h: high + 0.02, d: l.depth + border }); }
  for (let r = 0; r <= l.rows; r++) { const w = r % l.rows ? wide : border; list.push({ z: l.z(r), y: high / 2 - 0.0104, w: l.width + border, h: high + 0.02, d: w }); }
  return boxes(list);
}

/** One cast tile to a square, its arris just broken, with nothing where a square is missing. */
export function tiles(l: Layout, rules: Ruleset, gap: number, bevel: number, material: Material, tone: (row: number, col: number, random: () => number) => Color): InstancedMesh {
  const o = (Q - gap) / 2, i = o - bevel, pos: number[] = [], nor: number[] = [], index: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], n: number[]) => { const k = pos.length / 3; pos.push(...a, ...b, ...c, ...d); for (let j = 0; j < 4; j++) nor.push(...n); index.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  quad([-i, 0, i], [i, 0, i], [i, 0, -i], [-i, 0, -i], [0, 1, 0]);
  for (let s = 0; s < 4; s++) {
    const c = Math.round(Math.cos((s * Math.PI) / 2)), n = Math.round(Math.sin((s * Math.PI) / 2)), at = (a: number, y: number, out: number) => [a * c + out * n, y, out * c - a * n], k = Math.SQRT1_2;
    quad(at(-o, -bevel, o), at(o, -bevel, o), at(i, 0, i), at(-i, 0, i), [n * k, k, c * k]);
    quad(at(-o, -0.12, o), at(o, -0.12, o), at(o, -bevel, o), at(-o, -bevel, o), [n, 0, c]);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(index);
  const gone = new Set(rules.missing.map((s) => `${s.row},${s.col}`)), mesh = new InstancedMesh(g, material, l.rows * l.cols), m = new Matrix4(), random = seeded(5);
  let n = 0;
  for (let r = 0; r < l.rows; r++) for (let c = 0; c < l.cols; c++) {
    const color = tone(r, c, random);
    if (gone.has(`${r},${c}`)) continue;
    mesh.setMatrixAt(n, m.makeTranslation(l.x(c + 0.5), 0, l.z(r + 0.5)));
    mesh.setColorAt(n++, color);
  }
  mesh.count = n;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/** Lays a material's textures on by where things are, not by the mesh; each instance reads its own patch. */
export function byPlace<T extends MeshStandardMaterial>(m: T, perUnit: number): T {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', `
      vec3 at = position; vec2 patchAt = vec2(0.);
      #ifdef USE_INSTANCING
        at = (instanceMatrix * vec4(position, 1.)).xyz; patchAt = fract(sin(instanceMatrix[3].xz * vec2(12.9, 78.2)) * 437.5);
      #endif
      vec3 facing = abs(normal); vec2 put = (facing.y > .6 ? at.xz : facing.x > facing.z ? at.zy : at.xy) * ${perUnit.toFixed(4)} + patchAt;
      #ifdef USE_MAP
        vMapUv = put;
      #endif
      #ifdef USE_NORMALMAP
        vNormalMapUv = put;
      #endif
      #ifdef USE_ROUGHNESSMAP
        vRoughnessMapUv = put;
      #endif`);
  };
  m.customProgramCacheKey = () => `by-place-${perUnit}`;
  return m;
}

export interface Skin2 { map: Texture; normalMap: Texture }
interface Cast { seed: number; /** Darkest and lightest, sRGB 0..255. */ low: readonly [number, number, number]; high: readonly [number, number, number]; planks?: number; pores: number; relief: number; scratches?: number }

/** Concrete, cast iron, worn composite: cloudy tone, pores, and the marks of planks if it was cast against them. */
export function castSkin(bin: Bin, size: number, c: Cast): Skin2 {
  const r = seeded(c.seed), broad = noiseField(size, 3, 6, r), fine = noiseField(size, 64, 2, r), height = new Float32Array(size * size), planks = c.planks ?? 0;
  const board = Array.from({ length: Math.max(1, planks) }, () => ({ tone: (r() - 0.5) * 0.24, step: r() * 0.35, shift: Math.floor(r() * size) }));
  const pits: [number, number, number][] = Array.from({ length: c.pores }, () => [r() * size, r() * size, 0.8 + r() ** 5 * (size / 80)]), hole = new Float32Array(size * size);
  for (const [px, py, pr] of pits) for (let y = Math.floor(py - pr); y <= py + pr; y++) for (let x = Math.floor(px - pr); x <= px + pr; x++) {
    const d = Math.hypot(x - px, y - py) / pr;
    if (d < 1) { const i = ((y + size) % size) * size + ((x + size) % size); hole[i] = Math.max(hole[i]!, 1 - d * d); }
  }
  const tone = new Float32Array(size * size), wide = size / Math.max(1, planks);
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const b = board[Math.min(board.length - 1, Math.floor(y / wide))]!, seam = planks ? Math.min(y % wide, wide - (y % wide)) : 9;
    // Wood grain: noise drawn out along the plank.
    const streak = planks ? fine[((y * 3 + b.shift) % size) * size + ((x >> 4) + b.shift) % size]! - 0.5 : 0;
    const cut = seam < 1.6 ? 1 : 0;
    height[i] = broad[i]! * 0.8 + fine[i]! * 0.22 + streak * 0.35 + b.step - hole[i]! * 1.3 - cut * 0.7;
    tone[i] = 0.5 + (broad[i]! - 0.5) * 1.5 + (fine[i]! - 0.5) * 0.35 + (planks ? b.tone : 0) + streak * 0.3 - hole[i]! * 0.55 - cut * 0.35;
  }
  const paint = (g: CanvasRenderingContext2D) => {
    pixels(g, size, size, (_x, _y, i) => { const t = Math.min(1, Math.max(0, tone[i]!)); return [0, 1, 2].map((a) => c.low[a]! + (c.high[a]! - c.low[a]!) * t) as [number, number, number]; });
    for (let k = 0; k < (c.scratches ?? 0); k++) {
      const x = r() * size, y = r() * size, a = r() * Math.PI, d = size * (0.02 + r() * 0.12);
      g.strokeStyle = r() < 0.6 ? `rgba(255,253,245,${0.08 + r() * 0.2})` : `rgba(30,26,22,${0.08 + r() * 0.2})`;
      g.lineWidth = 0.6 + r() * 0.6;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); g.stroke();
    }
  };
  const map = bin.add(painted(size, size, paint, { repeat: true }));
  const normalMap = bin.add(painted(size, size, (g) => pixels(g, size, size, (x, y) => {
    const dx = height[y * size + ((x + 1) % size)]! - height[y * size + ((x + size - 1) % size)]!, dy = height[((y + 1) % size) * size + x]! - height[((y + size - 1) % size) * size + x]!, k = c.relief, l = Math.hypot(dx * k, dy * k, 1);
    return [127.5 - (127.5 * dx * k) / l, 127.5 + (127.5 * dy * k) / l, 127.5 + 127.5 / l];
  }), { data: true, repeat: true }));
  return { map, normalMap };
}

// ---------------------------------------------------------- marks on pieces

const CELLS = 5;
/** Every piece's mark on one sheet, 256 dots each; `draw` works in a unit square, origin at its middle. */
export function markAtlas(bin: Bin, draw: (g: CanvasRenderingContext2D, type: PieceType) => void): Texture {
  return bin.add(painted(1024, 1024, (g) => PIECE_TYPES.forEach((t, i) => {
    const s = 1024 / CELLS;
    g.save(); g.translate(((i % CELLS) + 0.5) * s, (Math.floor(i / CELLS) + 0.5) * s); g.scale(s, s); g.textAlign = 'center'; g.textBaseline = 'middle';
    draw(g, t);
    g.restore();
  }), { anisotropy: 8 }));
}
/** Sets a line of type in a unit square, no wider than `most`. */
export function letter(g: CanvasRenderingContext2D, text: string, font: string, size: number, x: number, y: number, most = 0.86): void {
  g.save();
  g.font = font.replace('$', '100');
  const w = (g.measureText(text).width / 100) * size, k = (size / 100) * Math.min(1, most / w);
  g.translate(x, y); g.scale(k, k); g.fillText(text, 0, 0);
  g.restore();
}

interface Stamp { mark: Mesh; host: Object3D; cells: Vector3[]; owner: Player; vox: boolean; disc: boolean; was: number[] }
const turn = new Quaternion(), back = new Quaternion(), upright = new Quaternion(), flip = new Quaternion(0, 1, 0, 0), spot = new Vector3(), size = new Vector3();

/** Keeps each piece's mark on whichever face is up, reading from its owner's end. It rides over with a roll and is stamped afresh once the piece is down. */
export class Marks {
  readonly #all = new Set<Stamp>();
  readonly #plane = new Map<PieceType, BufferGeometry>();
  constructor(readonly materials: Record<Player, Material>, readonly scale = 1) {}

  attach(p: Piece, host: Object3D): () => void {
    let g = this.#plane.get(p.type);
    if (!g) {
      g = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
      const i = PIECE_TYPES.indexOf(p.type), uv = g.getAttribute('uv');
      for (let k = 0; k < uv.count; k++) uv.setXY(k, ((i % CELLS) + uv.getX(k)) / CELLS, 1 - (Math.floor(i / CELLS) + 1 - uv.getY(k)) / CELLS);
      this.#plane.set(p.type, g);
    }
    const mark = new Mesh(g, this.materials[p.owner]), list = p.vox ? parseVox(p.vox) : Array.from({ length: p.w * p.h * p.z }, (_, i) => [i % p.w, Math.floor(i / p.w) % p.h, Math.floor(i / (p.w * p.h))] as const);
    mark.receiveShadow = true;
    mark.renderOrder = 1;
    host.add(mark);
    const s: Stamp = { mark, host, owner: p.owner, vox: !!p.vox, disc: p.type === 'cabeza', was: [], cells: list.map(([x, y, l]) => new Vector3(x + 0.5 - p.w / 2, l + 0.5 - p.z / 2, y + 0.5 - p.h / 2)) };
    this.#all.add(s);
    this.#stamp(s);
    return () => { mark.removeFromParent(); this.#all.delete(s); };
  }

  /** Looks for pieces that have come to rest a new way up. */
  update(): void {
    for (const s of this.#all) {
      const e = s.host.matrixWorld.elements;
      let still = true, same = true;
      for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) { const v = e[c * 4 + r]!, n = Math.round(v); if (Math.abs(v - n) > 1e-3) still = false; if (s.was[c * 3 + r] !== n) same = false; }
      if (still && !same) this.#stamp(s);
    }
  }

  #stamp(s: Stamp): void {
    s.host.updateWorldMatrix(true, false);
    const e = s.host.matrixWorld.elements;
    for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) s.was[c * 3 + r] = Math.round(e[c * 4 + r]!);
    turn.setFromRotationMatrix(s.host.matrixWorld);
    back.copy(turn).invert();
    let side = 1;
    if (s.disc) spot.set(0, DISC.height / 2 / CUBE, 0);
    else {
      const placed = s.cells.map((c) => c.clone().applyQuaternion(turn)), top = Math.max(...placed.map((c) => c.y)), up = placed.filter((c) => c.y > top - 0.1);
      const near = s.owner === 'light' ? 1 : -1, lo = up.reduce((m, c) => m.min(c), up[0]!.clone()), hi = up.reduce((m, c) => m.max(c), up[0]!.clone());
      // On an odd shape, the foremost cube of the top; on a plain block, the middle of it.
      const first = [...up].sort((a, b) => near * (b.z - a.z) || near * (a.x - b.x))[0]!;
      if (s.vox) spot.copy(first); else { spot.copy(lo).add(hi).multiplyScalar(0.5); size.copy(hi).sub(lo); side = Math.min(size.x, size.z) + 1; }
      spot.y = top + 0.5;
    }
    s.mark.position.copy(spot).multiplyScalar(CUBE).applyQuaternion(back);
    s.mark.quaternion.copy(back);
    if (s.owner === 'dark') s.mark.quaternion.multiply(upright.copy(flip));
    s.mark.scale.setScalar(side * CUBE * this.scale * (s.disc ? 0.92 : 1));
  }

  dispose(): void { this.#plane.forEach((g) => g.dispose()); }
}

// ------------------------------------------------------------- flat shadows

/** A hard shadow with no light behind it: the piece itself, pressed flat and pushed aside. Follows it through a roll. */
export function pressedShadow(color: ColorRepresentation, aside: IUniform<Vector2>, slab: IUniform<Vector2>, base: number, rise: number): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { color: { value: new Color(color) }, aside, slab }, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    vertexShader: `uniform vec2 aside; varying vec2 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.); w.xz += aside * (${base.toFixed(3)} + ${rise.toFixed(3)} * w.y); w.y = .006; vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 color; uniform vec2 slab; varying vec2 vP; void main() { if (abs(vP.x) > slab.x || abs(vP.y) > slab.y) discard; gl_FragColor = vec4(color, 1.);
      #include <colorspace_fragment>
    }`,
  });
}

// ------------------------------------------------------------------ flashes

/**
 * One mark that appears for a moment where something happened. The look gives the body of
 * `vec4 flash(vec2 p, vec2 h, float t, float kind)`: t runs 0..1, kind is 0 for a landing,
 * 1 for a crush, 2 for a win.
 */
export class Flash {
  readonly #mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  #age = 9;
  #long = 1;
  constructor(root: Object3D, glsl: string) {
    this.#mesh = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { v: { value: new Vector4() } },
      vertexShader: 'uniform vec4 v; varying vec2 vP; void main() { vP = position.xz * 2. * (v.xy + 1.); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP.x, 0., vP.y, 1.); }',
      fragmentShader: `uniform vec4 v; varying vec2 vP;
        float sdBox(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }
        float line(float d, float w) { float a = fwidth(d) + 1e-5; return 1. - smoothstep(w * .5 - a * .5, w * .5 + a, abs(d)); }
        float fill(float d) { float a = fwidth(d) + 1e-5; return smoothstep(a, -a, d); }
        vec4 flash(vec2 p, vec2 h, float t, float kind) { ${glsl} }
        void main() { gl_FragColor = flash(vP, v.xy, v.z, v.w);
          #include <colorspace_fragment>
        }`,
    }));
    this.#mesh.visible = false;
    this.#mesh.frustumCulled = false;
    this.#mesh.renderOrder = 4;
    this.#mesh.position.y = 0.014;
    root.add(this.#mesh);
  }
  at(x: number, z: number, halfX: number, halfZ: number, kind: 0 | 1 | 2, seconds: number): void {
    // The landing that crushed something doesn't wipe out the crush.
    if (!kind && this.#age < 0.1) return;
    this.#age = 0; this.#long = seconds;
    this.#mesh.position.x = x; this.#mesh.position.z = z;
    (this.#mesh.material.uniforms['v']!.value as Vector4).set(halfX, halfZ, 0, kind);
    this.#mesh.visible = true;
  }
  update(dt: number): boolean {
    if (!this.#mesh.visible) return false;
    this.#age += dt;
    (this.#mesh.material.uniforms['v']!.value as Vector4).z = Math.min(1, this.#age / this.#long);
    if (this.#age >= this.#long) this.#mesh.visible = false;
    return this.#mesh.visible;
  }
  dispose(): void { this.#mesh.geometry.dispose(); this.#mesh.material.dispose(); }
}

/** Where a landing, a crush or a win happened, for a flash. */
export function flashes(flash: Flash, layout: () => Layout, wake: (s: number) => void, seconds: readonly [number, number, number] = [0.62, 0.9, 1.4]) {
  let pieces: readonly Piece[] = [];
  const show = (p: Piece, kind: 0 | 1 | 2) => { const l = layout(); flash.at(l.x(p.col + p.w / 2), l.z(p.row + p.h / 2), (p.w * Q) / 2, (p.h * Q) / 2, kind, seconds[kind]); wake(seconds[kind] + 0.1); };
  return {
    onPieces(list: readonly Piece[]) { pieces = list; },
    onLand(step: Step) { pieces = step.after; show(step.to, 0); },
    onCrush(step: Step) { const v = step.before.find((p) => p.id === step.crushes); if (v) show(v, 1); },
    onWin(winner: Player) { const c = pieces.find((p) => p.type === 'cabeza' && p.owner === winner); if (c) show(c, 2); },
  };
}

/** A square that isn't there: the slab is open and you look down between its walls. */
export function openSquare(wall: ColorRepresentation, depth: number, inset = 0.06): Object3D {
  const g = new Group(), s = (Q - inset) / 2, dark = new Color(0x000000), lit = new Color(wall), pos: number[] = [], col: number[] = [];
  for (let k = 0; k < 4; k++) {
    const c = Math.round(Math.cos((k * Math.PI) / 2)), n = Math.round(Math.sin((k * Math.PI) / 2)), at = (a: number, y: number) => [a * c - s * n, y, -s * c - a * n], shade = [1, 0.62, 0.42, 0.78][k]!;
    for (const [a, y] of [[-s, 0], [-s, -depth], [s, -depth], [-s, 0], [s, -depth], [s, 0]] as const) { pos.push(...at(a, y)); (y ? dark : lit.clone().multiplyScalar(shade)).toArray(col, col.length); }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.add(new Mesh(geometry, new ShaderMaterial({ vertexShader: 'attribute vec3 color; varying vec3 vC; void main() { vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })));
  const floor = new Mesh(new PlaneGeometry(2 * s, 2 * s).rotateX(-Math.PI / 2), new ShaderMaterial({ vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'void main() { gl_FragColor = vec4(0., 0., 0., 1.); }' }));
  floor.position.y = -depth;
  g.add(floor);
  return g;
}

/** A black hole as a sign: a black disc in a ring, with an eye. For looks that have no depth to fall into. */
export function sign(black: ColorRepresentation, ring: ColorRepresentation, edge?: ColorRepresentation): Object3D {
  const g = new Group();
  for (const [r, y, c] of [...(edge === undefined ? [] : [[0.505, 0.012, edge]]), [0.47, 0.018, ring], [0.39, 0.024, black], [0.15, 0.03, ring], [0.08, 0.036, black]] as [number, number, ColorRepresentation][]) {
    const m = new Mesh(new CylinderGeometry(r, r, y, 64).translate(0, y / 2, 0), new MeshLambertMaterial({ color: c }));
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

/** Starts the haze behind the board however far back the camera stands: a tall screen puts it a long way off. */
export function mist(fog: Fog, distance: number, from: number, to: number): void { fog.near = distance + from; fog.far = distance + to; }

/** What a look draws into rather than from: the shadow map, and the target behind a reflected room. Neither goes with the scene. */
export const targets = (light: { key: DirectionalLight }, room: Texture) => ({ dispose() { light.key.dispose(); room.renderTarget?.dispose(); } });
/** Lets the browser draw between two pieces of heavy painting. */
export const breathe = (): Promise<void> => new Promise((r) => { setTimeout(r); });

/** Empties a group and frees its geometry; materials live elsewhere. */
export function clearOut(g: Group): void {
  g.traverse((o) => { const m = o as Mesh & { isInstancedMesh?: boolean; dispose?(): void }; m.geometry?.dispose(); if (m.isInstancedMesh) m.dispose?.(); });
  g.clear();
}
