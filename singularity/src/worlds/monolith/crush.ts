/** Stone brought down on stone: the block under it bursts, the ground splits open from there, and what burns below shows in the cracks until they cool. */
import { IcosahedronGeometry, MeshStandardMaterial, type IUniform, type Vector2 } from 'three';
import type { Player } from '../../core/types';
import { Bits, Crush, lump, Smoke, Stain } from '../../scene/crush';
import type { Tier } from '../../scene/world';

const STONE: Record<Player, number> = { dark: 0x3c4250, light: 0xd9b27e };

/**
 * `split(p, t)`: how far from the nearest crack, less its own width there, and how far out along it. They leave the block
 * all round, wander, thin out and fork; `t` from 0 to 1 is how far they have run.
 */
export const CRACKS = `
  vec2 split(vec2 p, float t) {
    vec2 best = vec2(9., 0.);
    for (int i = 0; i < 11; i++) {
      float f = float(i), a = 6.2832 * (f + .75 * h1(vec2(f, seed * 91.))) / 11., far = (1.3 + 2.4 * h1(vec2(f + 3., seed * 57.))) * t;
      // Every third is the fork of the one before.
      vec2 from = box.zw; if (mod(f, 3.) > 1.5) { float b = 6.2832 * (f - 1. + .75 * h1(vec2(f - 1., seed * 91.))) / 11.; from += vec2(cos(b), sin(b)) * 1.15; a = b + (h1(vec2(f, seed)) - .5) * 1.5; far *= .6; }
      vec2 u = vec2(cos(a), sin(a)), q = p - from; float x = dot(q, u), y = dot(q, vec2(-u.y, u.x));
      if (x < 0. || x > far) continue;
      y += (n1(vec2(x * 2.4 + f * 7.3, seed * 31.)) - .5) * .62 * smoothstep(0., .5, x) + (n1(vec2(x * 10. + f * 13.1, 4.)) - .5) * .10;
      float d = abs(y) - .085 * (1. - x / far) * (.6 + .8 * n1(vec2(x * 6., f * 3.)));
      if (d < best.x) best = vec2(d, x);
    }
    return best;
  }`;

export function crush(still: boolean, tier: Tier, aside: IUniform<Vector2>): Crush {
  const many = (n: number) => Math.round(n * (tier === 'low' ? 0.55 : 1)), rock = () => new MeshStandardMaterial({ roughness: 0.96 }), shadow = { aside, dark: 0.34 };
  const dye = 'diffuseColor.rgb = tint * (.55 + .75 * fract(vPick * 13.)) * (.9 + .2 * sin(vQ.y * 40. + vPick * 60.));';
  return new Crush(still, [
    new Stain({
      reach: 4.2, seconds: 3.2, high: 0.02, head: CRACKS,
      glsl: `
        vec2 c = split(p, 1. - pow(1. - min(t / .28, 1.), 3.)); float heat = exp(-t * 1.) * exp(-c.y * .18), gone = 1. - smoothstep(2.2, 3.2, t), a = fwidth(c.x) + 1e-4, open = smoothstep(a, -a, c.x);
        vec3 fire = mix(vec3(.55, .035, .004), mix(vec3(1., .20, .015), vec3(1., .52, .13), smoothstep(.5, 1., heat)), smoothstep(.08, .55, heat));
        float glow = exp(-max(c.x, 0.) * 6.5) * heat * .72;
        return vec4(mix(fire * 1.2, mix(vec3(.02, .015, .013), fire * 1.35, smoothstep(.05, .3, heat)), open), max(open * .94, glow) * gone);`,
    }),
    new Bits({
      most: many(26), shape: lump(11), tint: STONE, look: rock(), dye, shadow, bend: 'q *= vec3(1. + .35 * sin(vPick * 40.), 1., 1. + .3 * cos(vPick * 57.));',
      flight: { fall: 11.5, drag: 1.9, bounce: 0.24, lies: 0.34, stands: 0.46 },
      each: (_i, r) => { const force = 0.4 + 0.6 * r(); return { out: 1.2 + 3.4 * force, up: 1.6 + 3 * r() * force, lasts: 1.9 + 1.2 * r(), size: 0.18 + 0.27 * r() ** 1.3, spin: 2 + 6 * r(), from: 0.88 }; },
    }),
    new Bits({
      most: many(74), shape: lump(23), tint: STONE, look: rock(), dye, shadow,
      flight: { fall: 11.5, drag: 1.8, bounce: 0.3, lies: 0.36, stands: 0.46 },
      each: (_i, r) => { const force = 0.3 + 0.7 * r(); return { out: 1.6 + 5.6 * force, up: 1 + 4.6 * r() * force, lasts: 1.3 + 1.2 * r(), size: 0.036 + 0.1 * r() ** 1.8, spin: 4 + 12 * r(), from: 0.94, after: 0.04 * r() }; },
    }),
    // Up out of the cracks. (Painted, not added: on ground this bright added light only turns white.)
    new Bits({
      most: many(60), shape: new IcosahedronGeometry(0.5, 0), order: 6.6,
      flight: { fall: 1.9, drag: 1.5, lies: 0.3, stands: 0.5 },
      each: (_i, r) => ({ out: 0.3 + 2.4 * r(), up: 1.1 + 1.9 * r(), lasts: 0.9 + 1.4 * r(), size: 0.022 + 0.034 * r(), from: 1 + 0.9 * r(), after: 0.05 + 0.4 * r() }),
      look: 'gl_FragColor = vec4(mix(vec3(.70, .03, .002), vec3(1., .33, .03), smoothstep(.1, .8, vLeft)) * (.85 + .3 * sin(age * 30. + vPick * 60.)), smoothstep(0., .25, vLeft));',
    }),
    new Smoke({ most: many(36), seconds: 2.4, reach: 2, rise: 0.45, size: [0.3, 0.95], tint: () => 0xc0a48f, full: 0.56 }),
  ]);
}
