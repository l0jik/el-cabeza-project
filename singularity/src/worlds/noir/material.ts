/** The shaders of the city: what every kind of surface looks like, near and far, dry, wet and mirrored in the street. */
import {
  BackSide, Color, MeshStandardMaterial, ShaderMaterial, UniformsLib, UniformsUtils, Vector2, Vector4,
  type IUniform, type Texture,
} from 'three';
import { Q } from '../../scene/layout';

export const HITS = 4;

export interface Shared extends Record<string, IUniform> {
  time: IUniform<number>;
  /** Half the board's slab. */
  slab: IUniform<Vector2>;
  size: IUniform<Vector2>;
  /** Lamplight on the ground, and the half width of the square it covers. */
  pools: IUniform<Texture | null>;
  reach: IUniform<number>;
  grain: IUniform<Texture | null>;
  print: IUniform<Texture | null>;
  special: IUniform<Texture | null>;
  /** 1 lit as ever, less when the room is dimmed; and lightning. */
  dim: IUniform<number>;
  flash: IUniform<number>;
  /** The car: where it is, which way it points, and how much of it is there. */
  car: IUniform<Vector4>;
  carOn: IUniform<number>;
  hits: IUniform<Vector4[]>;
}

export const makeShared = (): Shared => ({
  time: { value: 0 }, slab: { value: new Vector2() }, size: { value: new Vector2() }, pools: { value: null }, reach: { value: 1 }, grain: { value: null },
  print: { value: null }, special: { value: null }, dim: { value: 1 }, flash: { value: 0 }, car: { value: new Vector4(0, 0, 1, 0) }, carOn: { value: 0 },
  hits: { value: Array.from({ length: HITS }, () => new Vector4(0, 0, -99, 0)) },
});

export const NOISE = `
  float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float n1(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.), f.x), f.y); }
  /** How much of a repeating pattern can still be told apart; its mean takes over beyond. */
  float seen(float w) { return 1. - smoothstep(.3, .8, w); }`;
/** Whatever stands between the eye and the board steps aside. Wants a uniform vec2 slab. */
export const HIDES = `
  bool hides(vec3 p) {
    vec3 d = p - cameraPosition, b = vec3(slab.x + .15, .95, slab.y + .15), o = cameraPosition - vec3(0., .95, 0.);
    if (length(d) < 1.2) return true;
    vec3 a = (-b - o) / d, c = (b - o) / d, lo = min(a, c), hi = max(a, c);
    float near = max(lo.x, max(lo.y, lo.z)), far = min(hi.x, min(hi.y, hi.z));
    if (near < 1.001 || far < near) return false;
    float deep = (far - near) * length(d);
    return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) < smoothstep(.05, 1.3, deep);
  }`;
/** Rain falling into water: rings that open and fade, one to a cell, never twice in the same place. */
export const DROPS = `
  float drops(vec2 p, float scale, float w) {
    vec2 g = p * scale, c = floor(g); float t = time * .9 + h1(c) * 7., n = floor(t), a = fract(t);
    vec2 o = .3 + .4 * vec2(h1(c + n * 1.7), h1(c - n * 2.3)); float d = length(g - c - o), r = a * .3;
    return (1. - smoothstep(0., .035 + w * scale, abs(d - r))) * (1. - a) * (1. - a) * step(h1(c + n), .55);
  }`;

const COMMON = `
  uniform float time, reach, dim, flash; uniform vec2 slab; uniform sampler2D pools, print;
  ${NOISE}
  ${HIDES}
  float lamplight(vec2 p) { return texture2D(pools, p / reach * .5 + .5).r; }`;

