/**
 * How the place is lit and coloured: one sky, written as a function of direction, that is
 * the picture overhead, the haze on far rock and the light in the shadows; and one rock
 * shader that everything stone is drawn with.
 */
import {
  BackSide, DataTexture, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, PMREMGenerator, RepeatWrapping, RGBAFormat, RedFormat,
  Scene, ShaderMaterial, SphereGeometry, Vector2, Vector4, type IUniform, type Texture, type WebGLRenderer,
} from 'three';
import { pictureOf } from '../../scene/kit';
import { MOON, SUN } from './bake';
import { STEEP } from './sheets';

const vec = (v: readonly number[]) => `vec3(${v.map((c) => c.toFixed(4)).join(', ')})`;

/** Colours are scene light, before the film curve. */
const AIR = `
  const vec3 SUN = ${vec(SUN)}, MOON = ${vec(MOON)};
  /** 0 away from the dusk, 1 towards it. */
  float westward(vec3 d) { return .5 + .5 * dot(normalize(d.xz + 1e-5), normalize(SUN.xz)); }
  /** The colour of the air low down. */
  vec3 air(float w) { return mix(vec3(.030, .036, .068), vec3(.122, .080, .098), smoothstep(.25, 1., w)); }
  vec3 heaven(vec3 d) {
    float w = westward(d), y = max(d.y, 0.);
    vec3 c = mix(air(w), mix(vec3(.018, .023, .050), vec3(.120, .080, .112), smoothstep(.2, 1., w)), smoothstep(0., .22, y));
    c = mix(c, vec3(.010, .013, .027), smoothstep(.10, .85, y));
    // What is left of the day: a band of ember on the rim of the land.
    c += vec3(.40, .150, .085) * exp(-y * 15.) * pow(w, 9.) + vec3(.30, .14, .15) * exp(-y * 4.5) * pow(w, 4.) * .30;
    // Opposite, the land's own shadow stands on the horizon with a blush above it.
    float r = (y - .17) / .10; return c + vec3(.052, .026, .036) * exp(-r * r) * (1. - w) * (1. - w);
  }`;

const HASH = `
  float hash(vec3 p) { p = fract(p * .1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
  float puff(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + 1.), f.x), f.y), f.z);
  }`;

