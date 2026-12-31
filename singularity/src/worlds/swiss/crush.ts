/** The four printed worlds, each breaking in ink: arcs after a concert poster, the dots of an information board, a disc that comes apart into dots, and a forme of type upset over the page. */
import type { IUniform, Vector2 } from 'three';
import { Bits, Crush, sheet, Stain } from '../../scene/crush';
import type { Tier } from '../../scene/world';
import { glsl } from './ink';
import { Page, type Glyphs } from './type';

/** Thick arcs, each half as wide again as the one inside it, wound out of the circle that was there and wound up again. */
export const arcs = (still: boolean, red: string): Crush => new Crush(still, [new Stain({
  reach: 3.6, seconds: 1.5, high: 0.009,
  glsl: `
    float r = length(p), turn = atan(p.y, p.x) / 6.2832 + .5, R = .52, ink = 0., px = fwidth(r) + 1e-5;
    for (int i = 0; i < 7; i++) {
      float f = float(i), w = .055 * pow(1.46, f), e = 1. - pow(1. - clamp((t + .03 - .016 * f) / .42, 0., 1.), 4.), off = clamp((t - .74 - .035 * f) / .46, 0., 1.); off *= off;
      float way = mod(f, 2.) * 2. - 1., from = floor(h1(vec2(f, seed * 40.)) * 16.) / 16. + way * .19 * e, long_ = (4. + floor(h1(vec2(f + 9., seed * 70.)) * 6.)) / 16.;
      float s = fract((turn - from) * way), k = 6.2832 * r, arc = smoothstep(-px, px, (s - long_ * off) * k) * smoothstep(-px, px, (long_ * e - s) * k);
      ink = max(ink, arc * smoothstep(-px, px, r - R) * smoothstep(-px, px, R + w - r)); R += w * 1.62;
    }
    return vec4(${glsl(red)}, ink);`,
})]);

/** The panel is a field of small discs, and a wave turns them over: orange, yellow, orange, and back to blue. */
export const discs = (still: boolean, first: string, second: string, back: string): Crush => new Crush(still, [new Stain({
  reach: 5.6, seconds: 1.7, high: 0.006,
  glsl: `
    vec2 g = (p + mid) / Q * 5., id = floor(g), c = fract(g) - .5; vec2 at = (id + .5) / 5. * Q - mid; float d = length(at), own = h1(id + seed * 9.), u = t + .06 - d / 8.6 - .05 * own, hold = .20 + .30 * h1(id + 3.);
    if (u <= 0. || u >= hold + .15 || own > 1.25 - d / 5.) return vec4(0.);
    // Seen from above, a disc that turns is a circle that closes and opens again.
    float over = clamp(u / .11, 0., 1.), again = clamp((u - hold) / .13, 0., 1.), wide = max(.06, abs(cos(3.1416 * (over + again)))); bool front = over > .5 && again < .5;
    float q = length(vec2(c.x, c.y / wide)), a = fwidth(length(g - id - .5)) + 1e-4, disc = smoothstep(.41 + a, .41 - a, q);
    vec3 ink = front ? mix(${glsl(first)}, ${glsl(second)}, step(.5, fract(d * .58 + .1))) : ${glsl(back)};
    return vec4(ink * (.80 + .20 * wide + .22 * c.x), disc);`,
})]);

/** Every seed of a sunflower stands a golden angle on from the last; so do these, and each is smaller than the one before. */
export function dots(still: boolean, tier: Tier, ink: string): Crush {
  const most = tier === 'low' ? 90 : 140, DRAG = 5.2;
  return new Crush(still, [new Bits({
    most, shape: sheet(1, 1, 1), solid: true, tint: { dark: 0, light: 0xffffff },
    flight: { fall: 9, drag: DRAG, lies: 0.12, stands: 0.5 },
    each: (i) => { const far = Math.sqrt((i + 0.5) / most); return { out: far * 2.7 * DRAG, up: 0.001, lasts: 0.75 + 0.75 * far, size: 0.29 - 0.2 * far, bearing: i * 2.39996, from: 0.35 }; },
    look: `float r = length(vQ.xz) * 2., a = fwidth(r) + 1e-4, rim = max(.3, min(.80, 1. - 1.8 * a)); if (r > 1.) discard; gl_FragColor = vec4(mix(tint, ${glsl(ink)}, smoothstep(rim - a, rim, r)), 1.);`,
  })]);
}

/** Upset type: the letters of the piece that was there, as far as they roll. Every so often one is red. */
export function type(still: boolean, tier: Tier, glyphs: Glyphs, ink: string, red: string, aside: IUniform<Vector2>): Crush {
  const cut = (letter: string) => { const page = new Page(glyphs); page.type('archivo', letter, 1, { x: 0, z: 0.5, color: ink, align: 'centre' }); const [g, none] = page.geometries(); none.dispose(); return g; };
  return new Crush(still, [
    ...['C', 'A', 'B', 'E', 'Z', 'A'].map((letter, k) => new Bits({
      most: tier === 'low' ? 5 : 8, shape: cut(letter), solid: true, shadow: { aside, dark: 0.2 },
      flight: { fall: 11, drag: 2, bounce: 0.3, lies: 0.05, stands: 0.42 },
      each: (i, r) => ({ out: 1.2 + 4.6 * r(), up: 1.8 + 3.8 * r(), lasts: 1.5 + 0.9 * r(), size: i ? 0.2 + 0.26 * r() : 0.72, spin: 5 + 10 * r(), from: 0.85, bearing: ((k + i * 6.37 + 0.5 * r()) / 6) * 2 * Math.PI, pick: r() }),
      look: `gl_FragColor = vec4(vPick > .8 ? ${glsl(red)} : ${glsl(ink)}, 1.);`,
    })),
    // The heavy rule that strikes a line out.
    new Stain({
      reach: 3.4, seconds: 1.2, high: 0.009,
      glsl: `
        vec2 q = p - box.zw; q = mat2(.866, -.5, .5, .866) * q; float go = 1. - pow(1. - min(t / .26, 1.), 4.), left = clamp((t - .55) / .5, 0., 1.); left *= left; float x0 = mix(-3., 3., left), x1 = mix(-3., 3., go);
        return vec4(${glsl(red)}, fill(max(abs(q.y) - .15, max(x0 - q.x, q.x - x1))));`,
    }),
  ]);
}