/** Pieces, cars, the elevated line: geometry from mason.ts. */
const SURFACE = `
  void surface(vec4 cell, float tint, inout vec3 base, inout float rough, inout float metal, inout vec3 glow) {
    int kind = int(cell.z + .5); vec2 uv = cell.xy; float seed = cell.w;
    base = vec3(tint); rough = .82; metal = 0.;
    if (kind == 1) {
      vec2 b = uv / vec2(.064, .024); b.x += .5 * mod(floor(b.y), 2.);
      vec2 w = fwidth(b), f = abs(fract(b) - .5); float k = seen(max(w.x, w.y));
      float mortar = 1. - smoothstep(.42 - w.x, .46, f.x) * 1. ; mortar = min(mortar, 1. - smoothstep(.36 - w.y, .44, f.y));
      base *= mix(1., mix(.45, .7 + .9 * h1(floor(b)), mortar), k);
    } else if (kind == 2) {
      vec2 b = uv / vec2(.145, .0725); b.x += .5 * mod(floor(b.y), 2.);
      vec2 w = fwidth(b), f = abs(fract(b) - .5); float k = seen(max(w.x, w.y) * .7);
      float joint = max(smoothstep(.47 - w.x, .5, f.x), smoothstep(.45 - w.y, .5, f.y));
      base *= mix(.97, (.9 + .16 * h1(floor(b))) * (1. - .38 * joint), k);
    } else if (kind == 3) {
      vec2 w = fwidth(uv), e = min(uv, 1. - uv); float k = seen(max(w.x, w.y) * 1.6);
      float frame = 1. - smoothstep(.07, .07 + w.x, min(e.x, min(e.y, abs(uv.y - .52) + .035)));
      float lit = step(1., seed), s = fract(seed);
      base = mix(vec3(.008), vec3(tint), frame * k); rough = mix(.12, .7, frame); metal = .2 * (1. - frame);
      if (lit > .5) {
        float tone = mix(.8, 1.9, fract(s * 7.3)), down = fract(s * 13.7) < .4 ? mix(.35, .8, fract(s * 31.)) : 0.;
        float slats = smoothstep(.22, .42, abs(fract(uv.y * 11.) - .5)), drawn = step(down, uv.y);
        float v = mix(.9 + .35 * uv.y, mix(.5, slats, seen(w.y * 11.)) * .95, drawn);
        if (fract(s * 57.) < .22) {
          vec2 q = (uv - vec2(mix(.35, .65, fract(s * 91.)), 0.)) * vec2(1., 1.24);
          float who = length(q - vec2(0., .44)) - .115; who = min(who, length(q * vec2(1., .8) - vec2(0., -.02)) - .3);
          if (fract(s * 23.) < .55) who = min(who, min(max(abs(q.x) - .22, abs(q.y - .5) - .022), max(abs(q.x) - .11, abs(q.y - .56) - .07)));
          v *= smoothstep(-.02, .03, who);
        }
        glow = vec3(v * tone * (1. - frame * .92 * k));
      } else if (fract(s * 5.) < .5) base += .02 * smoothstep(.2, .4, abs(fract(uv.y * 11.) - .5)) * seen(w.y * 11.) * (1. - frame);
    } else if (kind == 4) {
      vec2 w = fwidth(uv); float m = abs(fract(uv.x) - .5), bar = smoothstep(.455 - w.x, .47, m) + smoothstep(.77, .79, uv.y) * (1. - smoothstep(.81, .83, uv.y));
      base = mix(vec3(.01), vec3(.1), min(bar, 1.)); rough = .12;
      if (seed >= 1.) {
        float goods = .16 + .3 * h1(vec2(floor(uv.x * 5.), seed)) * step(.3, h1(vec2(floor(uv.x * 5.), seed + 3.)));
        glow = vec3((.9 + 1.1 * uv.y) * mix(.25, 1., smoothstep(goods - .02, goods + .03, uv.y)) * (1. - .9 * min(bar, 1.)));
      }
    } else if (kind == 5) {
      float g = n1(uv * 9.) * .6 + n1(uv * 31.) * .4, wet = smoothstep(.45, .8, n1(uv * 3.1 + 7.) * .75 + .25 * g);
      base *= (.8 + .4 * g) * (1. - .3 * wet); rough = mix(.8, .3, wet);
      base *= 1. - .3 * smoothstep(.02, .0, abs(fract(uv.x * 2.) - .5)) ;
    } else if (kind == 6) {
      vec2 q = (uv - .5) * 2.; float r = length(q), a = fract(atan(q.x, q.y) / 6.2832 + 1.), w = fwidth(r);
      float tick = step(.72, r) * step(abs(fract(a * 12. + .5) - .5), .07), minute = abs(a - .8333), hour = abs(a - .9861);
      float hand = max(step(minute * r, .013) * step(r, .74), step(hour * r, .018) * step(r, .48));
      float face = 1. - smoothstep(.93, .93 + w, r);
      base = vec3(mix(.02, .8, face)); glow = vec3(face * 1.25 * (1. - max(tick, hand)));
    } else if (kind == 7) {
      float t = texture2D(print, uv).r, buzz = .93 + .07 * sin(time * 61.) * step(.97, n1(vec2(time * 1.7, 3.))) - .5 * step(.985, n1(vec2(time * 2.3, 9.)));
      base = vec3(.012); rough = .4; glow = (vec3(1., .012, .01) * (t * 3.2 + .05) + vec3(1., .42, .34) * smoothstep(.75, 1., t) * .8) * buzz;
    } else if (kind == 8) {
      base = texture2D(print, uv).rgb * tint; glow = base * .22;
    } else if (kind == 9) {
      glow = vec3(tint * 1.3);
    } else if (kind == 10) {
      float pane = smoothstep(1.17, 1.19, uv.y) * (1. - smoothstep(1.41, 1.44, uv.y)) * smoothstep(.03, .05, abs(uv.x - seed));
      base = mix(vec3(tint), vec3(.004), pane); rough = mix(.25, .06, pane); metal = .35;
    } else if (kind == 11) {
      rough = .34; metal = .25;
    } else if (kind == 12) {
      glow = vec3(.3);
    }
  }`;

