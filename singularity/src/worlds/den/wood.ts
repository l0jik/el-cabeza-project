/**
 * The set: a folding board of inlaid walnut and maple, and blocks cut from the solid. Both come
 * from one piece of shader: a log, with rings, figure, fibre and pores, that a block is sawn out of.
 * The board's veneers are painted from it once, on the graphics chip; the blocks carry it through
 * and through, so grain runs over their edges, end grain shows its rings, and it all turns as they roll.
 */
import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, Group, LinearFilter, LinearMipmapLinearFilter, Matrix3, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  MeshStandardMaterial, OrthographicCamera, Path, PlaneGeometry, Points, Scene, ShaderMaterial, Shape, ShapeGeometry, Texture, Vector2, Vector3, WebGLRenderTarget,
  type Object3D, type WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Piece, Player, Ruleset } from '../../core/types';
import { hash, seeded } from '../../scene/kit';
import { MARGIN, Q, SLAB, type Layout } from '../../scene/layout';
import { solidLook } from '../../scene/looks';
import type { PieceLook, Tier } from '../../scene/world';
import { soft, turned } from './build';

/** `wood(p, ...)`: colour at a point of a log whose grain runs along x; `late` is how dense the ring is there. */
const WOOD = `
  float wHash(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float wNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(wHash(i), wHash(i + vec3(1,0,0)), f.x), mix(wHash(i + vec3(0,1,0)), wHash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(wHash(i + vec3(0,0,1)), wHash(i + vec3(1,0,1)), f.x), mix(wHash(i + vec3(0,1,1)), wHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
  vec3 wood(vec3 p, vec3 pale, vec3 deep, vec3 vein, float rings, float porous, out float late) {
    float px = length(fwidth(p)) + 1e-5;
    float sway = wNoise(p * vec3(.42, 1.1, 1.1)) * .34 + wNoise(p * vec3(1., 3.2, 3.2)) * .07;
    float r = length(p.yz - vec2(-2.4, 1.35)) + sway, x = r * rings + wNoise(vec3(r * 2.2, 4.7, 1.3)) * 1.5, f = fract(x);
    // Each year starts pale and open and closes dark; from afar the years run together.
    late = mix(.3, smoothstep(.18, .9, f) * (1. - smoothstep(.92, 1., f)), smoothstep(.9, .3, px * rings));
    float fine = smoothstep(.055, .012, px);
    float fibre = mix(.5, wNoise(vec3(p.x * 2.2, p.yz * 52.)) * .6 + wNoise(vec3(p.x, p.yz * 21.)) * .4, smoothstep(.12, .03, px));
    float figure = wNoise(vec3(p.x * .55 + 9., p.yz * 1.6 + r * 1.3)), streak = smoothstep(.56, .82, wNoise(vec3(p.x * .22, r * 5.2, p.y * .8 + 3.)));
    vec3 c = mix(pale, deep, clamp(late * .62 + (fibre - .5) * .42 + (figure - .5) * .34, 0., 1.));
    c = mix(c, vein, streak * .62);
    float pore = smoothstep(.74, .86, wNoise(vec3(p.x * 4.5, p.yz * 64.))) * mix(.55, 1. - late, porous) * fine;
    late += pore * .6;
    return c * (1. - pore * .42);
  }`;

const linear = (hex: string) => { const c = new Color(hex); return `vec3(${[c.r, c.g, c.b].map((v) => v.toFixed(5)).join()})`; };

// ---------------------------------------------------------------- the blocks

const BLOCK: Record<Player, { pale: string; deep: string; vein: string; rings: number; porous: number; coat: number; outline: number }> = {
  dark: { pale: '#7a553b', deep: '#22120a', vein: '#180c06', rings: 5.2, porous: 0, coat: 0.55, outline: 0x120a05 },
  light: { pale: '#d3ab6d', deep: '#8e6330', vein: '#5f3c1b', rings: 4.2, porous: 1, coat: 0.5, outline: 0x2c1a0e },
};
export const SELECT = 0xffc22e;
/** Grain runs the length of a block. The columns turn the block's own axes into the log's. */
const LIE = { x: [1, 0, 0, 0, 1, 0, 0, 0, 1], y: [0, 1, 0, 1, 0, 0, 0, 0, 1], z: [0, 0, 1, 0, 1, 0, 1, 0, 0] } as const;

