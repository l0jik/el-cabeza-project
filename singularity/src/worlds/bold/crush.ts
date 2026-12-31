/** The four constructed looks, each breaking in its own way: concrete and its iron, a composition taken apart along its own lines, stickers, a machine that comes down on what was left in it. */
import { BoxGeometry, CylinderGeometry, IcosahedronGeometry, MeshLambertMaterial, MeshStandardMaterial, TorusGeometry, type IUniform, type Vector2 } from 'three';
import type { Player } from '../../core/types';
import { Bits, Crush, lump, sheet, Smoke, Stain } from '../../scene/crush';
import type { Tier } from '../../scene/world';
import { CRACKS } from '../monolith/crush';

const fewer = (tier: Tier) => (n: number): number => Math.round(n * (tier === 'low' ? 0.55 : 1));

/** Concrete: chunks with the reinforcement torn out of them, grey dust, and the slab cracked right through. The cracks close as if it had never been. */
export function concrete(still: boolean, tier: Tier, aside: IUniform<Vector2>): Crush {
  const many = fewer(tier), CAST: Record<Player, number> = { dark: 0x3f3c39, light: 0xc4c0b6 }, cast = () => new MeshStandardMaterial({ roughness: 0.95 }), shadow = { aside, dark: 0.36 };
  const dye = 'diffuseColor.rgb = tint * (.62 + .6 * fract(vPick * 13.)) * (.94 + .1 * sin(vQ.x * 60.) * sin(vQ.z * 53. + vPick * 9.));';
  return new Crush(still, [
    new Stain({
      reach: 4, seconds: 2.7, high: 0.006, head: CRACKS,
      glsl: `
        vec2 c = split(p, 1. - pow(1. - min(t / .16, 1.), 3.)); float shut = smoothstep(1.7, 2.6, t) * .06, a = fwidth(c.x) + 1e-4, open = smoothstep(a, -a, c.x + shut), chipped = smoothstep(.05, .0, c.x + shut) * step(.45, h1(floor((p + mid) * 34.)));
        return vec4(mix(vec3(.55, .53, .49), vec3(.012), open), max(open * .95, chipped * .5) * (1. - smoothstep(2.2, 2.7, t)));`,
    }),
    new Bits({
      most: many(30), shape: lump(31), tint: CAST, look: cast(), dye, shadow, bend: 'q *= vec3(1. + .4 * sin(vPick * 40.), .85, 1. + .3 * cos(vPick * 57.));',
      flight: { fall: 12, drag: 2.1, bounce: 0.22, lies: 0.3, stands: 0.46 },
      each: (_i, r) => { const force = 0.4 + 0.6 * r(); return { out: 1.2 + 3.4 * force, up: 1.4 + 2.8 * r() * force, lasts: 1.7 + 1 * r(), size: 0.17 + 0.26 * r() ** 1.3, spin: 2 + 6 * r(), from: 0.88 }; },
    }),
    new Bits({
      most: many(66), shape: lump(17), tint: CAST, look: cast(), dye, shadow,
      flight: { fall: 12, drag: 2, bounce: 0.28, lies: 0.36, stands: 0.46 },
      each: (_i, r) => { const force = 0.3 + 0.7 * r(); return { out: 1.6 + 5 * force, up: 1 + 4 * r() * force, lasts: 1.1 + 1.1 * r(), size: 0.034 + 0.095 * r() ** 1.8, spin: 4 + 12 * r(), from: 0.94, after: 0.04 * r() }; },
    }),
    // Reinforcing bar, bent.
    new Bits({
      most: many(12), shape: new CylinderGeometry(0.028, 0.028, 1, 6, 6).rotateZ(Math.PI / 2), tint: { dark: 0x7a3f22, light: 0x7a3f22 }, look: new MeshStandardMaterial({ roughness: 0.7, metalness: 0.4 }), shadow,
      flight: { fall: 12, drag: 2, bounce: 0.34, lies: 0.03, stands: 0.4 }, bend: 'q.z += (q.x * q.x - .08) * (fract(vPick * 7.) - .5) * 2.6;',
      each: (_i, r) => ({ out: 1.4 + 3 * r(), up: 2 + 3 * r(), lasts: 1.9 + 0.9 * r(), size: 0.4 + 0.36 * r(), spin: 4 + 8 * r(), from: 0.8 }),
    }),
    new Smoke({ most: many(36), seconds: 2.1, reach: 1.9, rise: 0.4, size: [0.28, 0.9], tint: () => 0xc6c2b9, full: 0.62 }),
  ]);
}