export function skyMaterial(focus: IUniform<number>): ShaderMaterial {
  return new ShaderMaterial({
    side: BackSide, depthWrite: false, uniforms: { focus },
    vertexShader: `varying vec3 vRay; void main() { vRay = position; gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww; }`,
    fragmentShader: `
      uniform float focus; varying vec3 vRay; ${AIR} ${HASH}
      void main() {
        vec3 d = normalize(vRay), c = heaven(d); float w = westward(d);
        // First stars: thick overhead, drowned in the dusk.
        vec3 g = d * 95., id = floor(g); float seed = hash(id + 7.), px = length(fwidth(g));
        float at = length(g - id - .5 - .32 * (vec3(hash(id), hash(id + 3.), hash(id + 9.)) - .5) * 2.), size = max(.05, px * .75);
        c += mix(vec3(.75, .85, 1.), vec3(1., .86, .7), hash(id + 5.)) * step(.90, seed) * (1. - smoothstep(size * .4, size, at)) * (.12 + 1.1 * pow(hash(id + 11.), 5.)) * smoothstep(.05, .5, d.y - .22 * w);
        // Long low banks of cloud, lit from under where the dusk still reaches them.
        vec3 q = vec3(d.xz * 2.1, d.y * 17.); float n = puff(q) * .5 + puff(q * 2.1 + 4.) * .28 + puff(q * vec3(4.6, 4., 4.6)) * .15 + puff(q * vec3(9., 7., 9.)) * .07;
        float low = puff((q - vec3(0., .55, 0.)) * 1.); 
        float bank = smoothstep(.50, .68, n) * smoothstep(.015, .07, d.y) * (1. - smoothstep(.16, .42, d.y));
        vec3 cloud = mix(vec3(.018, .021, .040), vec3(.075, .048, .070), w) + vec3(.34, .115, .085) * pow(w, 5.) * smoothstep(.62, .35, low) * exp(-d.y * 6.);
        c = mix(c, cloud, bank * .8);
        // A thin crescent, its lit side towards the light below the horizon (mx runs to the left of whoever looks at it).
        vec3 mx = normalize(cross(vec3(0., 1., 0.), MOON)), my = cross(MOON, mx);
        vec2 m = vec2(dot(d, mx), dot(d, my)) / .031; float r = length(m), e = fwidth(r) + 1e-4, front = step(0., dot(d, MOON));
        vec2 lit = vec2(-.80, -.60); float disc = 1. - smoothstep(1. - e, 1. + e, r), dark = smoothstep(.93 - e, .93 + e, length(m + lit * .36));
        c += front * (vec3(.8, .76, .68) * .050 * exp(-max(r - 1., 0.) * .55) + vec3(.5, .45, .55) * .018 * disc);
        c = mix(c, vec3(1.55, 1.42, 1.2), front * disc * dark);
        c *= 1. - .72 * focus;
        // A little grain keeps the long gradients from stepping.
        c *= 1. + (hash(vec3(gl_FragCoord.xy, 1.)) - .5) * .05;
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** The sky as light: what reaches a shadow, by the way it faces. */
export function skylight(renderer: WebGLRenderer): Texture {
  const scene = new Scene(), geometry = new SphereGeometry(10, 48, 32), material = new ShaderMaterial({
    side: BackSide, vertexShader: 'varying vec3 vRay; void main() { vRay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vRay; ${AIR}
      void main() {
        vec3 d = normalize(vRay); float w = westward(d);
        // A film camera's night: more blue overhead and behind than the eye would allow.
        vec3 c = heaven(d) * 1.6 + vec3(.122, .124, .148) * smoothstep(-.1, .6, d.y) + vec3(.205, .200, .215) * (1. - w) * exp(-abs(d.y - .2) * 2.);
        vec3 land = mix(vec3(.085, .070, .062), vec3(.105, .078, .064), w);
        gl_FragColor = vec4(mix(land, c, smoothstep(-.06, .04, d.y)), 1.);
      }`,
  });
  scene.add(new Mesh(geometry, material));
  const gen = new PMREMGenerator(renderer), t = pictureOf(gen.fromScene(scene, 0.02, 0.1, 50));
  gen.dispose(); geometry.dispose(); material.dispose();
  return t;
}