export function blockLook(p: Piece, tier: Tier): PieceLook {
  const w = BLOCK[p.owner], id = hash(p.id), long = p.type === 'cabeza' ? 'x' : p.z > Math.max(p.w, p.h) ? 'y' : p.h > p.w ? 'z' : 'x';
  const at = new Vector3(((id & 255) / 255) * 9, (((id >> 8) & 255) / 255) * 1.7 - 0.4, (((id >> 16) & 255) / 255) * 1.7), lie = new Matrix3().fromArray(LIE[long]);
  const body: MeshStandardMaterial = tier === 'low'
    ? new MeshStandardMaterial({ roughness: 0.42 })
    : new MeshPhysicalMaterial({ roughness: 0.5, clearcoat: w.coat, clearcoatRoughness: 0.24 });
  body.onBeforeCompile = (s) => {
    s.uniforms['grainAt'] = { value: at }; s.uniforms['grainLie'] = { value: lie };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 grainAt; uniform mat3 grainLie; varying vec3 vWood;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWood = grainLie * position + grainAt;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWood;${WOOD}`)
      .replace('#include <map_fragment>', `float late; diffuseColor.rgb *= wood(vWood, ${linear(w.pale)}, ${linear(w.deep)}, ${linear(w.vein)}, ${w.rings.toFixed(2)}, ${w.porous.toFixed(1)}, late);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + late * .14, 0., 1.);');
  };
  body.customProgramCacheKey = () => `den-block-${p.owner}`;
  const look = solidLook(p, { body, edge: 0.055, detail: tier === 'low' ? 2 : 3, outline: { color: w.outline, width: 0.009 }, select: SELECT });
  return { ...look, dispose() { look.dispose(); body.dispose(); } };
}

// ----------------------------------------------------------------- the board

/** Colour goes in as its square root, which is plenty for eight bits; roughness rides in alpha. */
const VENEER = `
  uniform vec2 cells; varying vec2 vP; ${WOOD}
  float h2(vec2 p) { return wHash(vec3(p, 3.7)); }
  float band(float d, float at, float w, float a) { return smoothstep(w * .5 + a, w * .5 - a * .5, abs(d - at)); }
  void main() {
    const float q = ${Q.toFixed(4)}; vec2 field = cells * q * .5, e = abs(vP) - field; float out1 = max(e.x, e.y), a = length(fwidth(vP)) * .7, late;
    vec3 c; float rough;
    if (out1 < 0.) {
      vec2 g = vP / q + cells * .5, id = floor(g), f = (fract(g) - .5) * q;
      bool dark = mod(id.x + id.y, 2.) > .5; float r1 = h2(id), r2 = h2(id + 17.), r3 = h2(id + 41.);
      // Every square is its own slice of veneer, laid a quarter turn from its neighbours.
      vec2 s = mod(id.x + id.y, 4.) < 2. ? f : f.yx; if (r1 > .5) s = -s;
      vec3 p = vec3(s.x + r1 * 40., s.y * .62 + r2 * 1.5 - .6, .5 + r3 * 1.4 + s.y * .35);
      c = dark ? wood(p, ${linear('#744a30')}, ${linear('#432818')}, ${linear('#372013')}, 5.6, 0., late)
               : wood(p, ${linear('#d8b985')}, ${linear('#b99662')}, ${linear('#a98253')}, 4., .4, late);
      c *= .9 + .2 * r3; rough = .3 + late * .1;
      vec2 edge = q * .5 - abs(f); float seam = min(edge.x, edge.y), glue = smoothstep(.011 + a, .004, seam);
      c *= 1. - .55 * glue; rough += .3 * glue;
    } else {
      // The frame, mitred at its corners.
      bool side = e.x > e.y; vec2 s = side ? vP.yx : vP; float k = side ? sign(vP.x) + 5. : sign(vP.y) + 2.;
      c = wood(vec3(s.x + k * 31., s.y * .8 + k, 1.1 + k * .13), ${linear('#6e4123')}, ${linear('#2e180c')}, ${linear('#25130a')}, 5.4, 0., late);
      rough = .3 + late * .1;
      float mitre = band(e.x - e.y, 0., .012, a) * step(0., min(e.x, e.y)); c *= 1. - .6 * mitre;
      float ink = band(out1, .014, .024, a) + band(out1, .088, .014, a), holly = band(out1, .052, .036, a);
      c = mix(mix(c, ${linear('#23130a')}, min(1., ink)), ${linear('#ecd9b0')}, holly);
      c *= 1. - .3 * smoothstep(.1, 0., ${MARGIN.toFixed(2)} - out1) * .6;
    }
    // Folded across the middle, and paler where hands have been.
    float fold = band(vP.y, 0., .02, a); c *= 1. - .62 * fold; c += .02 * band(vP.y, .02, .014, a); rough = mix(rough, .8, fold);
    c *= 1.03 + .05 * exp(-dot(vP, vP) / (field.x * field.y * .7));
    float smudge = wNoise(vec3(vP * 1.3, 2.)) * .6 + wNoise(vec3(vP * 5., 8.)) * .4; rough += (smudge - .5) * .1;
    gl_FragColor = vec4(sqrt(clamp(c, 0., 1.)), clamp(rough, 0., 1.));
  }`;

