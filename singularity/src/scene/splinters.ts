/** What is left of a wooden Cabeza: splinters torn off along the grain, a few lumps, and sawdust that hangs a moment. Its colour is that of the wood it was cut from. */
import { MeshStandardMaterial, type IUniform, type Vector2 } from 'three';
import { Bits, lump, Smoke, splinter, type Part, type Tint } from './crush';
import type { Tier } from './world';

/** Paler where the wood has just been torn, with its grain along it. */
const GRAIN = `
  float grain = .5 + .5 * sin(vQ.z * 62. + vQ.y * 47. + sin(vQ.x * 5. + vPick * 40.) * 1.7 + vPick * 90.);
  diffuseColor.rgb *= tint * mix(.55, 1.45, .55 * grain + .45 * fract(vPick * 17.3));`;

export function splinters(tint: Tint, tier: Tier, aside: IUniform<Vector2>, share = 1): Part[] {
  const many = (n: number) => Math.max(4, Math.round(n * share * (tier === 'low' ? 0.6 : 1))), wood = () => new MeshStandardMaterial({ roughness: 0.82 }), shadow = { aside, dark: 0.3 };
  return [
    new Bits({
      most: many(92), shape: splinter(), tint, look: wood(), dye: GRAIN, shadow, bend: 'q.yz *= mix(.9, 2.3, fract(vPick * 7.7));',
      flight: { fall: 12.5, drag: 2.1, bounce: 0.36, lies: 0.06, stands: 0.4 },
      each: (_i, r) => { const force = 0.3 + 0.7 * r() ** 1.3; return { out: 1.6 + 5.6 * force, up: 1.2 + 4.4 * r() * force, lasts: 1.2 + 1.1 * r(), size: 0.2 + 0.5 * r() ** 1.4, spin: 4 + 12 * r(), from: 0.94, after: 0.03 * r() }; },
    }),
    new Bits({
      most: many(22), shape: lump(5), tint, look: wood(), dye: GRAIN, shadow, bend: 'q *= vec3(1.25, .7, .8);',
      flight: { fall: 12.5, drag: 2.3, bounce: 0.32, lies: 0.24, stands: 0.44 },
      each: (_i, r) => { const force = 0.4 + 0.6 * r(); return { out: 1.4 + 3.6 * force, up: 1.6 + 3 * r() * force, lasts: 1.4 + 0.9 * r(), size: 0.13 + 0.19 * r(), spin: 3 + 8 * r(), from: 0.85 }; },
    }),
    new Bits({
      most: many(80), shape: lump(9), tint, solid: true, look: 'gl_FragColor = vec4(tint * (.8 + .5 * vPick) * (.6 + .5 * abs(normalize(vN).y)), 1.);',
      flight: { fall: 3.4, drag: 4.2, bounce: 0.1, lies: 0.3, stands: 0.4 },
      each: (_i, r) => ({ out: 1.5 + 6 * r(), up: 0.5 + 1.5 * r(), lasts: 0.7 + 0.8 * r(), size: 0.018 + 0.026 * r(), spin: 6, from: 0.96, after: 0.06 * r() }),
    }),
    new Smoke({ most: many(18), seconds: 1.5, reach: 1.25, rise: 0.4, size: [0.24, 0.72], tint, full: 0.42 }),
  ];
}
