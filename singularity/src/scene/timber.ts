/**
 * Blocks sawn from a log of any wood in woods.ts. The log is worked out at every point of the
 * block, not laid on it as a picture: the rings, the vessels, the rays and the ripples in the
 * grain run on over the edges, the ends show end grain, and all of it turns as the block rolls.
 */
import { BackSide, Color, Matrix3, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Vector3, type BufferGeometry, type ColorRepresentation } from 'three';
import type { Piece } from '../core/types';
import { hash } from './kit';
import { bodyGeometry, release, solidLook } from './looks';
import type { Wood } from './woods';
import type { PieceLook, Tier } from './world';

const n = (v: number): string => { const s = v.toFixed(4); return s; };
const rgb = (hex: string): string => { const c = new Color(hex); return `vec3(${[c.r, c.g, c.b].map((v) => v.toFixed(5)).join()})`; };

/** The wood's numbers go in as they are, so that what it has not got costs nothing. */
const grain = (w: Wood, low: boolean): string => `
  varying vec3 vLog; varying vec3 vLogN; varying vec3 vLogH;
  float tHash(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float tNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(tHash(i), tHash(i + vec3(1,0,0)), f.x), mix(tHash(i + vec3(0,1,0)), tHash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(tHash(i + vec3(0,0,1)), tHash(i + vec3(1,0,1)), f.x), mix(tHash(i + vec3(0,1,1)), tHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float tHeight; float tRough; float tEnd;
  vec3 timber(vec3 p, vec3 face, vec3 toward) {
    // What is finer than a pixel fades into its average instead of crawling.
    float px = max(length(dFdx(p)), length(dFdy(p))) + 1e-5, end = smoothstep(.55, .92, abs(face.x));
    vec2 lean = vec2(tNoise(p * vec3(${n(w.along)}, 1.15, 1.15)), tNoise(p * vec3(${n(w.along)}, 1.15, 1.15) + 31.7)) - .5;
    vec2 q = p.yz + lean * ${n(w.sway * 1.7)} + (tNoise(p * vec3(${n(w.along * 2.6)}, 4.2, 4.2) + 7.3) - .5) * ${n(w.sway * 0.3)}, from = q - vec2(${n(w.heart[0])}, ${n(w.heart[1])});
    float r = length(from), ring = r * ${n(w.rings)} + (tNoise(vec3(r * 1.9, 4.7, 1.3)) - .5) * ${n(w.uneven * 3)}, year = floor(ring), f = ring - year, a = px * ${n(w.rings)} * 1.4;
    float luck = tHash(vec3(year, 3.1, 7.7)), far = smoothstep(.45, 1.3, a);
    // A year begins pale and open and closes dark.
    float late = mix(smoothstep(${n(w.sharp)}, .88, f) * (1. - smoothstep(.94 - a * .2, 1., f)) * (.5 + .5 * luck), .3, far);
    float broad = tNoise(vec3(p.x * .22, r * 2.4, 5.1)) * .65 + tNoise(vec3(p.x * .5, q * 1.2)) * .35;
    vec3 c = mix(${rgb(w.pale)}, ${rgb(w.tone)}, smoothstep(.3, .72, broad) * ${n(w.drift)});
    c = mix(c, ${rgb(w.deep)}, late * ${n(w.late)});
    // Within a year there are finer lines, and finer ones in those, each a little different.
    float hair = r * ${n(w.rings * 7.3)} + tNoise(vec3(p.x * .7, q * 3.1)) * 1.6, ha = px * ${n(w.rings * 7.3)}, strand = mix(tNoise(vec3(p.x * .35, hair, 2.7)), .5, smoothstep(.35, 1.2, ha));
    float silk = mix(tNoise(vec3(p.x * .8, hair * 3.3, 8.1)), .5, smoothstep(.12, .4, ha));
    c = mix(c, mix(${rgb(w.pale)} * 1.1, ${rgb(w.deep)} * .82, strand), .34 + .1 * far); c *= .9 + .2 * silk;
    float thread = mix(tNoise(vec3(p.x * 2.6, q * 74.)), .5, smoothstep(.006, .022, px)) * .5 + mix(tNoise(vec3(p.x * .9, q * 25.)), .5, smoothstep(.02, .07, px)) * .5;
    c *= 1. + (thread - .5) * ${n(w.fibre * 1.5)};
    tHeight = 0.;
    ${w.ink ? `{
      // The dark lines swell, thin out and break off along the way; each stops dead on one side and bleeds away on the other.
      float swell = tNoise(vec3(p.x * .8 + luck * 40., year * 1.7, 2.2)), wide = ${n(w.ink.wide)} * (.25 + 1.2 * swell) * (.5 + .8 * luck), g = f + (thread - .5) * .16 + (strand - .5) * .12, edge = .9;
      float mark = smoothstep(edge - wide * 1.25 - .04 - a, edge - wide * .35, g) * (1. - smoothstep(edge - .03 - a * .5, edge + .05 + a * .5, g));
      mark *= step(tHash(vec3(year, 9.4, 1.6)), ${n(w.ink.share)}) * (.62 + .38 * smoothstep(.25, .6, swell)) * (.8 + .4 * silk);
      // Hairlines run alongside.
      mark = max(mark, smoothstep(.7, .86, strand) * ${n(w.ink.share * 0.55)} * (1. - far));
      c = mix(c, ${rgb(w.ink.color)}, clamp(mix(mark, ${n(w.ink.share * w.ink.wide * 0.7)}, far), 0., 1.) * ${n(w.ink.full)});
    }` : ''}
    ${w.cane ? `float dense; {
      // Strips of cane side by side, each from another stem: its own shade, no line between them. A joint of the cane crosses each at its own place.
      float layer = floor(p.y / ${n(w.cane.thick)}), across = p.z / ${n(w.cane.wide)} + tHash(vec3(layer, 2.3, 6.1)), strip = floor(across), own = tHash(vec3(strip, layer, 4.4)), deep = fract(p.y / ${n(w.cane.thick)});
      c *= 1. + (own - .5) * ${n(w.cane.vary * 2)} * (1. - .7 * end); c = mix(c, ${rgb(w.tone)}, tHash(vec3(layer, strip, 9.)) * .35 * (1. - .6 * end));
      // The outside of the stem is packed with fibre, the inside is pith.
      dense = .45 + 1.1 * deep; c *= 1. + (.05 - .12 * deep) * (1. - .5 * end);
      float u = fract(across) - .5, gap = ${n(w.cane.joint)} * (.8 + .4 * own), run = p.x / gap + tHash(vec3(strip, layer, 1.9)) * 7., o = (fract(run) - .5) * gap + (u * u * .10 - .012) * (own > .5 ? 1. : -1.) + (tNoise(vec3(p.x * 3., q * 22.)) - .5) * .018;
      // A joint is a fine dark ridge with a paler swelling to one side, and the fibre round it is stained.
      float ridge = exp(-o * o * 9000.), stain = exp(-o * o * 260.) + .5 * exp(-(o + .07) * (o + .07) * 160.), swell = exp(-(o - .06) * (o - .06) * 700.);
      c = mix(c, ${rgb(w.cane.color)}, clamp(ridge * (.16 + .3 * thread) + stain * (.1 + .46 * thread * (.6 + .8 * silk)), 0., 1.) * (1. - end) * (.55 + .6 * tHash(vec3(strip, floor(run), layer))));
      c *= 1. + swell * .16 * (1. - end);
      tHeight -= ridge * .12 * (1. - end);
    }` : ''}
    ${w.skin ? `{
      // Short bars across the grain, crowded in places, each with a paler middle.
      float s = tNoise(vec3(p.x * 19. + lean.x * 9., q * 6.4) + 3.) * .66 + tNoise(vec3(p.x * 40., q * 15.) + 11.) * .24 + (thread - .5) * .16 + (tNoise(p * vec3(2.2, 1.6, 1.6) + 5.) - .5) * .22, e = .035 + px * 3.;
      float blot = smoothstep(.5 - e, .5 + e, s), heart = smoothstep(.6 - e, .68 + e, s);
      c = mix(c, ${rgb(w.skin.color)}, (blot - heart * .55) * .9 * (.8 + .3 * strand));
    }` : ''}
    ${w.fleck ? `{
      // Rays are thin plates standing out from the heart: broad where the cut runs along them, slivers where it crosses.
      vec3 g = vec3(p.x * 6.6 + lean.x * 6., r * 11.5 + tNoise(p * vec3(2.2, 3., 3.)) * 1.3, atan(from.y, from.x) * ${n(Math.hypot(...w.heart) * 13)}); float row = floor(g.y); g.x += tHash(vec3(row, floor(g.z), 4.)) * .6 + row * .5;
      vec3 id = floor(g), o = (g - id - .5) * 2.; float size = .52 + .5 * tHash(id + 5.), e = .16 + px * 8.;
      o.y += o.x * (tHash(id + 9.) - .5) * .7;
      float d = pow(pow(abs(o.x), 2.4) + pow(abs(o.y) * 1.12, 2.4) + pow(abs(o.z) * .5, 2.4), .4167) - size + (tNoise(p * vec3(16., 30., 30.)) - .5) * .5, lace = smoothstep(e, -e, d);
      c = mix(c, ${rgb(w.fleck.rim)}, smoothstep(.3 + e, 0., abs(d)) * .45);
      c = mix(c, ${rgb(w.fleck.color)} * (.74 + .3 * thread + .2 * silk) * (.86 + .24 * tHash(id + 2.)), lace * .78);
    }` : ''}
    {
      // Vessels: long thin tubes, scattered. Along the grain they are scratches, at the ends pinpricks.
      vec2 y = mat2(.891, .454, -.454, .891) * q / ${n(w.pore.size)}, cell = floor(y); float shift = tHash(vec3(cell, 1.7)), along = p.x / ${n(w.pore.long)} + shift * 19., run = floor(along);
      float have = step(1. - ${n(w.pore.share)} * (.6 + .8 * (1. - late))${w.cane ? ' * dense' : ''}, tHash(vec3(cell + run * 7.13, run + 2.))), taper = 1. - pow(abs(fract(along) - .5) * 2., 4.);
      vec2 o = y - cell - .5 - (vec2(tHash(vec3(cell, run + 5.)), shift) - .5) * .5;
      float fine = smoothstep(.7, .16, px / ${n(w.pore.size)}), pore = mix(${n(w.pore.share * 0.28)}, smoothstep(.34, .1, length(o)) * have * taper, fine);
      c = mix(c, ${rgb(w.pore.color)}, pore * ${n(w.pore.full * 0.72)});
      tHeight -= pore * fine; tRough = pore * .25 + late * .06;
    }
    ${(w.ribbon || w.curl) && !low ? `{
      // Fibres that lean out of the surface shine at a different angle from their neighbours'.
      float tilt = 0.;
      ${w.ribbon ? `tilt += (tNoise(vec3(p.x * .3, r * 3.4, 9.2)) - .5) * ${n(w.ribbon * 2.2)};` : ''}
      ${w.curl ? `{ float wob = tNoise(vec3(p.x * 1.1, q * 1.5) + 21.), b = tNoise(vec3(p.x * .6, q * .8) + 47.); tilt += sin(p.x * ${n(w.curl.rate)} + wob * 11. + lean.y * 6. + tNoise(vec3(p.x * 3., q * 6.)) * 2.) * ${n(w.curl.deep)} * smoothstep(.2, .6, b); }` : ''}
      float m = dot(normalize(vec3(1., 0., 0.) + face * tilt), normalize(toward)), shine = exp(-m * m * 9.);
      c *= mix(1., .72 + .5 * shine, 1. - end);
    }` : ''}
    // The ends drink more of the finish, and the rays show there as fine spokes.
    float spoke = tNoise(vec3(atan(from.y, from.x) * ${n(Math.hypot(...w.heart) * 22)}, r * 2.2, 6.));
    c *= mix(1., ${n(w.end)} * (.9 + .24 * spoke * smoothstep(.06, .01, px)), end);
    tRough += end * .16; tEnd = end;
    return max(c, 0.);
  }`;