export class Board {
  readonly root = new Group();
  readonly #material: MeshStandardMaterial;
  readonly #brass = new MeshStandardMaterial({ color: 0xc9a24a, metalness: 1, roughness: 0.3 });
  readonly #painter = new ShaderMaterial({
    uniforms: { cells: { value: new Vector2(10, 10) }, size: { value: new Vector2(1, 1) } }, fragmentShader: VENEER,
    vertexShader: 'uniform vec2 size; varying vec2 vP; void main() { vP = position.xy * size; vP.y = -vP.y; gl_Position = vec4(position.xy * 2., 0., 1.); }',
  });
  #paint: WebGLRenderTarget | null = null;

  constructor(readonly renderer: WebGLRenderer, readonly tier: Tier) {
    const m = tier === 'low' ? new MeshStandardMaterial() : new MeshPhysicalMaterial({ clearcoat: 0.6, clearcoatRoughness: 0.2 });
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 veneer = texture2D(map, vMapUv); diffuseColor.rgb *= veneer.rgb * veneer.rgb;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = veneer.a;');
    };
    m.customProgramCacheKey = () => 'den-board';
    m.polygonOffset = true; m.polygonOffsetFactor = 0; m.polygonOffsetUnits = 3;
    this.#material = m;
  }

  set(layout: Layout, rules: Ruleset): void {
    this.#clear();
    this.#material.map = this.#veneer(layout);
    this.#material.needsUpdate = true;
    const top = new Mesh(slab(layout, rules), this.#material), brass = new Mesh(fittings(layout), this.#brass);
    top.receiveShadow = top.castShadow = brass.receiveShadow = true;
    this.root.add(top, brass);
  }

  #veneer(layout: Layout): Texture {
    const most = this.tier === 'low' ? 1024 : 2048, k = most / layout.span, w = Math.round(layout.slabX * k), h = Math.round(layout.slabZ * k), { renderer } = this;
    const target = (this.#paint = new WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: 8 }));
    this.#painter.uniforms['cells']!.value.set(layout.cols, layout.rows);
    this.#painter.uniforms['size']!.value.set(layout.slabX, layout.slabZ);
    const scene = new Scene(), quad = new Mesh(new PlaneGeometry(1, 1), this.#painter), was = renderer.getRenderTarget();
    quad.frustumCulled = false;
    scene.add(quad);
    renderer.setRenderTarget(target);
    renderer.render(scene, new OrthographicCamera());
    renderer.setRenderTarget(was);
    quad.geometry.dispose();
    return target.texture;
  }

  #clear(): void {
    for (const o of this.root.children) (o as Mesh).geometry.dispose();
    this.root.clear();
    this.#paint?.dispose();
  }

  dispose(): void { this.#clear(); this.#material.dispose(); this.#brass.dispose(); this.#painter.dispose(); }
}

const RIM = 0.045;
/** The slab, square by square: missing squares are sawn right through it and singularities bored into it. */
function slab(layout: Layout, rules: Ruleset): BufferGeometry {
  const { slabX: X, slabZ: Z, rows, cols } = layout, parts: BufferGeometry[] = [], pos: number[] = [], nor: number[] = [], uv: number[] = [];
  const key = (r: number, c: number) => r * 64 + c, gone = new Set(rules.missing.map((s) => key(s.row, s.col))), bored = new Set(rules.blackHoles.map((s) => key(s.row, s.col)));
  const at = (x: number, y: number, z: number, n: readonly [number, number, number], tx = x, tz = z) => { pos.push(x, y, z); nor.push(...n); uv.push(tx / X + 0.5, 0.5 - tz / Z); };
  const up = [0, 1, 0] as const, x1 = X / 2 - RIM, z1 = Z / 2 - RIM;
  const quad = (x0: number, z0: number, xb: number, zb: number) => { for (const [x, z] of [[x0, z0], [x0, zb], [xb, zb], [x0, z0], [xb, zb], [xb, z0]] as const) at(x, 0, z, up); };
  // The frame, then the field in runs of whole squares.
  const fx = layout.width / 2, fz = layout.depth / 2;
  quad(-x1, -z1, x1, -fz); quad(-x1, fz, x1, z1); quad(-x1, -fz, -fx, fz); quad(fx, -fz, x1, fz);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (gone.has(key(r, c))) continue;
    if (!bored.has(key(r, c))) { quad(layout.x(c), layout.z(r), layout.x(c + 1), layout.z(r + 1)); continue; }
    const s = new Shape([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new Vector2((x! * Q) / 2, (y! * Q) / 2))), [mx, mz] = layout.centre({ row: r, col: c });
    s.holes.push(new Path().absarc(0, 0, BORE, 0, 2 * Math.PI));
    const g = new ShapeGeometry(s, 20).rotateX(-Math.PI / 2).translate(mx, 0, mz).toNonIndexed(), p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) at(p.getX(i), 0, p.getZ(i), up);
    g.dispose();
  }
  // A small chamfer and the sides, veneered from the frame's own strip.
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const, k = Math.SQRT1_2;
  corners.forEach(([ax, az], i) => {
    const [bx, bz] = corners[(i + 1) % 4]!, nx = (ax + bx) / 2, nz = (az + bz) / 2;
    const ring = [[RIM, 0, 0], [0, -RIM, 0], [0, -SLAB, MARGIN - 0.14]] as const;
    for (const [lo, n] of [[0, [nx * k, k, nz * k]], [1, [nx, 0, nz]]] as const) {
      const q = (sx: number, sz: number, j: 0 | 1 | 2): void => { const [inset, y, tuck] = ring[j]; at(sx * (X / 2 - inset), y, sz * (Z / 2 - inset), n, sx * (X / 2 - inset - tuck), sz * (Z / 2 - inset - tuck)); };
      const hi = (lo + 1) as 1 | 2;
      q(ax, az, lo); q(bx, bz, lo); q(bx, bz, hi); q(ax, az, lo); q(bx, bz, hi); q(ax, az, hi);
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)).setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)).setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  parts.push(g);
  return g;
}

