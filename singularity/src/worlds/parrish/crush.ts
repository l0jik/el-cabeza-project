/** Paint. Whatever is crushed on this board was only ever paint, and it goes everywhere: a splash on the squares, gouts of it through the air, and in Watermark the gold leaf comes off with it. The brush paints all of it like anything else. */
import { AddEquation, CustomBlending, IcosahedronGeometry, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, SrcAlphaFactor, ZeroFactor, Color } from 'three';
import { Bits, Crush, sheet, Stain, type Part } from '../../scene/crush';
import type { Tier } from '../../scene/world';
import type { Look, Rgb } from './looks';

const mixed = ([r, g, b]: Rgb): string => `vec3(${new Color().setRGB(r, g, b, 'srgb').toArray().map((v) => v.toFixed(5)).join(', ')})`;

export function splash(still: boolean, tier: Tier, { paint, second, leaf, lamps = [1, 1, 1] }: Look['splash']): Crush {
  const many = (n: number) => Math.round(n * (tier === 'low' ? 0.6 : 1)), parts: Part[] = [
    new Stain({
      reach: 4, seconds: 3, high: 0.02, order: 1,
      // The footage's alpha says that this is the board, and must go on saying so.
      material: { blending: CustomBlending, blendEquation: AddEquation, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor },
      glsl: `
        float d = sdBox(p - box.zw, box.xy), go = 1. - pow(1. - min(t / .4, 1.), 3.), left = 1. - smoothstep(1.7, 3., t); vec2 u = normalize(p + 1e-4);
        // Tongues of it, some long, and drops thrown clear of them.
        float far = (.22 + 1.9 * pow(n1(u * 2.4 + seed * 40.), 2.2) + 1.5 * pow(n1(u * 6.3 + seed * 11.), 3.)) * go, body = smoothstep(.06, -.05, d - far), drop = 0.;
        for (int i = 0; i < 12; i++) { float f = float(i), a = 6.2832 * (f + .8 * h1(vec2(f, seed * 60.))) / 12., s = .08 + .13 * h1(vec2(f + 2., seed * 33.)); vec2 w = vec2(cos(a), sin(a)), q = p - box.zw - w * (1.5 + 2. * h1(vec2(f + 5., seed * 21.))) * go; q = vec2(dot(q, w) * .6, dot(q, vec2(-w.y, w.x))); drop = max(drop, smoothstep(.04, -.03, length(q) - s * go)); }
        vec3 c = mix(${mixed(paint)}, ${mixed(second)}, smoothstep(.62, .78, n1(p * 2.6 + seed * 9.)) * .85) * (.8 + .4 * n1(p * 7.));
        return vec4(c, max(body, drop) * .92 * left);`,
    }),
    new Bits({
      most: many(52), shape: new IcosahedronGeometry(0.5, 2), look: new MeshStandardMaterial({ roughness: 0.55 }), dye: `diffuseColor.rgb = vPick < .72 ? ${mixed(paint)} * vec3(${lamps.map((v) => v.toFixed(2)).join(', ')}) : ${mixed(second)};`,
      // A gout is longer than it is wide in the air, and flat as a coin where it lands.
      flight: { fall: 10, drag: 1.8, lies: 0.1, stands: 0.5 }, bend: 'q.x *= 1. + .5 * aloft; q.y *= mix(.2, 1., aloft); q.xz *= mix(1.7, 1., aloft);',
      each: (_i, r) => { const force = 0.35 + 0.65 * r(); const up = 2 + 4.4 * r() * force; return { out: 1.6 + 4 * force, up, lasts: up / 5 + 0.32 + 0.2 * r(), size: 0.08 + 0.2 * r() ** 1.6, spin: 5 * r(), from: 0.92, after: 0.04 * r() }; },
    }),
  ];
  if (leaf) parts.push(new Bits({
    most: many(40), shape: sheet(1, 0.8, 2), look: new MeshStandardMaterial({ roughness: 0.3, metalness: 0.75, side: 2, emissive: new Color().setRGB(...leaf, 'srgb'), emissiveIntensity: 0.28 }), dye: `diffuseColor.rgb = ${mixed(leaf)};`,
    flight: { fall: 2.4, drag: 1.3, sinks: 0.8, lies: 0.04, stands: 0.36 }, bend: 'q.y += .16 * sin(q.x * 5. + vPick * 30.); q.x *= mix(.6, 1.3, fract(vPick * 7.));',
    each: (_i, r) => ({ out: 1 + 3.6 * r(), up: 2.4 + 4 * r(), lasts: 1.9 + 1.3 * r(), size: 0.1 + 0.15 * r(), spin: 5 + 10 * r(), from: 0.85 }),
  }));
  return new Crush(still, parts);
}