/** Red, blue, yellow, black, white, grey, in the linear light shaders work in. */
const PRIMARY = 'vec3 primary(float n) { return n < .26 ? vec3(.68, .02, .013) : n < .50 ? vec3(.011, .05, .352) : n < .76 ? vec3(.88, .58, .007) : n < .88 ? vec3(.0044) : vec3(.69, .72, .73); }';
/** The composition comes apart: fields fly off, always along its axes; the squares round about take their colours and give them back, a step at a time; and along the black lines small blocks run off, as in Broadway Boogie Woogie. */
export function composition(still: boolean, tier: Tier, aside: IUniform<Vector2>): Crush {
  const many = fewer(tier);
  return new Crush(still, [
    new Stain({
      reach: 5.4, seconds: 1.75, high: 0.004, head: PRIMARY,
      glsl: `
        vec2 g = (p + mid) / Q + cells * .5, id = floor(g), home = floor(mid / Q + cells * .5), o = abs(id - home); float steps = o.x + o.y, own = h1(id + seed * 77.);
        // Each has two turns, in time with everything else here: eight to the second.
        float beat = floor(t * 8.), from = steps + floor(own * 2.), until = from + 2. + floor(h1(id + 9.) * 4.); float on = step(from, beat) * step(beat, until) * step(steps, 4.5) * step(own, .92 - .14 * steps) * step(.5, steps);
        vec3 c = primary(fract(own * 13. + step(from + 2., beat) * .37)); vec2 f = abs(g - id - .5);
        // Some hold a field within a field.
        float inner = step(.62, h1(id + 21.)) * step(max(f.x, f.y), .24); c = mix(c, primary(fract(own * 29.)), inner);
        return vec4(c, on);`,
    }),
    new Stain({
      reach: 6, seconds: 1.5, high: 0.052, order: 4.5, head: PRIMARY,
      glsl: `
        vec2 g = (p + mid) / Q + cells * .5, near = floor(g + .5), d = abs(g - near) * Q, home = floor(mid / Q + cells * .5) + .5; float w = .046, front = t * 6.2;
        if (min(d.x, d.y) > w || min(near.x, near.y) < 0. || near.x > cells.x || near.y > cells.y) return vec4(0.);
        bool level_ = d.y < d.x; float line_ = level_ ? near.y : near.x, along = level_ ? g.x - home.x : g.y - home.y, aside_ = abs(line_ - (level_ ? home.y : home.x)); if (aside_ > 2.6) return vec4(0.);
        // Blocks a sixth of a square long that run away from it, faster near the front.
        float run = abs(along) * 6. - floor(t * 24.) * .62, n = floor(run), a = h1(vec2(n, line_ * 3. + (level_ ? 1. : 40.) + step(0., along) * 7. + seed * 50.));
        float on = step(a, .42) * step(abs(along), front - aside_ * .8) * step(front - aside_ * .8 - 3.4, abs(along)) * step(fract(run), .84);
        return vec4(primary(fract(a * 17.)), on);`,
    }),
    new Bits({
      most: many(30), shape: new BoxGeometry(1, 0.13, 0.62), look: new MeshLambertMaterial({}), shadow: { aside, dark: 0.34 }, uniforms: {}, bend: 'q.z *= mix(.45, 1.6, fract(vPick * 5.3));',
      dye: `vec3 e = abs(vQ) - vec3(.5, .065, .31); diffuseColor.rgb = max(e.x, e.z) > -.055 || abs(vQ.y) < .06 ? vec3(.0044) : vPick < .32 ? vec3(.68, .02, .013) : vPick < .56 ? vec3(.011, .05, .352) : vPick < .82 ? vec3(.88, .58, .007) : vec3(.92, .91, .87);`,
      flight: { fall: 10.5, drag: 2.1, bounce: 0.26, lies: 0.07, stands: 0.42 },
      each: (i, r) => ({ out: 1.4 + 4 * r(), up: 1.8 + 3 * r(), lasts: 1.2 + 0.9 * r(), size: 0.17 + 0.2 * r(), spin: Math.PI * (2 + Math.floor(3 * r())), from: 0.9, bearing: (i % 4) * (Math.PI / 2) + (r() - 0.5) * 0.5 }),
    }),
  ]);
}