/** Latches in the middle of the long edges, hinges at the ends of the fold. */
function fittings(layout: Layout): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const z = (s * layout.slabZ) / 2;
    parts.push(soft(1.1, 0.23, 0.05, 0.02).translate(0, -SLAB / 2, z), soft(0.34, 0.11, 0.1, 0.035).translate(0, -SLAB / 2, z + s * 0.05));
    for (const dx of [-0.42, 0.42]) parts.push(new CylinderGeometry(0.035, 0.035, 0.02, 12).rotateX(Math.PI / 2).translate(dx, -SLAB / 2, z + s * 0.03));
    const x = (s * layout.slabX) / 2;
    for (let i = 0; i < 5; i++) parts.push(new CylinderGeometry(0.07, 0.07, 0.25, 14).rotateX(Math.PI / 2).translate(x + s * 0.03, -0.075, (i - 2) * 0.262));
    parts.push(new BoxGeometry(0.02, 0.2, 1.3).translate(x + s * 0.008, -0.17, 0));
  }
  const g = mergeGeometries(parts.map((p) => { const f = p.index ? p.toNonIndexed() : p; if (f !== p) p.dispose(); return f; }));
  return g;
}

// ------------------------------------------------------------ special squares

const BORE = 0.42;
/** A pocket bored into the board, felt at the bottom of the dark, ringed in brass; an enamel line tells the two pairs apart. */
export function pocket(set: number): Object3D {
  const g = new Group(), brass = new MeshStandardMaterial({ color: 0xd2a84c, metalness: 1, roughness: 0.24 });
  const ring = new Mesh(turned([[BORE + 0.075, 0], [BORE + 0.055, 0.024], [BORE - 0.012, 0.024], [BORE - 0.035, 0.006], [BORE - 0.035, -0.08]], 56), brass);
  ring.receiveShadow = true;
  const enamel = new Mesh(turned([[BORE + 0.036, 0.0255], [BORE, 0.0255]], 56), new MeshStandardMaterial({ color: set ? 0x2f7fb8 : 0xe8861c, emissive: set ? 0x1c5a8c : 0xa84a08, emissiveIntensity: 0.55, roughness: 0.25 }));
  const well = new Mesh(turned([[0, -0.33], [0.16, -0.325], [0.34, -0.28], [BORE - 0.03, -0.16], [BORE - 0.03, 0]], 40), new ShaderMaterial({
    vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vP;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.2))) * 43758.5); }
      void main() { float d = length(vP.xz) / ${BORE.toFixed(2)}, felt = h(floor(vP.xz * 190.)); vec3 c = mix(vec3(0.), vec3(.022, .009, .004), smoothstep(.3, 1., d)) * (.6 + .8 * felt);
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
    side: 2,
  }));
  g.add(ring, enamel, well);
  return g;
}

