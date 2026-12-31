/** The newsstand goes under: its front pages fly up and come down through the rain, its slats scatter, and the wet street jumps. */
import { BoxGeometry, IcosahedronGeometry, MeshStandardMaterial, type IUniform, type Vector2 } from 'three';
import type { Player } from '../../core/types';
import { Bits, Crush, sheet, Stain } from '../../scene/crush';
import type { Tier } from '../../scene/world';
import type { Shared } from './material';

const PAINT: Record<Player, number> = { dark: 0x2c2c2c, light: 0xc6c6c6 };

export function crush(still: boolean, tier: Tier, shared: Shared, aside: IUniform<Vector2>): Crush {
  const many = (n: number) => Math.round(n * (tier === 'low' ? 0.6 : 1)), { print, flash } = shared;
  return new Crush(still, [
    // The water that was standing there, thrown out in a ring.
    new Stain({
      reach: 3.4, seconds: 1.3, high: 0.02,
      glsl: `
        float d = length(p - box.zw) - .8 * max(box.x, box.y), go = 1. - pow(1. - t / 1.3, 3.), a = 0.;
        for (float i = 0.; i < 3.; i++) { float r = go * (2.9 - .75 * i) + .3 * (n1(normalize(p + 1e-4) * 3. + i * 7.) - .5) * go; a = max(a, line(d - r, .02 + .03 * (1. - go)) * (.34 - .08 * i) * smoothstep(.25, .6, n1(p * 2.2 + i * 9.))); }
        return vec4(vec3(.86), a * pow(1. - t / 1.3, 1.5));`,
    }),
    new Bits({
      most: many(130), shape: new IcosahedronGeometry(0.5, 0), order: 6.5,
      flight: { fall: 9.8, drag: 1.4, lies: 0.2, stands: 0.5 }, bend: 'q.y *= 1. + 1.8 * aloft;',
      each: (_i, r) => ({ out: 1.2 + 3 * r(), up: 1.6 + 3.4 * r(), lasts: 0.4 + 0.5 * r(), size: 0.02 + 0.036 * r() ** 2, from: 0.98, after: 0.05 * r() }),
      look: 'gl_FragColor = vec4(vec3(.72 + .28 * normalize(vN).y), .75);',
    }),
    new Bits({
      most: many(20), shape: new BoxGeometry(1, 0.07, 0.2), tint: PAINT, look: new MeshStandardMaterial({ roughness: 0.45, metalness: 0.3 }), shadow: { aside, dark: 0.4 },
      flight: { fall: 11, drag: 2.2, bounce: 0.3, lies: 0.035, stands: 0.44 },
      each: (_i, r) => ({ out: 1.4 + 3.4 * r(), up: 1.4 + 3 * r(), lasts: 1.8 + 1.2 * r(), size: 0.14 + 0.24 * r(), spin: 4 + 8 * r(), from: 0.9 }),
    }),
    // EXTRA, MURDER, STRIKE, FOG, RAID, FINAL: the papers it sold.
    new Bits({
      most: many(34), shape: sheet(0.8, 1, 4), solid: true, uniforms: { print, flash }, shadow: { aside, dark: 0.34 },
      flight: { fall: 2.3, drag: 1.25, sinks: 1, lies: 0.08, stands: 0.4 }, bend: 'q.y += (q.x * q.x * .9 - .05 + .10 * sin(q.z * 7. + age * 6. + vPick * 50.)) * (.25 + .75 * aloft) * (fract(vPick * 31.) < .5 ? -1. : 1.);',
      each: (i, r) => ({ out: 0.9 + 3.3 * r(), up: 2.6 + 5 * r(), lasts: 2.7 + 1.7 * r(), size: 0.36 + 0.16 * r(), spin: 5 + 9 * r(), from: 0.8, after: 0.06 * r(), pick: ((i % 6) + 0.05 + 0.9 * r()) / 6 }),
      head: 'uniform sampler2D print; uniform float flash;',
      look: `
        vec2 q = vec2(vQ.x / .8, vQ.z) + .5; float n = floor(vPick * 6.);
        float front = texture2D(print, vec2((72. + n * 104. + q.x * 96.) / 1024., 1. - (264. + q.y * 120.) / 512.)).r;
        // Inside, four columns of small print.
        float row = step(.35, fract(q.y * 26.)), col = step(.08, fract(q.x * 4.)), inside = .86 - .34 * row * col * step(.06, q.y) * step(q.y, .95) * step(fract(sin(floor(q.y * 26.) * 7.1 + floor(q.x * 4.)) * 91.7), .9);
        float c = gl_FrontFacing ? front : inside;
        gl_FragColor = vec4(vec3(c * (.30 + .55 * abs(normalize(vN).y) + .4 * flash)), 1.);`,
    }),
  ]);
}