export function sheetTexture(data: Uint8Array, w: number, h: number, o: { repeat?: boolean; single?: boolean; anisotropy?: number } = {}): DataTexture {
  const t = new DataTexture(data as Uint8Array<ArrayBuffer>, w, h, o.single ? RedFormat : RGBAFormat);
  t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1;
  t.anisotropy = o.anisotropy ?? 1;
  if (o.repeat) t.wrapS = t.wrapT = RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

/** What the ground's shaders share and the world changes. */
export interface GroundUniforms {
  board: IUniform<Texture | null>; boardHalf: IUniform<Vector2>;
  wear: IUniform<Texture | null>; wearHalf: IUniform<Vector2>;
  /** Rock shadows on the plain. */
  shade: IUniform<Texture | null>; shadeHalf: IUniform<number>;
  /** Where pieces stand (darkness round their feet) and which squares are cut away. */
  stand: IUniform<Texture | null>; pits: IUniform<Texture | null>;
  /** Columns, rows, half width and half depth of the board. */
  field: IUniform<Vector4>;
  focus: IUniform<number>;
}
export const groundUniforms = (): GroundUniforms => ({
  board: { value: null }, boardHalf: { value: new Vector2(1, 1) }, wear: { value: null }, wearHalf: { value: new Vector2(1, 1) }, shade: { value: null }, shadeHalf: { value: 1 },
  stand: { value: null }, pits: { value: null }, field: { value: new Vector4(10, 10, 5, 5) }, focus: { value: 0 },
});

export interface RockOptions {
  grain: Texture;
  /** Tiles of grain to a scene unit, and how strongly its relief shows. */
  scale: number;
  relief: number;
  /** Cut stones have no cracks and turn with their piece; the rest is the land itself. */
  kind: 'stone' | 'rock' | 'plates' | 'floor' | 'plain';
  uniforms?: GroundUniforms;
}

/** Facets come from the triangles themselves; the grain is laid on from whichever side a facet faces. */
export function rockMaterial(o: RockOptions): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: o.kind === 'stone' ? 0.86 : 0.93, metalness: 0, flatShading: o.kind !== 'plain' });
  const flags = [o.kind.toUpperCase(), ...(o.kind === 'floor' || o.kind === 'plates' ? ['WORN'] : []), ...(o.kind === 'stone' ? [] : ['LAND'])].map((f) => `#define ${f}`).join('\n');
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { grain: { value: o.grain }, grainScale: { value: o.scale }, relief: { value: o.relief * STEEP } }, o.uniforms ?? {});
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 tone; varying vec4 vTone; varying vec3 vRock;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTone = vec4(tone.rgb * tone.rgb, tone.a); vRock = position;');
    s.fragmentShader = `${flags}\n${s.fragmentShader}`
      .replace('#include <common>', `#include <common>
        varying vec4 vTone; varying vec3 vRock; uniform sampler2D grain; uniform float grainScale, relief; uniform mat3 normalMatrix;
        #ifdef LAND
          uniform sampler2D wear, shade, board, stand, pits; uniform vec2 wearHalf, boardHalf; uniform vec4 field; uniform float shadeHalf, focus;
          ${AIR}
        #endif
        #ifdef FLOOR
          ${HASH}
          /** Distance into a cut-away square: a ragged square pit, or a round shaft. */
          float pitAt(vec2 p) {
            vec2 g = (p + field.zw) / ${(1.056).toFixed(3)}, id = floor(g);
            if (id.x < 0. || id.y < 0. || id.x >= field.x || id.y >= field.y) return -1.;
            float kind = texture2D(pits, (id + .5) / field.xy).r;
            if (kind < .1) return -1.;
            vec2 q = (fract(g) - .5) * 1.056; float a = atan(q.y, q.x), jag = puff(vec3(cos(a) * 3.1 + id.x * 5., sin(a) * 3.1 + id.y * 5., 1.)) - .5, chip = puff(vec3(q * 14., id.x)) - .5;
            return kind > .8 ? .425 + jag * .07 + chip * .025 - length(q) : .5 + jag * .06 + chip * .05 - max(max(abs(q.x), abs(q.y)), (abs(q.x) + abs(q.y)) * .62);
          }
        #endif`)
      .replace('#include <map_fragment>', `
        vec3 rockX = dFdx(vRock), rockY = dFdy(vRock);
        #ifdef PLAIN
          vec3 side = vec3(0., 1., 0.);
        #else
          vec3 side = normalize(cross(rockX, rockY));
        #endif
        vec3 way = abs(side), tilt; vec4 skin;
        if (way.y >= max(way.x, way.z)) { skin = textureGrad(grain, vRock.xz * grainScale, rockX.xz * grainScale, rockY.xz * grainScale); tilt = vec3(skin.r - .5, 0., skin.g - .5); }
        else if (way.x > way.z) { skin = textureGrad(grain, vRock.zy * grainScale + .37, rockX.zy * grainScale, rockY.zy * grainScale); tilt = vec3(0., skin.g - .5, skin.r - .5); }
        else { skin = textureGrad(grain, vRock.xy * grainScale + .71, rockX.xy * grainScale, rockY.xy * grainScale); tilt = vec3(skin.r - .5, skin.g - .5, 0.); }
        tilt *= 2. * relief;
        float open = vTone.a;
        #if defined(STONE) || defined(ROCK)
          // Bedding runs level through sandstone whichever way a face looks; dark rock is stained from above instead.
          #ifdef STONE
            const vec4 bed = vec4(1.15, .07, .05, 1.05);
          #else
            const vec4 bed = vec4(.07, .010, .008, .75);
          #endif
          float warm = smoothstep(.01, .08, vTone.r - vTone.b), ply = texture2D(grain, vec2(vRock.y * bed.x + .03 * sin(vRock.x * bed.x * 2.), dot(vRock.xz, bed.yz))).a;
          vec3 layered = mix(vec3(1.), mix(vec3(.70, .60, .52), vec3(1.14, 1.11, 1.06), smoothstep(.30, .62, ply)), warm * bed.w * (1. - .7 * smoothstep(.75, .95, way.y)));
          diffuseColor.rgb = vTone.rgb * layered * (.16 + skin.a * 1.85);
        #else
          diffuseColor.rgb = vTone.rgb * skin.b * 1.594;
        #endif
        #ifdef PLAIN
          // From afar the tile would show; a second, broad reading of it breaks the repeat.
          diffuseColor.rgb *= .55 + .72 * texture2D(grain, vRock.zx * grainScale * .13).b;
        #endif
        #ifdef WORN
          if (side.y > .7) {
            vec4 worn = texture2D(wear, vRock.xz / wearHalf * .5 + .5);
            vec2 rim = smoothstep(wearHalf, wearHalf - 1.2, abs(vRock.xz)); float much = rim.x * rim.y;
            tilt.xz += (worn.rg - .5) * ${(2 * STEEP).toFixed(1)} * much;
            diffuseColor.rgb *= mix(1., worn.b * 1.594, much);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(vec3(1.18, .86, .66), vec3(1.10, 1.04, .94), step(.5, worn.a)), abs(worn.a - .5) * 1.5 * much);
          }
        #endif
        #ifdef FLOOR
          if (side.y > .7) {
            float pit = pitAt(vRock.xz);
            if (pit > 0.) discard;
            diffuseColor.rgb *= 1. + .35 * smoothstep(-.09, -.01, pit) * step(-.9, pit);
            vec2 b = vRock.xz / boardHalf;
            if (max(abs(b.x), abs(b.y)) < 1.) {
              vec4 cut = texture2D(board, b * .5 + .5);
              tilt.xz += (cut.rg - .5) * ${(2 * STEEP).toFixed(1)};
              diffuseColor.rgb *= cut.b * 1.594;
              open *= cut.a;
            }
            vec2 f = (vRock.xz + field.zw + 1.056) / (2. * (field.zw + 1.056));
            if (max(abs(f.x - .5), abs(f.y - .5)) < .5) open *= 1. - .78 * texture2D(stand, f).r;
          }
        #endif`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + normalMatrix * (tilt - side * dot(side, tilt)));')
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open;
        #ifndef FLOOR
          reflectedLight.directDiffuse *= .55 + .45 * open;
        #endif
        #if defined(PLAIN) || defined(PLATES)
          vec2 away = max(abs(vRock.xz) - (field.zw + vec2(1.3, 3.6)), 0.);
          float thrown = mix(1., texture2D(shade, vRock.xz / shadeHalf * .5 + .5).r, smoothstep(8., 14., length(away)));
          reflectedLight.directDiffuse *= .12 + .88 * thrown; reflectedLight.directSpecular *= thrown;
        #endif`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        #ifdef LAND
          vec3 ray = vRock - cameraPosition; float far = length(ray); ray /= far;
          float w = westward(ray), thick = 1. - exp(-pow(max(0., far - 30.) / 125., 1.3) * (1.15 - .5 * smoothstep(-2., 22., vRock.y)));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, air(w) + vec3(.40, .150, .085) * .5 * pow(w, 9.), thick);
          vec2 rim2 = max(abs(vRock.xz) - field.zw, 0.);
          gl_FragColor.rgb *= 1. - .72 * focus * smoothstep(.1, 1.6, length(rim2));
        #endif`);
  };
  m.customProgramCacheKey = () => `monolith-${o.kind}`;
  return m;
}
