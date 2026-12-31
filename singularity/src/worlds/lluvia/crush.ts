/** A lens of glass in neon tube, crushed on a wet roof: the glass goes in splinters, lengths of tube fly off still burning and stutter out, and the rain that lay there leaps up in their colour. */
import { AdditiveBlending, BufferAttribute, BufferGeometry, IcosahedronGeometry, TorusGeometry, type IUniform, type Vector2 } from 'three';
import type { Player } from '../../core/types';
import { Bits, Crush, Stain } from '../../scene/crush';
import type { Tier } from '../../scene/world';

const NEON: Record<Player, number> = { dark: 0x23e6ff, light: 0xff4fbe };
const sliver = (): BufferGeometry => { const c = 0.5 * Math.cos(Math.PI / 6); return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([0, 0, -0.5, -c, 0, 0.25, c, 0, 0.25]), 3)).setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); };

export function crush(still: boolean, tier: Tier, aside: IUniform<Vector2>): Crush {
  const many = (n: number) => Math.round(n * (tier === 'low' ? 0.6 : 1));
  return new Crush(still, [
    new Stain({
      tint: NEON, blending: AdditiveBlending, reach: 4.6, seconds: 1.6, high: 0.012, order: 5,
      glsl: `
        float d = max(sdBox(p - box.zw, box.xy), 0.), far = length(p - box.zw) - .8 * max(box.x, box.y), go = 1. - pow(1. - t / 1.6, 3.), rings = 0.;
        // The light of it on the wet, stuttering as the tubes go; and three rings through the water.
        float hum = t < .5 ? .35 + .65 * step(.4, h1(vec2(floor(t * 26.), seed * 50.))) : 1.;
        for (float i = 0.; i < 3.; i++) rings = max(rings, line(far - go * (4.1 - 1.1 * i), .018 + .03 * (1. - go)) * (.5 - .11 * i) * (.35 + .65 * smoothstep(.2, .7, n1(p * 1.8 + i * 9.))));
        vec3 c = tint * (exp(-d * 1.7) * exp(-t * 3.2) * 1.1 * hum + rings * (1. - go) * 1.2) + vec3(.55, .6, .8) * rings * (1. - go) * .25;
        return vec4(c, 1.);`,
    }),
    // The rain that lay there.
    new Bits({
      most: many(190), shape: new IcosahedronGeometry(0.5, 0), tint: NEON, blending: AdditiveBlending, order: 6.4,
      flight: { fall: 9.8, drag: 1.3, lies: 0.2, stands: 0.5 }, bend: 'q.y *= 1. + 2. * aloft;',
      each: (_i, r) => ({ out: 1.4 + 3.6 * r(), up: 1.8 + 4 * r(), lasts: 0.45 + 0.6 * r(), size: 0.02 + 0.04 * r() ** 2, from: 0.98, after: 0.06 * r() }),
      look: 'gl_FragColor = vec4(mix(tint, vec3(.8, .86, 1.), .25 + .5 * vPick) * (.35 + .5 * abs(normalize(vN).y)) * smoothstep(0., .4, vLeft), 1.);',
    }),
    new Bits({
      most: many(96), shape: sliver(), tint: NEON, blending: AdditiveBlending, order: 6.6, shrink: false,
      flight: { fall: 11, drag: 1.8, bounce: 0.32, lies: 0.02, stands: 0.36 }, bend: 'q.x *= mix(.35, 1.1, fract(vPick * 13.7)); q.x += q.z * (fract(vPick * 5.31) - .5) * 1.1;',
      each: (i, r) => ({ out: 1.6 + 5.4 * r(), up: 1.4 + 3.8 * r(), lasts: 0.8 + 0.9 * r(), size: (i % 3 ? 0.08 : 0.24) + 0.14 * r(), spin: 7 + 13 * r(), from: 0.88 }),
      look: `
        vec2 u = vQ.xz; float d = .25 - max(u.y, max(dot(u, vec2(.8660, -.5)), dot(u, vec2(-.8660, -.5)))), edge = 1. - smoothstep(.0, .02 + fwidth(d) * 1.2, d);
        vec3 n = normalize(vN), v = normalize(eye); float glint = pow(abs(dot(reflect(v, n), normalize(vec3(-.4, .75, .5)))), 22.);
        gl_FragColor = vec4((tint * (.14 + .8 * edge) + mix(tint, vec3(1.), .6) * glint) * smoothstep(0., .35, vLeft), 1.);`,
    }),
    // Lengths of tube: they burn while there is gas in them.
    new Bits({
      most: many(20), shape: new TorusGeometry(0.5, 0.05, 7, 12, 1.15).rotateX(Math.PI / 2).translate(-0.41, 0, -0.26), tint: NEON, solid: true, shadow: { aside, dark: 0.35 },
      flight: { fall: 11, drag: 2, bounce: 0.38, lies: 0.045, stands: 0.35 },
      each: (_i, r) => ({ out: 1.2 + 3.2 * r(), up: 1.8 + 3 * r(), lasts: 1.7 + 0.9 * r(), size: 0.46 + 0.36 * r(), spin: 4 + 8 * r(), from: 0.8 }),
      look: `
        float gone = .25 + .5 * vPick, on = age < gone ? 1. : age < gone + .55 ? step(.5, fract(sin(floor(age * 23.) + vPick * 61.) * 437.5)) * .8 : 0.;
        gl_FragColor = vec4(mix(vec3(.10, .09, .13) * (.6 + .6 * abs(normalize(vN).y)), mix(tint, vec3(1.), .5), on), 1.);`,
    }),
  ]);
}
