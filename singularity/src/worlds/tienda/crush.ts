/** A Cabeza crushed in the store: splinters of the set it belonged to, and everything in the bargain bin goes up with it, price tags and trading stamps. */
import { SRGBColorSpace, type IUniform, type Vector2 } from 'three';
import { Bits, Crush, sheet, type Tint } from '../../scene/crush';
import { painted, type Bin } from '../../scene/kit';
import { splinters } from '../../scene/splinters';
import type { Tier } from '../../scene/world';

const W = 192, H = 108;
/** Six tags to a sheet, in the inks of the season. */
const TAGS = [
  { back: '#e07b22', ink: '#fff6e2', big: 'SALE', font: "italic 800 58px 'Libre Franklin'" }, { back: '#e9b23a', ink: '#3a1d10', big: '88¢', font: "900 62px 'Libre Franklin'" }, { back: '#f3e9cf', ink: '#b4311f', big: '½ OFF', font: "900 48px 'Libre Franklin'" },
  { back: '#b4351f', ink: '#fff2d8', big: '$3.99', font: "700 54px 'Bodoni Moda'" }, { back: '#6f7f36', ink: '#f6eed4', big: '10', font: "700 74px 'Bodoni Moda'" }, { back: '#f6efdc', ink: '#2e2118', big: '2 / $5', font: "900 46px 'Libre Franklin'" },
] as const;
const print = () => painted(W * 3, H * 2, (g) => TAGS.forEach((t, i) => {
  g.save(); g.translate((i % 3) * W, Math.floor(i / 3) * H);
  g.fillStyle = t.back; g.fillRect(0, 0, W, H);
  g.strokeStyle = t.ink; g.lineWidth = 4; g.strokeRect(9, 9, W - 18, H - 18);
  g.fillStyle = t.ink; g.font = t.font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t.big, W / 2 + 6, H / 2 + 5, W - 52);
  g.restore();
}));

/** `bin` takes the sheet of tags, to let go of it with everything else in the store. */
export function crush(still: boolean, tier: Tier, wood: Tint, aside: IUniform<Vector2>, bin: Bin): Crush {
  const sheetOf = { value: bin.add(print()) };
  sheetOf.value.colorSpace = SRGBColorSpace;
  return new Crush(still, [
    ...splinters(wood, tier, aside, 0.75),
    new Bits({
      most: tier === 'low' ? 22 : 38, shape: sheet(1, 0.5625, 3), solid: true, uniforms: { tags: sheetOf }, shadow: { aside, dark: 0.24 },
      flight: { fall: 2.5, drag: 1.5, sinks: 1.15, lies: 0.09, stands: 0.34 }, bend: 'q.y += (q.x * q.x * .5 - .04) * sin(age * 5. + vPick * 40.) * aloft;',
      each: (i, r) => ({ out: 1.4 + 3.4 * r(), up: 2.6 + 4.2 * r(), lasts: 2.1 + 1.3 * r(), size: 0.31 + 0.17 * r(), spin: 6 + 9 * r(), from: 0.8, pick: ((i % 6) + 0.05 + 0.9 * r()) / 6 }),
      head: 'uniform sampler2D tags;',
      look: `
        // A tag has two corners off and a hole for its string.
        vec2 q = vQ.xz; if (abs(q.y) > .28 - max(0., -.36 - q.x) * 1.1 || length(q - vec2(-.41, 0.)) < .034) discard;
        float n = floor(vPick * 6.); vec2 at = vec2((mod(n, 3.) + q.x + .5) / 3., 1. - (floor(n / 3.) + q.y / .5625 + .5) / 2.);
        vec3 c = gl_FrontFacing ? texture2D(tags, at).rgb : vec3(.72, .60, .40);
        gl_FragColor = vec4(c * (.55 + .5 * abs(normalize(vN).y)), 1.);`,
    }),
  ]);
}
