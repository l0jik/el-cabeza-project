/** The coffee table: a mosaic of glazed tiles in a teak frame, and an evening's worth of things on it. */
import {
  BufferAttribute, BufferGeometry, CircleGeometry, Color, CustomBlending, CylinderGeometry, DynamicDrawUsage, Euler, ExtrudeGeometry, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshPhysicalMaterial,
  MeshStandardMaterial, PlaneGeometry, Shape, ShaderMaterial, SphereGeometry, SrcColorFactor, SRGBColorSpace, Texture, TorusGeometry, TorusKnotGeometry, Vector2, Vector3,
  ZeroFactor, type ColorRepresentation,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Piece } from '../../core/types';
import { seeded } from '../../scene/kit';
import { CUBE, Q, SLAB, type Layout } from '../../scene/layout';
import type { Tier } from '../../scene/world';
import { put, soft, turned, twoSided } from './build';
import { block, type Block } from './light';

const TOP = -SLAB;
export const tableWidth = (layout: Layout): number => layout.span + 16;
/** Squares of the 1024 sheet, y from the top. */
const cut = (x: number, y: number, w: number, h: number) => [x / 1024, 1 - (y + h) / 1024, w / 1024, h / 1024] as const;

interface Finish { color?: ColorRepresentation; rough?: number; metal?: number; part?: readonly [number, number, number, number] }

/** Everything opaque on the table is one mesh: colour, finish and picture are in its vertices. */
class Props {
  readonly parts: BufferGeometry[] = [];
  add(g: BufferGeometry, f: Finish): void {
    const p = g.index ? g.toNonIndexed() : g, n = p.getAttribute('position').count, uv = p.getAttribute('uv'), c = new Color(f.color ?? 0xffffff);
    if (p !== g) g.dispose();
    const color = new Float32Array(n * 3), finish = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      if (f.part) uv.setXY(i, f.part[0] + uv.getX(i) * f.part[2], f.part[1] + uv.getY(i) * f.part[3]);
      color.set([c.r, c.g, c.b], i * 3); finish.set([f.rough ?? 0.5, f.metal ?? 0, f.part ? 1 : 0], i * 3);
    }
    p.setAttribute('color', new BufferAttribute(color, 3)).setAttribute('finish', new BufferAttribute(finish, 3));
    this.parts.push(p);
  }
}

const MOSAIC = `
  float tHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float tNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(tHash(i), tHash(i + vec2(1, 0)), f.x), mix(tHash(i + vec2(0, 1)), tHash(i + vec2(1, 1)), f.x), f.y); }
  vec3 tGlaze(float k) {
    vec3 a = vec3(.187, .147, .022), b = vec3(.47, .215, .022), c = vec3(.45, .105, .018), d = vec3(.215, .034, .01), e = vec3(.086, .032, .014), z = vec3(.13, .15, .03);
    return k < 1. ? z : k < 2. ? a : k < 3. ? b : k < 4. ? c : k < 5. ? d : e;
  }`;

export class CoffeeTable {
  readonly root = new Group();
  readonly #tiles: MeshStandardMaterial;
  readonly #props: MeshStandardMaterial;
  readonly #glass: ShaderMaterial;
  readonly #steam: ShaderMaterial;
  readonly #uniforms = { slab: { value: new Vector2() }, tiles: { value: new Vector2() }, low: { value: 0 } };
  readonly shades = new Shades();
  /** Where it steams. */
  readonly steam = new Vector3();