/** Sawn out: the plies of the core show round the hole, and the table's tiles below. */
export function sawn(): Object3D {
  const h = Q / 2, wall = new Mesh(mergeGeometries([0, 1, 2, 3].map((i) => new PlaneGeometry(Q, SLAB, 1, 1).translate(0, -SLAB / 2, -h).rotateY((i * Math.PI) / 2))), new ShaderMaterial({
    vertexShader: 'varying vec3 vP; varying vec3 vN; void main() { vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vP; varying vec3 vN;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.2))) * 43758.5); }
      void main() {
        float y = -vP.y / ${SLAB.toFixed(3)}, u = abs(vN.x) > .5 ? vP.z : vP.x, ply = y * 7., i = floor(ply), end = mod(i, 2.);
        vec3 c = mix(vec3(.56, .35, .16), vec3(.24, .12, .045), end) * (.82 + .3 * h(vec2(floor(u * 90.), i))) * (1. - .6 * smoothstep(.12, 0., fract(ply)));
        if (y < .06) c = vec3(.3, .15, .06);
        float corner = min(${h.toFixed(3)} - abs(u), .2) / .2;
        gl_FragColor = vec4(c * (1. - .72 * y) * (.45 + .55 * corner) * (.62 + .3 * vN.x + .22 * vN.z), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const g = new Group(), dusk = new Mesh(new PlaneGeometry(Q, Q).rotateX(-Math.PI / 2).translate(0, -SLAB + 0.012, 0), new MeshBasicMaterial({ color: 0x0c0603, transparent: true, opacity: 0.45, depthWrite: false }));
  g.add(wall, dusk);
  return g;
}

// -------------------------------------------------------------------- dust

/** A pinch of sawdust where a piece is crushed: one draw, and only while it hangs in the air. */
export class Dust {
  readonly mesh: Points;
  readonly #age = { value: 2 };
  constructor() {
    const g = new BufferGeometry(), n = 34, r = seeded(5), p = new Float32Array(n * 3), v = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const a = r() * 6.283, s = 0.5 + r() * 1.3; p.set([Math.cos(a) * 0.35, 0.06, Math.sin(a) * 0.35], i * 3); v.set([Math.cos(a) * s, 0.7 + r() * 1.5, Math.sin(a) * s, 0.5 + r()], i * 4); }
    g.setAttribute('position', new BufferAttribute(p, 3)).setAttribute('fly', new BufferAttribute(v, 4));
    this.mesh = new Points(g, new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { age: this.#age },
      vertexShader: `attribute vec4 fly; uniform float age; varying float vA;
        void main() { float t = age, slow = (1. - exp(-3.5 * t)) / 3.5; vec3 p = position + vec3(fly.x, 0., fly.z) * slow * 2.; p.y = max(.02, p.y + fly.y * slow * 2.4 - 1.5 * t * t);
          vA = smoothstep(.8, .35, t); vec4 e = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * e; gl_PointSize = 32. * fly.w * projectionMatrix[1][1] / -e.z; }`,
      fragmentShader: `varying float vA; void main() { float d = length(gl_PointCoord - .5); gl_FragColor = vec4(.36, .19, .08, vA * smoothstep(.5, .15, d));
        #include <colorspace_fragment>
      }`,
    }));
    this.mesh.visible = this.mesh.frustumCulled = false;
  }
  puff(x: number, z: number): void { this.mesh.position.set(x, 0, z); this.#age.value = 0; this.mesh.visible = true; }
  update(dt: number): boolean { if (!this.mesh.visible) return false; this.#age.value += dt; return (this.mesh.visible = this.#age.value < 0.8); }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as ShaderMaterial).dispose(); }
}
