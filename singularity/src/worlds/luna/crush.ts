/**
 * A garden under a dome, breached. There is no air outside: what was in there leaves in a straight glittering sheet of ice,
 * and the panes, the leaves and the oranges go up slowly, tumbling, and come down as slowly.
 */
import { BufferAttribute, BufferGeometry, IcosahedronGeometry, MeshStandardMaterial, type IUniform, type Vector2 } from 'three';
import { Bits, Crush, lump, Smoke } from '../../scene/crush';
import type { Tier } from '../../scene/world';

/** Scene units a second a second: a sixth of what it would be at home. */
const PULL = 1.9;
/** A pane, broken: three corners half a unit from the middle. */
const pane = (): BufferGeometry => { const c = 0.5 * Math.cos(Math.PI / 6); return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([0, 0, -0.5, -c, 0, 0.25, c, 0, 0.25]), 3)).setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); };
/** A leaf: two halves folded along the middle. */
const leaf = (): BufferGeometry => { const g = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-0.5, 0, 0, 0, 0.07, 0.17, 0.5, 0, 0, -0.5, 0, 0, 0.5, 0, 0, 0, 0.07, -0.17]), 3)); g.computeVertexNormals(); return g; };

export function crush(still: boolean, tier: Tier, aside: IUniform<Vector2>): Crush {
  const many = (n: number) => Math.round(n * (tier === 'low' ? 0.55 : 1)), shadow = { aside, dark: 0.5 };
  return new Crush(still, [
    // The air: out with a rush, thin at once, and frozen as it goes.
    new Smoke({ most: many(30), seconds: 1.05, reach: 2.9, rise: 1.3, size: [0.24, 1.15], tint: () => 0xe4efff, full: 0.62, order: 8.5 }),
    new Bits({
      most: many(230), shape: new IcosahedronGeometry(0.5, 0), order: 9,
      flight: { fall: 0.5, drag: 0.55, lies: 0.5 },
      each: (_i, r) => ({ out: 1.6 + 5.4 * r(), up: 0.25 + 2.6 * r() ** 2, lasts: 0.7 + 1.5 * r(), size: 0.016 + 0.034 * r() ** 2, spin: 24, from: 0.7, after: 0.2 * r() * r() }),
      look: 'float on = pow(abs(normalize(vN).y), 2.); gl_FragColor = vec4(mix(vec3(.42, .62, .86), vec3(1.), on), (.45 + .55 * on) * smoothstep(0., .45, vLeft));',
    }),
    new Bits({
      most: many(34), shape: pane(), order: 8, shadow: { aside, dark: 0.2 }, shrink: false,
      flight: { fall: PULL, drag: 0.35, bounce: 0.3, lies: 0.03, stands: 0.36 }, bend: 'q.x *= mix(.45, 1.2, fract(vPick * 13.7)); q.x += q.z * (fract(vPick * 5.31) - .5);',
      each: (_i, r) => ({ out: 0.5 + 1.5 * r(), up: 0.9 + 1.5 * r(), lasts: 2.6 + 1.3 * r(), size: 0.22 + 0.28 * r(), spin: 5 + 9 * r(), from: 0.85 }),
      look: `
        vec2 u = vQ.xz; float d = .25 - max(u.y, max(dot(u, vec2(.8660, -.5)), dot(u, vec2(-.8660, -.5)))), edge = 1. - smoothstep(.0, .02 + fwidth(d), d);
        vec3 n = normalize(vN), v = normalize(eye); float sun = pow(abs(dot(reflect(v, n), normalize(vec3(-.87, .36, .33)))), 30.);
        gl_FragColor = vec4(mix(vec3(.55, .72, .82), vec3(1.), max(edge * .6, sun)), min(1., .16 + edge * .55 + sun) * smoothstep(0., .2, vLeft));`,
    }),
    new Bits({
      most: many(46), shape: leaf(), shadow, look: new MeshStandardMaterial({ roughness: 0.7, side: 2 }),
      flight: { fall: PULL, drag: 0.4, bounce: 0.15, lies: 0.02, stands: 0.3 }, dye: 'diffuseColor.rgb = vPick < .3 ? vec3(.05, .27, .035) : vPick < .55 ? vec3(.028, .19, .025) : vPick < .85 ? vec3(.115, .445, .048) : vec3(.238, .584, .091);',
      each: (_i, r) => ({ out: 0.3 + 1.7 * r(), up: 0.8 + 2.2 * r(), lasts: 2.6 + 1.6 * r(), size: 0.15 + 0.14 * r(), spin: 4 + 9 * r(), from: 0.7 }),
    }),
    // From the tree in the middle.
    new Bits({
      most: many(15), shape: new IcosahedronGeometry(0.5, 2), shadow, look: new MeshStandardMaterial({ roughness: 0.5 }), dye: 'diffuseColor.rgb = vPick < .75 ? vec3(.91, .32, .018) : vec3(.74, .05, .023);',
      flight: { fall: PULL, drag: 0.35, bounce: 0.5, lies: 0.5, stands: 0.5 },
      each: (_i, r) => ({ out: 0.5 + 1.6 * r(), up: 1 + 1.7 * r(), lasts: 3 + 1.2 * r(), size: 0.085 + 0.035 * r(), spin: 8 * r(), from: 0.7 }),
    }),
    // And the soil it stood in.
    new Bits({
      most: many(40), shape: lump(4), shadow, look: new MeshStandardMaterial({ roughness: 1 }), dye: 'diffuseColor.rgb = mix(vec3(.06, .037, .023), vec3(.49, .45, .38), step(.6, vPick)) * (.7 + .6 * fract(vPick * 9.));',
      flight: { fall: PULL, drag: 0.35, bounce: 0.25, lies: 0.4, stands: 0.45 },
      each: (_i, r) => ({ out: 0.5 + 2 * r(), up: 0.5 + 1.5 * r(), lasts: 2.2 + 1.2 * r(), size: 0.05 + 0.1 * r() ** 2, spin: 3 + 7 * r(), from: 0.9 }),
    }),
  ]);
}