/** Stickers, die cut, each with its hard black edge and its hard black shadow, out of a burst from a comic. */
export function stickers(still: boolean, tier: Tier, aside: IUniform<Vector2>): Crush {
  const many = fewer(tier);
  const shapes = `
    float star(vec2 p, float n, float dent) { float a = atan(p.x, p.y), k = 6.2832 / n; a = abs(mod(a + k * .5, k) - k * .5); vec2 q = length(p) * vec2(sin(a), cos(a)), u = vec2(sin(k * .5), cos(k * .5)) * dent, d = u - vec2(0., 1.); return dot(q - vec2(0., 1.), normalize(vec2(-d.y, d.x)) * sign(d.x)); }
    float box2(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }
    float bolt(vec2 p) { p.x -= p.y * .38; return min(box2(p - vec2(-.16, .36), vec2(.24, .46)), min(box2(p - vec2(.16, -.36), vec2(.24, .46)), box2(p, vec2(.46, .13)))); }
    /** 0 a star, 1 a burst, 2 a bolt, 3 a ring, 4 a cross. */
    float cut(vec2 p, float n) { return n < .5 ? star(p, 5., .50) : n < 1.5 ? star(p, 12., .70) : n < 2.5 ? bolt(p) : n < 3.5 ? abs(length(p) - .55) - .27 : min(box2(p, vec2(.24, .80)), box2(p, vec2(.80, .24))); }`;
  return new Crush(still, [
    new Stain({
      reach: 3.6, seconds: 0.95, high: 0.016,
      glsl: `
        vec2 q = (p - box.zw) / (box.xy / min(box.x, box.y)); float a = atan(q.y, q.x) / 6.2832, r = length(q), s = 1. - pow(1. - min(t / .34, 1.), 3.) * cos(t * 14.), gone = smoothstep(.45, .95, t);
        float R1 = (.75 + 1.65 * s) * (.80 + .28 * abs(fract(a * 15. + seed) - .5) * 2.), R2 = (.55 + 1.05 * s) * (.78 + .32 * abs(fract(a * 11.) - .5) * 2.), hole = 2.6 * gone;
        float one = fill(r - R1) * (1. - fill(r - hole)), two = fill(r - R2) * (1. - fill(r - hole)); vec3 c = mix(vec3(1., .077, .32), vec3(1., .75, .075), two);
        float ink = max(fill(r - R1) - fill(r - R1 + .075), max((fill(r - R2) - fill(r - R2 + .07)) * step(hole, R2), fill(r - hole - .07) * step(.001, gone)));
        return vec4(mix(c, vec3(0.), ink), one);`,
    }),
    new Bits({
      most: many(34), shape: sheet(1, 1, 1), solid: true, shadow: { aside, dark: 1 },
      flight: { fall: 10, drag: 2, bounce: 0.36, lies: 0.08, stands: 0.4 }, head: shapes,
      each: (i, r) => ({ out: 1.6 + 4.4 * r(), up: 2.4 + 3.4 * r(), lasts: 1.2 + 0.7 * r(), size: 0.3 + 0.26 * r(), spin: Math.PI * (2 + 2 * Math.floor(2 * r())), from: 0.85, pick: ((i % 5) + 0.02 + 0.96 * r()) / 5 }),
      look: `
        float d = cut(vQ.xz * 2.24, floor(vPick * 5.)), n = fract(vPick * 5.); if (d > .10) discard;
        vec3 c = n < .3 ? vec3(1., .077, .32) : n < .55 ? vec3(1., .75, .075) : n < .8 ? vec3(.198, .107, 1.) : vec3(1.);
        gl_FragColor = vec4(mix(vec3(0.), c, step(d, -.02)), 1.);`,
    }),
  ]);
}

