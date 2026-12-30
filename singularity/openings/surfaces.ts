/** Ten things the board could lie on. Each is worked out in the shader in the ground's own units (a square of the board is about one). */
import { AdditiveBlending, Color, Group, Mesh, MeshStandardMaterial, PlaneGeometry, Vector2, type IUniform } from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import type { Surface } from '../src/opening/scene';

export interface Idea {
  id: string; name: string; about: string; emblem: string;
  /** The name, the small print and the hairlines on the first screen. */
  ink: string; soft: string; line: string;
  /** How much of the ground the first screen shows, in squares, and how far it is held back behind the emblem. */
  tall: number; dim: number; /** How far the light reaches there, as a part of the screen. */ reach?: number;
  surface: Surface; uniforms: { uPool: IUniform<Vector2>; uTrim: IUniform<number> };
}

const NOISE = `
  varying vec2 vG; uniform vec2 uPool; uniform float uTrim; uniform vec3 uBack; float gHeight; float gRough;
  float gH(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float gN(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(gH(i), gH(i + vec2(1, 0)), f.x), mix(gH(i + vec2(0, 1)), gH(i + 1.), f.x), f.y); }
  float gF(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * gN(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7; a *= .5; } return s; }
  vec3 gCell(vec2 p) { vec2 n = floor(p); float a = 9., b = 9., id = 0.; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 c = n + vec2(i, j); vec2 o = c + .15 + .7 * vec2(gH(c), gH(c + 41.3)) - p; float d = dot(o, o); if (d < a) { b = a; a = d; id = gH(c + 7.7); } else if (d < b) b = d; } return vec3(sqrt(a), sqrt(b), id); }
  float gLine(float d, float w, float px) { return smoothstep(w + px, w - px * .2, abs(d)) * min(1., w * 2. / px + .25); }
  // Wood along x: long fibres, and slow bands of colour.
  float gGrain(vec2 p, float seed) { float w = gN(vec2(p.x * .22, p.y * .9) + seed) * 2.2; return .5 * gN(vec2(p.x * .35, p.y * 5. + w * 2.4) + seed) + .3 * gN(vec2(p.x * .9, p.y * 21. + w * 4.) + seed * 2.) + .2 * gN(vec2(p.x * 2.2, p.y * 70.) + seed * 3.); }
`;
const c = (hex: number): string => { const k = new Color(hex); return `vec3(${k.r.toFixed(4)},${k.g.toFixed(4)},${k.b.toFixed(4)})`; };

interface Ground { back: number; look: string; rough: number; metal?: string; bump?: number; env?: number; /** How much of the lamp shows in the surface itself. */ shine?: number; /** How plainly it mirrors what stands on it. */ mirror?: number; pool?: readonly [number, number]; fog?: readonly [number, number]; sun?: readonly [number, number]; sky?: readonly [number, number, number] }

