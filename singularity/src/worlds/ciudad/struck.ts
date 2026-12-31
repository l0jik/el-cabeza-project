/** On a drawing nothing is crushed: it comes undone. The lines the building was drawn with fly off the sheet, straight ones and arcs of its dome, and the red pencil goes over the place. */
import type { ColorRepresentation } from 'three';
import { Bits, Crush, sheet } from '../../scene/crush';
import type { Tier } from '../../scene/world';

export function struck(still: boolean, tier: Tier, line: ColorRepresentation): Crush {
  const many = (n: number) => Math.round(n * (tier === 'low' ? 0.6 : 1)), tint = { dark: line, light: line }, flight = { fall: 6.2, drag: 2.3, bounce: 0.12, lies: 0.05, stands: 0.36 };
  return new Crush(still, [
    new Bits({
      most: many(72), shape: sheet(1, 1, 1), tint, order: 5, shrink: false, flight,
      // As thick as every other line on the sheet, however long.
      bend: 'q.z *= (fract(vPick * 7.) < .3 ? .034 : .018) / max(big, .02);',
      each: (_i, r) => ({ out: 1 + 4.2 * r(), up: 1.2 + 3 * r(), lasts: 1 + 1.2 * r(), size: 0.09 + 0.42 * r() ** 1.5, spin: 2 + 7 * r(), from: 0.85, after: 0.05 * r() }),
      look: 'gl_FragColor = vec4(tint, .95 * smoothstep(0., .35, vLeft));',
    }),
    new Bits({
      most: many(20), shape: sheet(1, 1, 1), tint, order: 5, shrink: false, flight,
      each: (_i, r) => ({ out: 1 + 3.2 * r(), up: 1.6 + 2.6 * r(), lasts: 1.3 + 1 * r(), size: 0.34 + 0.5 * r(), spin: 2 + 6 * r(), from: 0.7 }),
      look: `
        float r = length(vQ.xz), a = fract(atan(vQ.z, vQ.x) / 6.2832 + vPick), w = fwidth(r) + 1e-4, on = smoothstep(.018 + w, .018, abs(r - .46)) * step(a, .12 + .32 * fract(vPick * 9.));
        gl_FragColor = vec4(tint, on * .95 * smoothstep(0., .35, vLeft));`,
    }),
  ]);
}
