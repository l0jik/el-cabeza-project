/**
 * A Cabeza is a disc of glass with light in it. Brought down on, it bursts: slivers with their edges still lit, small
 * cubes of what was inside, and through the floor a front of fine squares that lets go of its light as it runs.
 */
import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry } from 'three';
import type { Player } from '../../core/types';
import { Bits, Crush, Stain } from '../../scene/crush';
import type { Tier } from '../../scene/world';

/** Three corners, lying flat, half a unit from the middle. */
const sliver = (): BufferGeometry => {
  const c = 0.5 * Math.cos(Math.PI / 6);
  return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([0, 0, -0.5, -c, 0, 0.25, c, 0, 0.25]), 3)).setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
};

export function burst(still: boolean, tier: Tier, tint: Record<Player, number>): Crush {
  const many = tier === 'low' ? 0.6 : 1, wedges = Math.round(26 * many);
  return new Crush(still, [
    new Stain({
      tint, blending: AdditiveBlending, reach: 5.6, seconds: 1.5, high: 0.009, order: 5,
      glsl: `
        float d = sdBox(p - box.zw, box.xy), out_ = max(d, 0.), go = 1. - pow(1. - min(t / 1.15, 1.), 2.6), front = go * 4.6;
        vec3 c = mix(tint, vec3(1.), .4 * exp(-t * 9.)) * exp(-out_ * 2.3) * exp(-t * 5.) * 1.15;
        // The front, along the lattice like everything here, and behind it squares a sixth as wide that go out one by one.
        float edge = (line(d - front, .022) * 1.2 + exp(-abs(d - front) * 11.) * .42) * (1. - go);
        vec2 fine = (p + mid) / Q * 6., id = floor(fine), f = abs(fract(fine) - .5); float at = sdBox((id + .5) / 6. * Q - mid - box.zw, box.xy), late = (front - at) / 1.5;
        float on = step(h1(id + seed * 91.), (1. - late) * .62) * step(0., late) * step(0., at) * (.35 + .65 * h1(id * 1.7 + floor(t * 14.)));
        float cell = on * (1. - smoothstep(.30, .42, max(f.x, f.y))) * (1. - go * go);
        c += tint * (edge + cell * .75) + vec3(.6) * cell * step(.93, h1(id + 5.));
        return vec4(c, 1.);`,
    }),
    // The glass: thick wedges of the disc first, then splinters of it.
    new Bits({
      most: wedges + Math.round(64 * many), shape: sliver(), tint, blending: AdditiveBlending, order: 6.2, shrink: false,
      flight: { fall: 11.5, drag: 1.7, bounce: 0.34, lies: 0.02, stands: 0.36 },
      bend: 'q.x *= mix(.4, 1.15, fract(vPick * 13.7)); q.x += q.z * (fract(vPick * 5.31) - .5) * 1.1;',
      each: (i, r) => {
        const big = i < wedges, force = 0.35 + 0.65 * r() ** 1.4;
        return big
          ? { out: 1.4 + 3.6 * force, up: 1.6 + 3 * r() * force, lasts: 1.05 + 0.75 * r(), size: 0.3 + 0.24 * r(), spin: 5 + 7 * r(), from: 0.75, bearing: ((i + r()) / wedges) * 2 * Math.PI }
          : { out: 2 + 6.4 * force, up: 1 + 4.6 * r() * force, lasts: 0.65 + 0.85 * r(), size: 0.09 + 0.15 * r(), spin: 8 + 14 * r(), from: 0.9, after: 0.03 * r() };
      },
      look: `
        vec2 u = vQ.xz; float d = .25 - max(u.y, max(dot(u, vec2(.8660, -.5)), dot(u, vec2(-.8660, -.5)))), a = fwidth(d) + 1e-4;
        float edge = 1. - smoothstep(.012, .012 + a * 1.3, d), glow = exp(-d * 13.) * .32;
        vec3 n = normalize(vN), v = normalize(eye); float glint = pow(abs(dot(reflect(v, n), normalize(vec3(.35, .82, .44)))), 26.);
        float die = smoothstep(0., .3, vLeft) * step(.22 * (1. - smoothstep(.1, .45, vLeft)), fract(sin(floor(age * 26.) * 12.99 + vPick * 78.2) * 43758.5));
        gl_FragColor = vec4((mix(tint, vec3(1.), .12) * edge * .95 + tint * (glow + .07) + vec3(.85, .96, 1.) * glint * .8) * die, 1.);`,
    }),
    // What was in it.
    new Bits({
      most: Math.round(54 * many), shape: new BoxGeometry(1, 1, 1), tint, blending: AdditiveBlending, order: 6.1,
      flight: { fall: 7.5, drag: 2.4, bounce: 0.3, lies: 0.5, stands: 0.7 },
      each: (_i, r) => { const force = 0.3 + 0.7 * r(); return { out: 1 + 4.4 * force, up: 1.4 + 3.8 * r(), lasts: 0.6 + 0.9 * r(), size: 0.028 + 0.06 * r() ** 2, spin: 3 * r(), from: 0.9 * r(), after: 0.05 * r() }; },
      look: `
        vec3 q = abs(vQ), n = abs(normalize(vN)); float side = max(min(q.x, q.y), max(min(q.y, q.z), min(q.x, q.z)));
        gl_FragColor = vec4(mix(tint, vec3(1.), .35 * step(.8, vPick)) * (.30 + .5 * n.y + .5 * smoothstep(.36, .46, side)) * smoothstep(0., .4, vLeft), 1.);`,
    }),
  ]);
}