function ground(g: Ground): Pick<Idea, 'surface' | 'uniforms'> {
  const uniforms = { uPool: { value: new Vector2(...(g.pool ?? [9, 34])) }, uTrim: { value: 1 }, uBack: { value: new Color(g.back) } };
  const surface: Surface = {
    back: g.back, fog: g.fog ?? [30, 58], sun: g.sun ?? [0xfff0dc, 2.6], sky: g.sky ?? [0xfff6ea, 0x5a4a3c, 1.15],
    make: (tier) => {
      const root = new Group(), mat = new MeshStandardMaterial({ roughness: g.rough, envMapIntensity: g.env ?? 0 }), floor = new Mesh(new PlaneGeometry(400, 400).rotateX(-Math.PI / 2), mat);
      mat.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, uniforms);
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position.xz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}\nvec3 gLook(vec2 p, float px, inout float metal) { ${g.look} }`)
          .replace('#include <map_fragment>', 'gHeight = 0.; gRough = 0.; float gMetal = 0.; diffuseColor.rgb = max(gLook(vG, max(length(dFdx(vG)), length(dFdy(vG))) + 1e-5, gMetal), 0.);')
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + gRough, .05, 1.);')
          .replace('#include <normal_fragment_maps>', g.bump ? `#include <normal_fragment_maps>
            { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), rx = cross(sy, normal), ry = cross(normal, sx); float det = dot(sx, rx); normal = normalize(abs(det) * normal - sign(det) * (dFdx(gHeight) * rx + dFdy(gHeight) * ry) * ${g.bump.toFixed(4)}); }` : '#include <normal_fragment_maps>')
          .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\nmaterial.specularColor *= ${(g.shine ?? .3).toFixed(3)} + gMetal; `)
          // The light falls on the board and is lost towards the edges of the table.
          .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, uBack, smoothstep(uPool.x, uPool.y, length(vG)));\n#include <opaque_fragment>');
      };
      floor.receiveShadow = true;
      root.add(floor);
      let glass: Reflector | null = null;
      if (g.mirror && tier !== 'low') {
        glass = new Reflector(new PlaneGeometry(60, 60), { textureWidth: 1024, textureHeight: 1024, multisample: 4, clipBias: 0.003, shader: {
          name: 'polish', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, back: { value: new Color(g.back) }, full: { value: g.mirror } },
          vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; varying vec2 vP; void main() { vUv = textureMatrix * vec4(position, 1.); vP = position.xy; vec4 w = modelMatrix * vec4(position, 1.); vW = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
          // Only what stands on the table is added; the further down in the polish, the more it is smeared.
          fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 back; uniform float full; varying vec4 vUv; varying vec3 vW; varying vec2 vP;
            void main() { vec2 u = vUv.xy / vUv.w; vec3 s = vec3(0.); for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) s += texture2D(tDiffuse, u + vec2(i, j) * .0011).rgb; s = max(s / 25. - back * 1.02, 0.);
              float f = pow(1. - clamp(normalize(vW).y, 0., 1.), 2.4); gl_FragColor = vec4(s * full * (.2 + .8 * f) * smoothstep(26., 14., length(vP)), 1.); 
              #include <colorspace_fragment>
            }` } });
        const m = glass.material as import('three').ShaderMaterial;
        m.transparent = true; m.blending = AdditiveBlending; m.depthWrite = false; m.fog = false;
        glass.rotateX(-Math.PI / 2); glass.position.y = 0.004; root.add(glass);
      }
      return { root, dispose: () => { floor.geometry.dispose(); mat.dispose(); if (glass) { glass.geometry.dispose(); glass.dispose(); } } };
    },
  };
  return { surface, uniforms };
}

const LEATHER = (deep: number, high: number) => `
  vec2 q = p * 3.4 + (gF(p * 1.3) - .5) * 1.4; vec3 k = gCell(q); vec3 k2 = gCell(q * 2.7 + 9.); float seen = smoothstep(.16, .03, px);
  float crease = smoothstep(.0, .26, k.y - k.x), small = smoothstep(0., .34, k2.y - k2.x);
  gHeight = (crease * .7 + small * .3) * seen; gRough = (1. - crease) * .15 * seen;
  float worn = gF(p * .16 + 2.) * .75 + gF(p * .7 + 8.) * .25;
  vec3 col = mix(${c(deep)}, ${c(high)}, smoothstep(.05, .95, worn));
  return col * mix(.92, .70 + .24 * crease + .10 * small + .05 * k.z, seen);`;

/** Fine double lines round the board, stepped at the corners. */
const TRIM = (color: number) => `
  { vec2 a = abs(p); float o = min(max(a.x - 9.6, a.y - 8.6), max(a.x - 8.6, a.y - 9.6)); float l = max(gLine(o, .045, px), max(gLine(o - .34, .02, px), gLine(o + 0.24, .012, px) * .7)) * uTrim; col = mix(col, ${c(color)}, l); metal = max(metal, l); }`;

const gold = { ink: '#f0d59f', soft: '#ecd3a0', line: '#c9a46a' };
export const IDEAS: readonly Idea[] = [
  { id: 'leather', name: 'Tobacco leather', about: "The brown of the original title film, as a real hide on a desk. Closest to what you had.", emblem: 'gold-brown', ...gold, tall: 13, dim: .25,
    ...ground({ back: 0x1a110a, rough: .5, bump: .05, env: .2, shine: .8, look: LEATHER(0x3f2816, 0x5b3a20) }) },
  { id: 'lacquer', name: 'Black lacquer', about: 'A polished black table that mirrors the pieces, with fine gold lines let in round the board.', emblem: 'bright-black', ink: '#f6dba0', soft: '#f0d59c', line: '#d9b06a', tall: 15, dim: .1,
    ...ground({ back: 0x060505, rough: .4, env: .04, shine: .1, mirror: .8, sky: [0xfff6ea, 0x3a332c, 1.15], look: `vec3 col = ${c(0x100e0d)} * (.9 + .2 * gF(p * .5)); ${TRIM(0xe0b468)} return col;` }) },
  { id: 'burl', name: 'Walnut burl', about: 'The swirling figured veneer of a 1930s cabinet, darker than the board so the board stands out.', emblem: 'bright-black', ...gold, tall: 12, dim: .4,
    ...ground({ back: 0x100805, rough: .45, env: .06, shine: .35, mirror: .2, look: `
      vec2 w = p * .30; vec2 a = vec2(gF(w + 1.7), gF(w + 9.2)) - .5, b = vec2(gF(w * 1.7 + a * 2.6 + 4.), gF(w * 1.7 + a * 2.6 + 13.)) - .5;
      vec3 eye = gCell(p * .8 + b * 2.4); float pull = exp(-eye.x * eye.x * 7.) * step(.45, eye.z);
      float flow = gF(w * 1.5 + b * 2.2) + pull * .22, ring = .5 + .5 * sin(flow * 74.), fine = .5 + .5 * sin(flow * 212. + b.x * 20.); float f1 = smoothstep(.10, .03, px), f2 = smoothstep(.035, .01, px); ring = mix(.5, ring, f1); fine = mix(.5, fine, f2);
      float fib = mix(gN(p * 30. + b * 60.), .5, smoothstep(.02, .06, px)), glow = gF(p * .55 + b * 3. + 20.);
      vec3 col = mix(${c(0x3a1d0e)}, ${c(0x82502a)}, smoothstep(.28, .72, glow)); col *= .62 + .42 * ring + .16 * fine + .12 * fib; col = mix(col, ${c(0x1a0b06)}, smoothstep(.16, .03, eye.x) * step(.45, eye.z) * .85); return col * .7;` }) },
  { id: 'portoro', name: 'Black and gold marble', about: 'Portoro, the black marble with gold veins found in the great hotels. Polished, with soft reflections.', emblem: 'bright-black', ink: '#f6dba0', soft: '#f0d59c', line: '#d9b06a', tall: 13, dim: .7,
    ...ground({ back: 0x070606, rough: .4, env: .04, shine: .12, mirror: .5, look: `
      vec2 q = mat2(.82, .57, -.57, .82) * p * vec2(.16, .34); vec2 a = vec2(gF(q * 1.3 + 3.), gF(q * 1.3 + 17.)) - .5;
      float v1 = abs(gF(q + a * 1.9) - .5), v2 = abs(gF(q * 2.3 + a * 2.6 + 30.) - .49), some = smoothstep(.44, .7, gF(q * .8 + 50.)), lace = gF(p * 1.8 + a * 6.);
      float e = px * .4, vein = smoothstep(.020 + e, .0, v1) * (.35 + .65 * lace) * some, thin = smoothstep(.009 + e, .0, v2) * some * .6, cloud = smoothstep(.12, .0, v1) * some * .16;
      vec3 col = ${c(0x0d0b0b)} * (.8 + .6 * lace); col = mix(col, ${c(0x7d5a2c)}, cloud); col = mix(col, ${c(0xd9ac62)}, clamp(vein + thin, 0., 1.)); col = mix(col, ${c(0xe9dcc4)}, smoothstep(.004 + e * .4, .0, v2) * some * .35); return col;` }) },
  { id: 'ivory', name: 'Ivory shagreen', about: 'The light one: pale shagreen, the pebbled skin deco furniture was covered in, with black and gold.', emblem: 'ink-coal', ink: '#241b14', soft: '#43331f', line: '#4a3a2a', tall: 13, dim: 0,
    ...ground({ back: 0xcabb9d, rough: .6, bump: .035, env: 0, pool: [12, 44], fog: [36, 74], shine: .15, sun: [0xfff2e0, 1.95], sky: [0xffffff, 0xb8a88c, 1.15], look: `
      vec2 q = p * 4.2; vec3 k = gCell(q); float seen = smoothstep(.16, .03, px), bead = smoothstep(.62, .1, k.x); gHeight = bead * seen;
      float tone = gF(p * .5 + 4.); vec2 a = abs(p); float seam = min(abs(fract(p.x / 9. + .5) - .5), abs(fract(p.y / 9. + .5) - .5)) * 9.;
      vec3 col = mix(${c(0xc6b693)}, ${c(0xddd0b4)}, clamp(tone * 1.5 - .25, 0., 1.)); col *= mix(.97, .87 + .16 * bead, seen); return col * (1. - .16 * smoothstep(.05 + px, .0, seam));` }) },
  { id: 'midnight', name: 'Midnight and silver', about: 'Deep blue velvet, brushed a little this way and that, with the emblem in silver.', emblem: 'silver-navy', ink: '#e8edf4', soft: '#d6deea', line: '#aeb8c8', tall: 14, dim: .15,
    ...ground({ back: 0x070b16, rough: 1, shine: 0, sun: [0xfff4e6, 2.6], sky: [0xeaf0ff, 0x2c3550, 1.2], look: `
      float nap = gN(p * vec2(.16, .22) + gN(p * .11) * 2.), hair = mix(gN(p * 55.), .5, smoothstep(.01, .035, px)), brush = gN(vec2(p.x * .35 + p.y * .12, p.y * 2.4 - p.x * .5)) * .6 + gN(vec2(p.x * .8, p.y * 7. - p.x * 1.4)) * .4;
      return mix(${c(0x0f1938)}, ${c(0x1d2c58)}, nap * .7 + brush * .3) * (.84 + .3 * hair);` }) },
  { id: 'oxblood', name: 'Oxblood leather', about: 'The dark red of a club armchair. It makes the pale wood glow.', emblem: 'gold-wine', ...gold, tall: 13, dim: .25,
    ...ground({ back: 0x16070a, rough: .48, bump: .05, env: .2, shine: .8, look: LEATHER(0x42100f, 0x5f1a18) }) },
  { id: 'sunburst', name: 'Sunburst parquet', about: 'Rays of dark and darker wood, parted by brass, running out from under the board.', emblem: 'bright-black', ...gold, tall: 17, dim: .62,
    ...ground({ back: 0x0f0805, rough: .45, env: .06, shine: .3, mirror: .16, look: `
      float r = length(p), a = atan(p.y, p.x) / 6.28318 * 36. + .5, i = floor(a), o = (fract(a) - .5), t = mod(i, 2.); float h = i * 17.4 / 100.; vec2 q = vec2(r, o * r * .1745 * 2.6 + i * 3.7);
      float g = gGrain(q, i * 1.3); vec3 col = mix(mix(${c(0x2a150c)}, ${c(0x4a2817)}, g), mix(${c(0x5a3218)}, ${c(0x8a5630)}, g), t);
      float side = (.5 - abs(o)) * r * .1745; float brass = gLine(side, .018, px); brass = max(brass, gLine(r - 10.4, .05, px) * uTrim); brass = max(brass, gLine(r - 10.8, .02, px) * uTrim);
      col = mix(col, ${c(0xc99a55)}, brass * .9); metal = brass; return col;` }) },
  { id: 'fans', name: 'Black and brass fans', about: 'The fan pattern of a 1920s hotel lobby, in brass lines on black stone. The most openly Art Deco.', emblem: 'bright-black', ink: '#f6dba0', soft: '#f0d59c', line: '#d9b06a', tall: 15, dim: .92,
    ...ground({ back: 0x070606, rough: .4, env: .04, shine: .14, mirror: .34, look: `
      vec2 q = p / 3.; float r = floor(q.y * 2.), id = 0.; vec2 m = vec2(0.); float d = 9.;
      for (int k = 0; k < 2; k++) { float rr = r + float(k), sh = .5 * mod(rr, 2.); vec2 ce = vec2(floor(q.x - sh + .5) + sh, rr * .5); float dd = length(q - ce); if (dd <= .5) { d = dd; m = q - ce; id = gH(ce * 7.1); break; } }
      float e = px / 3., l = gLine(d - .488, .009, e); l = max(l, gLine(d - .40, .005, e)); l = max(l, gLine(d - .30, .005, e)); l = max(l, gLine(d - .19, .005, e)); l = max(l, smoothstep(.055 + e, .05 - e, d));
      float an = atan(m.x, m.y) / .3491, sp = abs(fract(an) - .5); l = max(l, gLine((.5 - sp) * .3491 * d, .0035, e) * smoothstep(.19, .2, d) * .8);
      vec3 col = ${c(0x131110)} * (.7 + .5 * gF(p * 1.2) + .35 * id); float far = smoothstep(.03, .14, e); col = mix(col, ${c(0xb98a48)}, l * mix(.62, .36, far)); metal = l; return col;` }) },
  { id: 'dark', name: 'A light in the dark', about: 'No table at all: one warm lamp on the board, and the pieces come in out of the black.', emblem: 'copper-black', ink: '#f0cba8', soft: '#e8bd98', line: '#c08a62', tall: 14, dim: 0, reach: .62,
    ...ground({ back: 0x050403, rough: .9, shine: .1, pool: [3.5, 15], fog: [25, 43], sun: [0xffe2ba, 3], sky: [0xffe9d0, 0x2a1d14, .85], look: `return ${c(0x3a2718)} * (.88 + .24 * gF(p * 2.2)) * (.94 + .12 * mix(gN(p * 40.), .5, smoothstep(.01, .05, px)));` }) },
];
