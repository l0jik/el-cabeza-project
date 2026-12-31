/** The plain game's own: what is left of the wood, and the gold that is sprinkled into lacquer, thrown up with it to glint under the lamp and come down again. */
import type { IUniform, Vector2 } from 'three';
import { Bits, Crush, sheet, type Flight } from '../../scene/crush';
import { splinters } from '../../scene/splinters';
import { OWN_WOODS } from '../../scene/woods';
import type { Tier } from '../../scene/world';
import { lookOf } from '../den/wood';

/** Each flake is a mirror the size of a grain: it is dark till it turns the lamp into one's eye. */
const GOLD = `
  vec3 n = normalize(vN), back = reflect(normalize(eye), n); float glint = pow(abs(dot(back, vec3(-.626, .723, .289))), 9.);
  gl_FragColor = vec4(mix(vec3(.50, .27, .06), vec3(.82, .52, .16), vPick) * (.45 + .55 * abs(n.y)) + vec3(1., .84, .52) * glint * .9, 1.);`;

export function crush(still: boolean, tier: Tier, aside: IUniform<Vector2>): Crush {
  const many = (n: number) => Math.round(n * (tier === 'low' ? 0.55 : 1)), flight: Flight = { fall: 2.7, drag: 1.6, sinks: 0.85, lies: 0.06, stands: 0.4 };
  return new Crush(still, [
    ...splinters((lost) => lookOf(lost, OWN_WOODS), tier, aside, 0.8),
    new Bits({
      most: many(150), shape: sheet(1, 1, 1), solid: true, flight, look: GOLD,
      each: (_i, r) => ({ out: 0.6 + 4 * r(), up: 1.4 + 4 * r(), lasts: 1.9 + 1.7 * r(), size: 0.022 + 0.034 * r(), spin: 9 + 18 * r(), from: 0.88, after: 0.08 * r() }),
    }),
    // Leaf, torn.
    new Bits({
      most: many(26), shape: sheet(1, 0.7, 2), solid: true, flight, look: GOLD, shadow: { aside, dark: 0.22 }, bend: 'q.y += .18 * sin(q.x * 5. + vPick * 30.); q.x *= mix(.6, 1.35, fract(vPick * 7.));',
      each: (_i, r) => ({ out: 0.8 + 3.2 * r(), up: 1.8 + 3.6 * r(), lasts: 2.1 + 1.3 * r(), size: 0.09 + 0.11 * r(), spin: 6 + 10 * r(), from: 0.85 }),
    }),
  ]);
}