  constructor(sheet: HTMLImageElement, readonly tier: Tier, time: { value: number }) {
    const map = new Texture(sheet);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    map.needsUpdate = true;
    const t = (this.#tiles = tier === 'low' ? new MeshStandardMaterial() : new MeshPhysicalMaterial({ clearcoat: 0.35, clearcoatRoughness: 0.12 }));
    t.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.#uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = position.xz;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec2 vT; uniform vec2 slab, tiles; uniform float low; ${MOSAIC}`)
        .replace('#include <map_fragment>', `
          // Each tile was set by hand: a little turned, a little tipped, its glaze its own.
          vec2 g = vT / tiles.y + tiles.x * .5, id = floor(g), f = fract(g) - .5; float r1 = tHash(id), r2 = tHash(id + 71.), r3 = tHash(id + 137.), aa = length(fwidth(g)) * .7;
          float turnBy = (r1 - .5) * .05; f = mat2(1., -turnBy, turnBy, 1.) * f; vec2 q = abs(f) - (.447 - .02 * r2) + .05;
          float sd = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .05, tile = smoothstep(aa, -aa, sd), far = smoothstep(.25, .8, aa);
          tile = mix(tile, .8, far);
          float ring = length(id - tiles.x * .5 + .5) / (tiles.x * .7) * 6. + (r3 - .5) * 1.7;
          float cloud = tNoise(vT * 5. + id * 3.) * .6 + tNoise(vT * 17.) * .4;
          vec3 glaze = tGlaze(ring) * .86 * (.78 + .5 * r2) * (.8 + .4 * cloud) * (1. - .34 * smoothstep(-.1, 0., sd));
          vec3 grout = vec3(.5, .42, .31) * (.62 + .35 * tNoise(vT * 60.)) * (1. - .3 * tNoise(vT * .7));
          vec2 o = abs(vT) - slab; float near = length(max(o, 0.)) + min(max(o.x, o.y), 0.);
          diffuseColor.rgb = mix(grout, glaze, tile) * (1. - .62 * exp(-max(near, 0.) * 1.5) * (1. - .6 * low)) * mix(1., .42, smoothstep(.5, 9.5, near)) * mix(1., .3, low * smoothstep(-1., 6., near));`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.92, .2 + .22 * r1 * r1 + .1 * cloud, tile);')
        .replace('#include <normal_fragment_maps>', `
          vec2 lean = (vec2(r1, r3) - .5) * .055 * (1. - far) + normalize(f + 1e-4) * smoothstep(-.09, 0., sd) * .32 * tile * (1. - far) + (vec2(tNoise(vT * 9.), tNoise(vT * 9. + 40.)) - .5) * .03;
          normal = normalize(normal + (viewMatrix * vec4(lean.x, 0., lean.y, 0.)).xyz);`)
        .replace('#include <clearcoat_normal_fragment_maps>', '#ifdef USE_CLEARCOAT\n clearcoatNormal = normal;\n#endif');
    };
    t.customProgramCacheKey = () => `den-tiles-${tier}`;
    const m = (this.#props = new MeshStandardMaterial({ map, vertexColors: true }));
    m.onBeforeCompile = (s) => {
      s.uniforms['low'] = this.#uniforms.low;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 finish; varying vec3 vFinish;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFinish; uniform float low;')
        .replace('#include <map_fragment>', 'diffuseColor.rgb *= mix(vec3(1.), texture2D(map, vMapUv).rgb, vFinish.z) * (1. - .68 * low);')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;');
    };
    m.customProgramCacheKey = () => 'den-props';
    // Clear where you look straight in, bright at its edges, with the two globes in it.
    this.#glass = new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { low: this.#uniforms.low },
      vertexShader: `attribute vec4 tint; varying vec4 vC; varying vec3 vN, vV;
        void main() { vC = tint; vN = normal; vec4 w = modelMatrix * vec4(position, 1.); vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float low; varying vec4 vC; varying vec3 vN, vV;
        void main() { vec3 n = normalize(vN), v = normalize(vV); float rim = pow(1. - abs(dot(n, v)), 3.);
          float shine = pow(max(0., dot(n, normalize(v + normalize(vec3(11., 15., 8.))))), 90.) + .6 * pow(max(0., dot(n, normalize(v + normalize(vec3(-12., 14., -10.))))), 90.);
          vec3 body = vC.rgb * (.95 + .5 * n.y + .35 * rim + .2 * n.x), light = vec3(1., .84, .62); float a = clamp(vC.a + rim * .5 * (1. - vC.a), 0., 1.);
          gl_FragColor = vec4(mix(body, light * .62, rim * (1. - vC.a)) * (1. - .7 * low) + light * shine * 1.4, clamp(a + shine, 0., 1.));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.#steam = new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { time, low: this.#uniforms.low },
      // Upright, and always square on to the eye.
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; vec4 o = modelMatrix * vec4(0., 0., 0., 1.); vec2 d = normalize(cameraPosition.xz - o.xz);
        gl_Position = projectionMatrix * viewMatrix * vec4(o.xyz + vec3(d.y * position.x, position.y, -d.x * position.x), 1.); }`,
      fragmentShader: `uniform float time, low; varying vec2 vUv; ${MOSAIC}
        void main() {
          float t = time * .32, y = vUv.y, sway = (tNoise(vec2(y * 2.2 - t, 3.1)) - .5) * .55 * y;
          float w = exp(-pow((vUv.x - .42 - sway) / (.05 + y * .13), 2.)) + .8 * exp(-pow((vUv.x - .6 + sway * .8) / (.045 + y * .11), 2.));
          float a = w * smoothstep(.3, .8, tNoise(vec2(vUv.x * 5., y * 4. - t * 2.4))) * smoothstep(0., .12, y) * (1. - smoothstep(.4, 1., y));
          gl_FragColor = vec4(vec3(1., .93, .82), a * .2 * (1. - low));
          #include <colorspace_fragment>
        }`,
    });
  }

  /** The box and the leaflet: what can be touched on the table. */
  papers: readonly Block[] = [];

  set focus(e: number) { this.#uniforms.low.value = e; }

  /** Lays the table round a board. */
  set(layout: Layout): void {
    this.#clear();
    const width = tableWidth(layout), rail = 1.2, field = width - 2 * rail, n = 2 * Math.round(field / 1.252);
    this.#uniforms.slab.value.set(layout.slabX / 2, layout.slabZ / 2);
    this.#uniforms.tiles.value.set(n, field / n);
    const top = new Mesh(new PlaneGeometry(field, field).rotateX(-Math.PI / 2).translate(0, TOP, 0), this.#tiles);
    top.receiveShadow = true;
    this.root.add(top);
    const p = new Props(), teak = cut(836, 850, 188, 172);
    for (const s of [-1, 1]) for (const turnBy of [0, Math.PI / 2]) {
      const g = soft(width, 1.15, rail, 0.09, 0, 3), uv = g.getAttribute('uv'), at = g.getAttribute('position');
      // Mitred at the corners.
      for (let i = 0; i < at.count; i++) { const x = at.getX(i), z = at.getZ(i); uv.setXY(i, 0.5 + x / width / 1.02, (z + at.getY(i)) / 2.4 + 0.5); at.setX(i, x * (1 - (rail / 2 - z * s) / (width / 2))); }
      p.add(g.translate(0, TOP - 0.555, s * (width / 2 - rail / 2)).rotateY(turnBy), { part: teak, color: 0x9a9280, rough: 0.42 });
    }
    // Beside the board there are about seven units on every side.
    const mid = layout.span / 2 + 0.6 + (width / 2 - layout.span / 2 - 0.6) / 2, blobs: Blob[] = [];
    paper(p, -mid, -width / 2, blobs);
    this.papers = [block(5.6, 1.6, 9.8, -mid, TOP + 0.7, -width / 2 + 6.1), block(6.8, 0.5, 6, 0.9 - mid, TOP + 0.2, -width / 2 + 14.2)];
    const mug = coffee(p, mid - 0.6, width / 2 - 3.6, blobs);
    snacks(p, mid - 0.2, -width / 2 + 4.3, blobs);
    const drink = new Mesh(scotch(p, -mid + 1.2, width / 2 - 4.6, blobs), this.#glass);
    drink.renderOrder = 7;
    const props = new Mesh(mergeGeometries(p.parts), this.#props);
    p.parts.forEach((g) => g.dispose());
    props.castShadow = props.receiveShadow = true;
    const steam = new Mesh(new PlaneGeometry(1.3, 2.6).translate(0, 1.3, 0), this.#steam);
    steam.position.copy(mug);
    steam.renderOrder = 7;
    steam.frustumCulled = false;
    this.steam.copy(mug);
    this.root.add(props, drink, steam, this.shades.mesh);
    this.shades.still(blobs);
  }

  #clear(): void {
    for (const o of this.root.children) if (o !== this.shades.mesh) o.traverse((c) => (c as Mesh).geometry?.dispose());
    this.root.clear();
  }

  dispose(): void {
    this.#clear();
    this.#props.map?.dispose();
    for (const m of [this.#tiles, this.#props, this.#glass, this.#steam]) m.dispose();
    this.shades.dispose();
  }
}

/** The box it came in, and the rules, folded in three. */
function paper(p: Props, x: number, edge: number, blobs: Blob[]): void {
  const w = 9.4, d = 4.7, h = 1.35, z = edge + 6.1, ry = Math.PI / 2 + 0.16;
  p.add(put(soft(w, h, d, 0.05), x, TOP + h / 2, z, ry), { color: 0x2f1c11, rough: 0.6 });
  p.add(put(new PlaneGeometry(w - 0.06, d - 0.06).rotateX(-Math.PI / 2), x, TOP + h + 0.02, z, ry), { part: cut(0, 0, 1024, 512), rough: 0.36 });
  p.add(put(soft(w + 0.03, 0.02, d + 0.03, 0.01), x, TOP + 0.42, z, ry), { color: 0x120a06, rough: 0.9 });
  blobs.push({ x, z, w, d, ry, k: 0.6 });
  const g = new PlaneGeometry(5.6, 4.15, 18, 1).rotateX(-Math.PI / 2), at = g.getAttribute('position');
  for (let i = 0; i < at.count; i++) { const f = ((at.getX(i) / 5.6 + 0.5) * 3) % 1; at.setY(i, 0.03 + 0.1 * Math.sin(Math.PI * f) * (at.getX(i) > 0.9 ? 1.5 : 0.7)); }
  g.computeVertexNormals();
  p.add(put(g, x + 0.9, TOP + 0.01, edge + 14.2, 0.42), { part: cut(0, 520, 640, 474), rough: 0.9 });
}

/** A mug of coffee on its saucer, and the spoon it was stirred with. Returns where it steams. */
function coffee(p: Props, x: number, z: number, blobs: Blob[]): Vector3 {
  const place = (g: BufferGeometry, y = 0) => g.translate(x, TOP + y, z);
  const dish = turned([[0, 0.12], [0.7, 0.12], [1.3, 0.24], [1.5, 0.36], [1.56, 0.33], [1.4, 0.16], [0.72, 0.02], [0, 0.02]].reverse() as [number, number][], 48), uv = dish.getAttribute('uv'), at = dish.getAttribute('position');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, Math.min(0.99, Math.hypot(at.getX(i), at.getZ(i)) / 1.57), 0.5);
  p.add(place(dish), { part: cut(650, 784, 372, 52), rough: 0.24 });
  const body = turned([[0, 0.02], [0.58, 0.02], [0.62, 0.06], [0.62, 0.28], [0.72, 0.4], [0.73, 1.88]], 40), bu = body.getAttribute('uv'), bp = body.getAttribute('position');
  for (let i = 0; i < bu.count; i++) bu.setY(i, Math.max(0.01, Math.min(0.99, bp.getY(i) / 1.96)));
  p.add(place(body, 0.12), { part: cut(648, 520, 376, 250), rough: 0.3 });
  const clay: Finish = { color: 0xb98f3c, rough: 0.3 };
  p.add(place(turned([[0.73, 1.86], [0.72, 1.94], [0.68, 1.96], [0.64, 1.92]], 40), 0.12), { color: 0x8a4a22, rough: 0.28 });
  p.add(place(turned([[0.64, 1.93], [0.63, 1.5]], 32), 0.12), clay);
  p.add(place(new CircleGeometry(0.64, 32).rotateX(-Math.PI / 2), 1.76), { color: 0x1c0c04, rough: 0.06 });
  p.add(place(new TorusGeometry(0.61, 0.018, 6, 32).rotateX(Math.PI / 2), 1.765), { color: 0x6a3a18, rough: 0.2 });
  const c = new Shape().absarc(0, 0, 0.5, -1.95, 1.95, false);
  c.absarc(0, 0, 0.33, 1.95, -1.95, true);
  p.add(place(new ExtrudeGeometry(c, { depth: 0.14, bevelThickness: 0.04, bevelSize: 0.035, bevelSegments: 2, curveSegments: 16 }).translate(0.86, 1.1, -0.07).rotateY(-0.9), 0.12), clay);
  // The bowl of the spoon in the dish, its handle over the rim.
  const steel: Finish = { color: 0xe2ddd2, rough: 0.16, metal: 1 }, a = 0.9 + Math.PI + 0.35, lay = (g: BufferGeometry) => place(g.rotateZ(0.1).rotateY(-a + 0.62).translate(Math.cos(a) * 1.02, 0.3, Math.sin(a) * 1.02));
  p.add(lay(twoSided(new SphereGeometry(0.2, 18, 8, 0, 2 * Math.PI, Math.PI / 2, Math.PI / 2).scale(1.5, 0.4, 1))), steel); p.add(lay(soft(1.5, 0.035, 0.085, 0.016, 0, 0.3).translate(0.98, 0.02, 0)), steel);
  blobs.push({ x, z, w: 2.3, d: 2.3, ry: 0, k: 0.55, round: true });
  return new Vector3(x, TOP + 1.85, z);
}

/** Teak bowl, heaped: peanuts, pretzels, cereal squares and rye chips, none of them through the wood. */
function snacks(p: Props, x: number, z: number, blobs: Blob[]): void {
  const wall = [[0, 0.1], [1.1, 0.14], [1.75, 0.5], [2.02, 1.12]] as const, r = seeded(11), teak: Finish = { part: cut(840, 854, 180, 164), rough: 0.4 };
  p.add(turned([[0, 0], [1.1, 0], [1.85, 0.42], [2.14, 1.12], [2.1, 1.17], [2.02, 1.14], [1.75, 0.5], [1.1, 0.14], [0, 0.1]], 40).translate(x, TOP, z), teak);
  const inside = (h: number) => { for (let i = 1; i < wall.length; i++) { const a = wall[i - 1]!, b = wall[i]!; if (h <= b[1]) return a[0] + ((b[0] - a[0]) * Math.max(0, h - a[1])) / (b[1] - a[1]); } return 2.02; };
  const heap = (d: number) => 0.42 + 0.85 * Math.sqrt(Math.max(0, 1 - (d / 1.9) ** 2)), turn = new Matrix4(), e = new Euler();
  const kinds: readonly [number, number, number, number, () => BufferGeometry][] = [
    [80, 0.25, 0xc48a48, 0.45, () => new SphereGeometry(0.16, 9, 7).scale(1.5, 0.95, 1)], [18, 0.32, 0x6e330e, 0.25, () => new TorusKnotGeometry(0.17, 0.05, 36, 6, 2, 3).scale(1.4, 1, 0.55)],
    [30, 0.25, 0xc89a55, 0.7, () => soft(0.36, 0.13, 0.36, 0.05, 0, 9)], [10, 0.27, 0x8f5a2c, 0.65, () => new CylinderGeometry(0.27, 0.27, 0.06, 14)],
  ];
  for (const [n, reach, color, rough, make] of kinds) for (let i = 0; i < n; i++) {
    const a = r() * 2 * Math.PI, s = 0.88 + r() * 0.28, sink = r() * 0.2, tone = new Color(color).multiplyScalar(0.8 + r() * 0.45);
    let d = Math.sqrt(r()) * 1.7;
    for (let k = 0; k < 8 && d > inside(heap(d) - sink - reach * s) - reach * s - 0.05; k++) d = Math.max(0, d - 0.12);
    p.add(make().applyMatrix4(turn.makeRotationFromEuler(e.set(r() * 6.3, r() * 6.3, r() * 6.3))).scale(s, s, s).translate(x + Math.cos(a) * d, TOP + heap(d) - sink, z + Math.sin(a) * d), { color: tone, rough });
  }
  blobs.push({ x, z, w: 2.9, d: 2.9, ry: 0, k: 0.6, round: true });
}

/** Scotch on the rocks on a cork coaster: one mesh, its triangles in the order they are to be seen through. */
function scotch(p: Props, x: number, z: number, blobs: Blob[]): BufferGeometry {
  p.add(new CylinderGeometry(1.1, 1.1, 0.14, 32).translate(x, TOP + 0.07, z), { part: cut(652, 854, 170, 160), rough: 0.95 });
  const lay = (g: BufferGeometry, tint: ColorRepresentation, alpha: number) => {
    const f = g.index ? g.toNonIndexed() : g, n = f.getAttribute('position').count, c = new Color(tint), t = new Float32Array(n * 4);
    if (f !== g) g.dispose();
    for (let i = 0; i < n; i++) t.set([c.r, c.g, c.b, alpha], i * 4);
    return f.setAttribute('tint', new BufferAttribute(t, 4));
  };
  const ice = ([[0.32, 0.22, 0.35, 0.18], [-0.3, 0.14, -0.6, 0.26], [0.03, -0.36, 0.9, 0.12]] as const).map(([dx, dz, ry, up]) => lay(put(soft(0.62, 0.58, 0.62, 0.09, 0.02, 1), dx, 1.12 + up, dz, ry, 0.2 * dx), 0xffe9c8, 0.3));
  blobs.push({ x, z, w: 1.6, d: 1.6, ry: 0, k: 0.45, round: true });
  return mergeGeometries([
    lay(turned([[0.82, 0.42], [0.86, 1.98]].reverse() as [number, number][], 40), 0xfff0d8, 0.02), lay(turned([[0, 0.02], [0.84, 0.02], [0.86, 0.05], [0.87, 0.38], [0, 0.4]], 32), 0xe8b878, 0.22),
    lay(new CylinderGeometry(0.81, 0.79, 0.86, 32).translate(0, 0.85, 0), 0xcc600a, 0.78), ...ice, lay(turned([[0.86, 0.05], [0.92, 1.98]], 40), 0xfff0d8, 0.03), lay(turned([[0.92, 1.98], [0.9, 2.02], [0.86, 1.98]], 40), 0xfff0d8, 0.4),
  ]).translate(x, TOP + 0.14, z);
}

// ------------------------------------------------------------- contact shade

interface Blob { x: number; z: number; w: number; d: number; ry: number; k: number; round?: boolean }
interface Stood { x: number; z: number; from: number; count: number; goal: number; level: number }
const MOST = 160, REACH = 0.9, GAP = Q - CUBE;

/** Where a piece touches the board, as [column, row, width, depth]: shaped pieces in runs along their rows. */
function footing(p: Piece): [number, number, number, number][] {
  if (!p.vox) return [[0, 0, p.w, p.h]];
  const runs: [number, number, number, number][] = [], ground = p.vox.split(';').map((s) => s.split(',').map(Number)).filter((c) => c[2] === 0).sort((a, b) => a[1]! - b[1]! || a[0]! - b[0]!);
  for (const [c, r] of ground) { const last = runs.at(-1); if (last && last[1] === r && last[0] + last[2] === c) last[2]++; else runs.push([c!, r!, 1, 1]); }
  return runs;
}

/** The soft dark where things touch what they stand on, for the pieces and what is on the table: one draw. */
export class Shades {
  readonly mesh: InstancedMesh;
  readonly #form: InstancedBufferAttribute;
  #fixed = 0;
  #stood = new Map<string, Stood>();

  constructor() {
    const g = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    g.setAttribute('form', (this.#form = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage)));
    this.mesh = new InstancedMesh(g, new ShaderMaterial({
      // Darkens what is there and keeps its hue.
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, blending: CustomBlending, blendSrc: ZeroFactor, blendDst: SrcColorFactor,
      vertexShader: `attribute vec4 form; varying vec2 vP; varying vec4 vF;
        void main() { vF = form; vP = position.xz * (form.xy + ${REACH.toFixed(1)}); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(vP.x, 0., vP.y, 1.); }`,
      fragmentShader: `varying vec2 vP; varying vec4 vF;
        void main() { vec2 q = abs(vP) - vF.xy + vF.w; float d = max(0., length(max(q, 0.)) + min(max(q.x, q.y), 0.) - vF.w), e = 1. - d / ${REACH.toFixed(1)};
          gl_FragColor = vec4(pow(vec3(.4, .23, .12), vec3(vF.z * (.6 * exp(-d * 9.) + .4 * exp(-d * 3.)) * smoothstep(0., .5, e))), 1.); }`,
    }), MOST);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -5;
  }

  #lay(i: number, x: number, y: number, z: number, ry: number, w: number, d: number, k: number, round: number): void {
    m4.makeRotationY(ry).setPosition(x, y, z);
    this.mesh.setMatrixAt(i, m4);
    this.#form.setXYZW(i, w / 2, d / 2, k, round);
    this.mesh.instanceMatrix.needsUpdate = this.#form.needsUpdate = true;
  }

  still(blobs: readonly Blob[]): void {
    this.#stood.clear();
    this.#fixed = blobs.length;
    blobs.forEach((b, i) => this.#lay(i, b.x, TOP + 0.004, b.z, b.ry, b.w, b.d, b.k, b.round ? b.w / 2 : 0.05));
    this.mesh.count = this.#fixed;
  }

  get bare(): boolean { return !this.#stood.size; }

  pieces(all: readonly Piece[], layout: Layout, at: 'now' | 'soon'): void {
    const was = this.#stood;
    this.#stood = new Map();
    let i = this.#fixed;
    for (const p of all) {
      const disc = p.type === 'cabeza', [x, , z] = layout.rest(p), old = was.get(p.id), goal = disc ? 0.6 : 0.8, feet = footing(p);
      if (i + feet.length > MOST) break;
      const stood: Stood = { x, z, from: i, count: feet.length, goal, level: at === 'now' ? goal : old && Math.abs(old.x - x) + Math.abs(old.z - z) < 0.01 ? old.level : 0 };
      for (const [c, r, w, d] of feet) this.#lay(i++, x + (c + w / 2 - p.w / 2) * Q, 0.003, z + (r + d / 2 - p.h / 2) * Q, 0, disc ? 0.84 : w * Q - GAP, disc ? 0.84 : d * Q - GAP, stood.level, disc ? 0.42 : 0.05);
      this.#stood.set(p.id, stood);
    }
    this.mesh.count = i;
  }

  lift(id: string): void { const s = this.#stood.get(id); if (s) s.goal = 0; }

  /** True while any is still fading. */
  update(dt: number): boolean {
    let busy = false;
    for (const s of this.#stood.values()) {
      if (s.level === s.goal) continue;
      s.level = s.level < s.goal ? Math.min(s.goal, s.level + dt * 5) : Math.max(s.goal, s.level - dt * 7);
      for (let i = s.from; i < s.from + s.count; i++) this.#form.setZ(i, s.level);
      this.#form.needsUpdate = busy = true;
    }
    return busy;
  }

  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as ShaderMaterial).dispose(); this.mesh.dispose(); }
}
const m4 = new Matrix4();