/** The rest of the city: plain boxes whose windows, piers and cornices are drawn here. look: style, seed, tone, share of windows lit. */
const FACADE = `
  void facade(vec3 q, vec3 n, vec3 size, vec4 look, float foot, inout vec3 base, inout float rough, inout vec3 glow) {
    float style = look.x, seed = look.y, tone = look.z; rough = .86;
    if (n.y > .5) {
      vec2 e2 = size.xz * .5 - abs(q.xz); float e = min(e2.x, e2.y), g = n1(q.xz * 7. + seed * 91.) * .6 + n1(q.xz * 29.) * .4, wet = smoothstep(.45, .85, n1(q.xz * 1.7 + seed * 37.));
      base = vec3(mix(.028, .1, fract(seed * 7.)) * (.75 + .5 * g) * (1. - .35 * wet)); rough = mix(.85, .3, wet);
      float w = fwidth(e); base = mix(base, vec3(.004), (1. - smoothstep(.09, .13, e)) * .8); base = mix(base, vec3(tone * .9 + .03), 1. - smoothstep(.05, .05 + w, e));
      return;
    }
    if (style > 3.5) { base = vec3(tone * .6); return; }
    bool side = abs(n.x) > .5; float wide = side ? size.z : size.x, u = (side ? q.z : q.x) + wide * .5, bays = max(1., floor(wide / .25 + .5));
    vec2 c = vec2(u / wide * bays, q.y / .25), id = floor(c) + vec2(side ? 40. : 0., n.x + n.z > 0. ? 0. : 60.), f = fract(c), w = fwidth(c);
    float k = seen(max(w.x, w.y) * .8), top = size.y - q.y, trim = min(.62, tone * 1.5 + .06);
    vec2 lo = vec2(.27, .2), hi = vec2(.73, .8);
    if (style > 1.5 && style < 2.5) { lo = vec2(.2, .3); hi = vec2(.8, .92); } else if (style > 2.5) { lo = vec2(.1, .22); hi = vec2(.9, .86); }
    vec2 in2 = smoothstep(lo - w * .5, lo + w * .5, f) * (1. - smoothstep(hi - w * .5, hi + w * .5, f)); float win = in2.x * in2.y;
    float wall = tone * (.86 + .28 * n1(vec2(u * 3., q.y * 1.3) + seed * 50.));
    // Piers run up unbroken between the windows, or a sill catches the moon below each.
    float line = style > 1.5 ? (1. - in2.x) * .35 : (step(lo.y - .1, f.y) - step(lo.y, f.y)) * step(lo.x - .06, f.x) * step(f.x, hi.x + .06) * .9;
    wall = mix(wall, trim, line * k); if (style > 1.5 && style < 2.5) wall *= mix(1., .55, in2.x * (1. - in2.y) * k);
    wall *= 1. - .5 * k * in2.x * smoothstep(hi.y + .1, hi.y, f.y) * step(hi.y, f.y);
    float r = h1(id + seed * 173.), floorLit = step(h1(vec2(id.y, seed * 91.)), style > 1.5 ? .12 : .03), lit = step(r, mix(look.w, .8, floorLit));
    float up = (f.y - lo.y) / (hi.y - lo.y), blind = mix(.6, smoothstep(.2, .4, abs(fract(up * 6.) - .5)), seen(w.y * 9.)), tint2 = mix(.4, 1., fract(r * 77.));
    base = vec3(mix(wall, .006, win * mix(.7, 1., k)));
    glow = vec3(win * mix(look.w * .7, lit * tint2 * mix(1., blind, step(.35, fract(r * 191.))), k)) * .8;
    rough = mix(.86, .2, win * k);
    if (foot < .01 && c.y < 1.) {
      float shop = step(.35, h1(vec2(floor(c.x / 3.), seed * 71.))), pane = step(.12, f.y) * step(f.y, .74) * smoothstep(.44, .42, abs(f.x - .5));
      base = vec3(mix(trim * .5, .01, pane)); glow = vec3(shop * pane * (.5 + .5 * f.y) * .85);
    }
    float a = fwidth(q.y);
    if (top < .13) { glow *= 0.; base = vec3(trim * (top < .035 + a ? 1.15 : top < .06 ? .15 : .7)); }
  }`;