/** Grain runs the length of a block. The columns turn the block's own axes into the log's. */
const LIE = { x: [1, 0, 0, 0, 1, 0, 0, 0, 1], y: [0, 1, 0, 1, 0, 0, 0, 0, 1], z: [0, 0, 1, 0, 1, 0, 1, 0, 0] } as const;

export interface TimberOptions { select: ColorRepresentation; /** Width of the line round a chosen piece. */ halo?: number; env?: number }

export function timberLook(p: Piece, tier: Tier, w: Wood, o: TimberOptions): PieceLook {
  const id = hash(p.id), low = tier === 'low', long = p.type === 'cabeza' ? 'x' : p.z > Math.max(p.w, p.h) ? 'y' : p.h > p.w ? 'z' : 'x';
  const at = new Vector3(((id & 255) / 255) * 9, (((id >> 8) & 255) / 255) * 1.7 - 0.4, (((id >> 16) & 255) / 255) * 1.7), lie = new Matrix3().fromArray(LIE[long]);
  const body: MeshStandardMaterial = low ? new MeshStandardMaterial({ roughness: w.rough }) : new MeshPhysicalMaterial({ roughness: w.rough + 0.08, clearcoat: w.coat, clearcoatRoughness: 0.2 });
  body.envMapIntensity = o.env ?? 1;
  body.onBeforeCompile = (s) => {
    s.uniforms['logAt'] = { value: at }; s.uniforms['logLie'] = { value: lie };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 logAt; uniform mat3 logLie; varying vec3 vLog; varying vec3 vLogN; varying vec3 vLogH;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLog = logLie * position + logAt; vLogN = logLie * normal;
        { vec3 eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - position, sun = normalize(transpose(mat3(modelMatrix)) * vec3(.45, .8, .4)); vLogH = logLie * (normalize(eye) + sun); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${grain(w, low)}`)
      .replace('#include <map_fragment>', 'diffuseColor.rgb *= timber(vLog, normalize(vLogN), vLogH);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + tRough, 0., 1.);')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>${low ? '' : '\nmaterial.clearcoat *= 1. - .65 * tEnd;'}`)
      .replace('#include <normal_fragment_maps>', low ? '#include <normal_fragment_maps>' : `#include <normal_fragment_maps>
        { // The vessels are open: the finish sinks into them.
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), rx = cross(sy, normal), ry = cross(normal, sx); float det = dot(sx, rx);
          vec3 slope = sign(det) * (dFdx(tHeight) * rx + dFdy(tHeight) * ry) * .0013;
          normal = normalize(abs(det) * normal - slope);
        }`);
  };
  body.customProgramCacheKey = () => `timber-${w.id}-${low}`;
  const shape = { edge: 0.055, detail: low ? 2 : 3 }, look = solidLook(p, { body, ...shape }), ring = new Color(o.select);
  let halo: Mesh<BufferGeometry, MeshBasicMaterial> | null = null;
  return {
    ...look,
    highlight(level) {
      if (level && !halo) look.mesh.add((halo = new Mesh(bodyGeometry(p, { ...shape, grow: o.halo ?? 0.035 }), new MeshBasicMaterial({ side: BackSide, toneMapped: false }))));
      if (halo) { halo.visible = level > 0; halo.material.color.copy(ring).multiplyScalar(level === 2 ? 1 : 0.55); }
    },
    dispose() { look.dispose(); body.dispose(); if (halo) { release(halo.geometry); halo.material.dispose(); } },
  };
}