/** The press comes down on what was left in it: nuts, washers and enamelled plates, a spray of sparks, and the hazard line round the bed runs out. */
export function press(still: boolean, tier: Tier, aside: IUniform<Vector2>): Crush {
  const many = fewer(tier), shadow = { aside, dark: 0.36 }, metal = () => new MeshStandardMaterial({ roughness: 0.34, metalness: 0.85, color: 0xb9b4aa });
  return new Crush(still, [
    new Stain({
      reach: 3.8, seconds: 1.15, high: 0.06,
      glsl: `
        float d = sdBox(p - box.zw, box.xy), go = 1. - pow(1. - min(t / .8, 1.), 3.), r = go * 2.6, w = .34 * (1. - go * .75), band = fill(abs(d - r) - w * .5), left = 1. - smoothstep(.55, 1.1, t);
        float dash = step(.5, fract((p.x + p.y) * 1.9 - t * .8)), rule = fill(abs(d - r + w * .5 + .07) - .035);
        return vec4(mix(mix(vec3(.012), vec3(.86, .53, .012), dash), vec3(.73, .022, .012), rule), max(band, rule) * left * step(0., d));`,
    }),
    new Bits({
      most: many(22), shape: new CylinderGeometry(0.5, 0.5, 0.42, 6), look: metal(), dye: '', shadow,
      flight: { fall: 12, drag: 2, bounce: 0.36, lies: 0.21, stands: 0.46 },
      each: (_i, r) => ({ out: 1.6 + 4 * r(), up: 1.6 + 3.4 * r(), lasts: 1.5 + 1 * r(), size: 0.13 + 0.1 * r(), spin: 4 + 9 * r(), from: 0.9 }),
    }),
    new Bits({
      most: many(14), shape: new TorusGeometry(0.38, 0.12, 6, 20).rotateX(Math.PI / 2), look: metal(), dye: '', shadow,
      flight: { fall: 12, drag: 1.7, bounce: 0.4, lies: 0.12, stands: 0.46 },
      each: (_i, r) => ({ out: 1.6 + 4 * r(), up: 2 + 3.4 * r(), lasts: 1.6 + 1 * r(), size: 0.19 + 0.12 * r(), spin: 5 + 10 * r(), from: 0.9 }),
    }),
    new Bits({
      most: many(30), shape: new BoxGeometry(1, 0.1, 0.6), look: new MeshStandardMaterial({ roughness: 0.6 }), shadow, bend: 'q.z *= mix(.4, 1.5, fract(vPick * 5.3));',
      dye: 'diffuseColor.rgb = (vPick < .3 ? vec3(.58, .008, .003) : vPick < .55 ? vec3(.77, .40, .002) : vPick < .8 ? vec3(.80, .77, .70) : vec3(.03)) * (.8 + .3 * fract(vPick * 31.));',
      flight: { fall: 12, drag: 2.2, bounce: 0.26, lies: 0.05, stands: 0.42 },
      each: (_i, r) => ({ out: 1.4 + 3.8 * r(), up: 1.6 + 3.2 * r(), lasts: 1.5 + 1 * r(), size: 0.17 + 0.22 * r(), spin: 4 + 8 * r(), from: 0.9 }),
    }),
    new Bits({
      most: many(60), shape: new IcosahedronGeometry(0.5, 0), order: 6.6,
      flight: { fall: 9, drag: 1.9, bounce: 0.35, lies: 0.4, stands: 0.5 },
      each: (_i, r) => ({ out: 2.4 + 6 * r(), up: 0.8 + 3 * r(), lasts: 0.35 + 0.6 * r(), size: 0.018 + 0.028 * r(), from: 0.98 }),
      look: 'gl_FragColor = vec4(mix(vec3(1., .13, .008), vec3(1., .52, .06), smoothstep(.4, 1., vLeft)), smoothstep(0., .4, vLeft));',
    }),
  ]);
}