const STREET_GLOW = 'float street = lamplight(at.xz) * exp(-max(at.y, 0.) * 1.15);';

const bind = (shader: { uniforms: Record<string, IUniform> }, shared: Shared) => Object.assign(shader.uniforms, shared);

/** Patches the standard material: `vertex` declares and sets varyings, `paint` sets base, rough, metal and glow. */
function patched(shared: Shared, key: string, o: { vertex: [string, string]; declare: string; paint: string; opts?: ConstructorParameters<typeof MeshStandardMaterial>[0]; post?: string }): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 1, ...o.opts });
  m.onBeforeCompile = (s) => {
    bind(s, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${o.vertex[0]}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vertex[1]}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}\n${o.declare}`)
      .replace('#include <color_fragment>', `vec3 base = vec3(1.), glow = vec3(0.); float rough = 1., metal = 0.;\n${o.paint}\ndiffuseColor.rgb = base;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += glow;')
      .replace('#include <opaque_fragment>', `${o.post ?? ''}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `noir-${key}`;
  return m;
}

/** The mirror image in the wet street: the same surfaces, plainly lit, upside down under the ground. */
function mirrored(shared: Shared, vertex: [string, string], declare: string, paint: string): ShaderMaterial {
  return new ShaderMaterial({
    side: BackSide, fog: true, uniforms: Object.assign(UniformsUtils.clone(UniformsLib.fog), shared),
    vertexShader: `
      #include <fog_pars_vertex>
      ${vertex[0]}
      varying vec3 vAt; varying vec3 vN;
      void main() {
        vec3 transformed = position; mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
          m = m * instanceMatrix;
        #endif
        ${vertex[1]}
        vec4 w = m * vec4(transformed, 1.); vAt = w.xyz; vN = normalize(mat3(m) * normal);
        w.y = -w.y - .012;
        vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <fog_pars_fragment>
      ${COMMON}
      varying vec3 vAt; varying vec3 vN; ${declare}
      void main() {
        if (vAt.y < -.01) discard;
        vec3 base = vec3(1.), glow = vec3(0.), at = vAt; float rough = 1., metal = 0.;
        ${paint}
        float sun = max(0., dot(normalize(vN), normalize(vec3(-7., 11., 5.))));
        gl_FragColor = vec4((base * (.12 + .8 * sun + 1.6 * street) + glow * 1.25) * exp(-max(vAt.y, 0.) * .16) * mix(dim, 1., step(max(abs(vAt.x) - slab.x, abs(vAt.z) - slab.y), 0.)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

// A number of a thing's own that others are made from goes to the pixels flat. Blended from corner to corner it comes out a little different at each, and h1 makes of that another window: lit, dark, with blinds and without, all in one.
const CELL: [string, string] = ['attribute float tint; attribute vec4 cell; varying float vTint; varying vec2 vCell; flat varying vec2 vOwn; varying vec3 vWorld;', 'vTint = tint; vCell = cell.xy; vOwn = cell.zw; vec4 whole = vec4(position, 1.);\n#ifdef USE_INSTANCING\nwhole = instanceMatrix * whole;\n#endif\nvWorld = (modelMatrix * whole).xyz;'];
const CELL_IN = `varying float vTint; varying vec2 vCell; flat varying vec2 vOwn;\n${SURFACE}`;
const BLOCK: [string, string] = ['attribute vec4 look; flat varying vec4 vLook; flat varying vec3 vSize; varying vec3 vQ, vFace, vWorld;', `
  vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vLook = look; vQ = position * vSize; vFace = normal; vWorld = (instanceMatrix * vec4(position, 1.)).xyz;`];
const BLOCK_IN = `flat varying vec4 vLook; flat varying vec3 vSize; varying vec3 vQ, vFace;\n${FACADE}`;

export function masonry(shared: Shared, scenery = false): MeshStandardMaterial {
  return patched(shared, `mason-${scenery}`, {
    vertex: CELL, declare: `varying vec3 vWorld;\n${CELL_IN}`,
    paint: `vec3 at = vWorld; ${scenery ? 'if (hides(at)) discard;' : ''}
      surface(vec4(vCell, vOwn), vTint, base, rough, metal, glow); ${STREET_GLOW} glow += base * street * ${scenery ? '1.6' : '.55'}; glow *= ${scenery ? 'dim' : '1.'};`,
  });
}
export const masonryMirror = (shared: Shared): ShaderMaterial => mirrored(shared, [CELL[0].replace('varying vec3 vWorld;', ''), 'vTint = tint; vCell = cell.xy; vOwn = cell.zw;'], CELL_IN, `surface(vec4(vCell, vOwn), vTint, base, rough, metal, glow); ${STREET_GLOW}`);

export function blocks(shared: Shared): MeshStandardMaterial {
  return patched(shared, 'blocks', {
    vertex: BLOCK, declare: `varying vec3 vWorld;\n${BLOCK_IN}`,
    paint: `vec3 at = vWorld; if (hides(at)) discard;
      facade(vQ, vFace, vSize, vLook, at.y - vQ.y, base, rough, glow); ${STREET_GLOW} glow += base * street * 2.2;`,
    post: 'outgoingLight *= dim;',
  });
}
export const blocksMirror = (shared: Shared): ShaderMaterial => mirrored(shared, [BLOCK[0].replace(', vWorld', ''), BLOCK[1].replace(/vWorld = .*?;$/, '')], BLOCK_IN,
  `facade(vQ, normalize(vFace), vSize, vLook, at.y - vQ.y, base, rough, glow); ${STREET_GLOW}`);

/** Everything underfoot in one plane: the board's own little streets, the avenue round it, and the city's grid beyond. */
export function ground(shared: Shared, mirror: boolean): MeshStandardMaterial {
  const q = Q.toFixed(4);
  return patched(shared, `ground-${mirror}`, {
    opts: { transparent: true, envMapIntensity: 0.6 },
    vertex: ['varying vec3 vWorld;', 'vWorld = position;'],
    declare: `
      varying vec3 vWorld; uniform vec2 size; uniform sampler2D grain, special; uniform vec4 car; uniform float carOn; uniform vec4 hits[${HITS}];
      float band(float d, float w) { float a = fwidth(d) + 1e-5; return 1. - smoothstep(w - a * .5, w + a * .5, abs(d)); }
      ${DROPS}
      float glyph(vec2 q, float i, vec2 dx, vec2 dy) {
        if (max(abs(q.x), abs(q.y)) > .5) return 0.;
        vec2 cell = vec2(mod(i, 16.), floor(i / 16.)), uv = (cell + vec2(q.x + .5, .5 - q.y)) * 64. / vec2(1024., 512.); vec2 s = vec2(.0625, .125);
        return textureGrad(print, vec2(uv.x, 1. - uv.y), dx * s, dy * s).r;
      }
      bool avenue(float s) { return s > 0. && (s < 1.9 || mod(s - 1.9, 6.1) > 4.4); }`,
    paint: `
      vec3 at = vWorld; vec2 p = at.xz, a = abs(p) - slab; float o = max(a.x, a.y), w = max(fwidth(p.x), fwidth(p.y));
      vec4 g1 = texture2D(grain, p * .083), g2 = texture2D(grain, p * .61);
      float low = g1.r * .65 + g2.r * .35, fine = g2.g, water = smoothstep(.57, .66, low), asphalt = .011 + .012 * fine, mirror = .3;
      float tone = asphalt; rough = .5;
      if (o < 0.) {
        vec2 g = p / ${q} + size * .5, k = floor(g + .5), d = abs(g - k) * ${q}, e = .135 - d;
        float s = length(max(e, 0.)) + min(max(e.x, e.y), 0.) - .05, in1 = -s; // above zero in the street
        vec2 lot = floor(g), f = fract(g) - .5; bool inside = all(greaterThan(g, vec2(0.))) && all(lessThan(g, size));
        float block = 1. - smoothstep(-w * .5, w * .5, s), id = h1(lot + 3.); water *= mix(1., .8, block);
        float slabs = .044 * (.62 + .76 * smoothstep(.25, .75, n1(p * .3 + 2.6))) * (.82 + .36 * id) * (.8 + .4 * fine);
        slabs *= 1. - .5 * max(band(f.x * ${q}, .003), band(f.y * ${q}, .003)) * step(.07, in1);
        float walk = .05 * (.85 + .3 * fine) * (1. - .45 * max(band(fract(g.x * 9.) - .5, .03), band(fract(g.y * 9.) - .5, .03)) * seen(w * 9.));
        float pave = inside ? mix(walk, slabs, smoothstep(.066, .07 + w, in1)) : walk;
        pave = mix(pave, .012, band(in1 - .068, .003) * .7);
        // Streets: worn setts and two rails down the middle ones, crossings at every corner, a dashed line elsewhere.
        vec2 mid = abs(k - floor(size * .5 + .5)); vec2 on = step(d, vec2(.085)) * step(mid, vec2(.1));
        float rail = max(on.x * band(d.x - .034, .0045), on.y * band(d.y - .034, .0045));
        float sett = max(on.x, on.y) * seen(w * 40.);
        asphalt *= mix(1., .7 + 1.2 * h1(floor(p * 42.)), sett);
        vec2 way = step(d, vec2(.0055)) * step(vec2(.16), d.yx) * step(.5, fract(p.yx * 5.7)) * (1. - on) * (1. - step(min(k.y, size.y - k.y), .5) * step(d.y, .07));
        vec2 far = d.yx; float xing = max(step(d.x, .085) * (band(far.x - .122, .006) + band(far.x - .162, .006)), step(d.y, .085) * (band(far.y - .122, .006) + band(far.y - .162, .006)));
        xing *= step(.09, max(d.x, d.y));
        float goal = step(d.y, .062) * step(min(k.y, size.y - k.y), .5) * step(.5, fract(g.x * 6. + .25)) * float(g.x > 0. && g.x < size.x);
        float paint = max(max(way.x, way.y) * .5, max(xing * .55, goal)) * (.55 + .5 * fine);
        tone = mix(asphalt, .34, paint); rough = mix(.42, .7, paint);
        tone = mix(tone, .42, rail); rough = mix(rough, .18, rail); metal = rail * .8;
        tone = mix(tone, pave, block); rough = mix(rough, .66, block);
        float kerb = band(in1 - .007, .0085); tone = mix(tone, .3 * (.8 + .4 * fine), kerb); rough = mix(rough, .55, kerb);
        float rim = band(o + .022, .022); tone = mix(tone, .36, rim); mirror = mix(mirror, .16, block);
        // Letters and numbers, each the right way up from its own end.
        vec2 m = p, sgn = sign(p); float over = max(abs(g.x - size.x * .5) - size.x * .5, abs(g.y - size.y * .5) - size.y * .5);
        if (over > .1) {
          bool row = abs(g.y - size.y * .5) < size.y * .5; vec2 c = row ? vec2(sgn.x * (slab.x - .19), (lot.y + .5 - size.y * .5) * ${q}) : vec2((lot.x + .5 - size.x * .5) * ${q}, sgn.y * (slab.y - .19));
          float turn = row ? -sgn.x : sgn.y; vec2 l = (p - c) * turn / .25; l.y = -l.y;
          if (row || abs(g.x - size.x * .5) < size.x * .5) tone = mix(tone, .62, glyph(l, row ? 25. + size.y - lot.y : lot.x, dFdx(p) / .25, dFdy(p) / .25) * .9);
        }
        vec4 sp = inside ? texelFetch(special, ivec2(lot), 0) : vec4(0.);
        if (sp.r > .5 && max(abs(f.x), abs(f.y)) < .425) discard;
        if (sp.g > .5 && length(f) < .4) discard;
        if (inside) water *= 1. - .75 * step(in1, 0.) * step(.5, sett);
      } else {
        bool ax = avenue(a.x), az = avenue(a.y); vec2 s2 = vec2(a.x < 1.9 ? a.x : mod(a.x - 1.9, 6.1) - 4.4, a.y < 1.9 ? a.y : mod(a.y - 1.9, 6.1) - 4.4), wide = vec2(a.x < 1.9 ? 1.9 : 1.7, a.y < 1.9 ? 1.9 : 1.7);
        if (ax || az) {
          float paint = 0.; vec2 c = abs(s2 - wide * .5);
          if (ax && !az) paint = band(c.x, .022) * step(.45, fract(p.y * .9));
          if (az && !ax) paint = band(c.y, .022) * step(.45, fract(p.x * .9));
          // Zebra crossings where a street meets the corner.
          float gx = min(abs(s2.x), abs(s2.x - wide.x)), gz = min(abs(s2.y), abs(s2.y - wide.y));
          if (ax && !az && a.y > 0. && min(abs(a.y - 1.9 - .28), abs(mod(a.y - 1.9, 6.1) - 4.12)) < .16) paint = step(.5, fract(p.x * 3.4)) * step(.1, gx);
          if (az && !ax && a.x > 0. && min(abs(a.x - 1.9 - .28), abs(mod(a.x - 1.9, 6.1) - 4.12)) < .16) paint = step(.5, fract(p.y * 3.4)) * step(.1, gz);
          tone = mix(asphalt * .9, .3, paint * (.3 + .55 * fine)); mirror = .55;
          float gutter = min(ax ? gx : 9., az ? gz : 9.); water = max(water, smoothstep(.16, .06, gutter + .08 * low) * .5);
        } else {
          vec2 t = p * 3.2; tone = .05 * (.8 + .4 * fine) * (1. - .5 * max(band(fract(t.x) - .5, .03), band(fract(t.y) - .5, .03)) * seen(w * 5.)); mirror = .15; rough = .7;
        }
        float edge = min(ax || a.x < 0. ? 9. : min(abs(a.x - 1.9), min(mod(a.x - 1.9, 6.1), abs(mod(a.x - 1.9, 6.1) - 4.4))), az || a.y < 0. ? 9. : min(abs(a.y - 1.9), min(mod(a.y - 1.9, 6.1), abs(mod(a.y - 1.9, 6.1) - 4.4))));
        if (!ax && !az) tone = mix(tone, .24, 1. - smoothstep(.05, .05 + w, edge));
      }
      float pool = lamplight(p), ring = seen(w * 26.) * (drops(p, 4.6, w) + .7 * drops(p + 3.3, 7.3, w)) * mix(.3, 1., water);
      tone *= 1. - .5 * water; rough = mix(rough, .07, water); metal *= 1. - water;
      base = vec3(tone); mirror = mix(mirror, .8, water);
      glow = base * pool * 11. + vec3(pool * .07 * mirror + water * .012 + ring * (.025 + .16 * pool));
      vec2 to = p - car.xy; float ahead = dot(to, car.zw), off = dot(to, vec2(-car.w, car.z));
      float beam = smoothstep(.12, .3, ahead) * exp(-max(ahead, 0.) * .95) * (exp(-pow((off - .05) / (.035 + .16 * ahead), 2.)) + exp(-pow((off + .05) / (.035 + .16 * ahead), 2.)));
      glow += (base * 7. + .03) * beam * carOn; base *= 1. - carOn * .85 * smoothstep(.09, .03, max(abs(ahead) - .12, abs(off) - .02));
      for (int i = 0; i < ${HITS}; i++) {
        float t = time - hits[i].z; if (t > 1.6) continue;
        float d = length(max(abs(p - hits[i].xy) - hits[i].w, 0.));
        for (float j = 0.; j < 2.; j++) { float u = t - j * .2; if (u > 0.) glow += vec3(.3 * band(d - u * 1.15, .012 + .02 * u) * exp(-u * 3.2)); }
      }
      if (o > 0.) { glow *= dim; base *= dim; }
      float slope = 1. - max(0., normalize(cameraPosition - at).y); mirror *= .34 + .66 * slope * slope;
      diffuseColor.a = ${mirror ? '1. - mirror' : '1.'};`,
  });
}

export const NOIR_FOG = new Color(0x1f1f20);
