/** Holes in the ground, looked into but never dug: the view ray is followed down to the wall, and the low sun with it. */
import { CylinderGeometry, DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry, TorusGeometry, type Object3D, type Vector3 } from 'three';
import { Q } from '../../scene/layout';
import { paintwork, Parts } from './parts';

const pit = (half: number, sun: Vector3, seed: number, body: string): Mesh => {
  const m = new Mesh(new PlaneGeometry(2 * half, 2 * half).rotateX(-Math.PI / 2), new ShaderMaterial({
    side: DoubleSide, transparent: true, depthWrite: false, uniforms: { sun: { value: sun }, seed: { value: seed } },
    vertexShader: `varying vec3 vP; varying vec3 vD;
      void main() { vP = position; vD = position - (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform vec3 sun; uniform float seed; varying vec3 vP; varying vec3 vD;
      float die(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + seed) * 43758.5453); }
      float rough(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(die(i), die(i + vec2(1., 0.)), f.x), mix(die(i + vec2(0., 1.)), die(i + 1.), f.x), f.y); }
      void main() {
        vec3 d = normalize(vD); d.y = min(d.y, -.03); vec3 c; float alpha = 1.;
        ${body}
        gl_FragColor = vec4(c, alpha);
        #include <colorspace_fragment>
      }`,
  }));
  m.position.y = 0.014;
  m.renderOrder = -4;
  return m;
};

/** Ground that has fallen in: a ragged square mouth, a rim of broken crust, one wall in the sun. */
export function collapse(sun: Vector3, seed: number): Object3D {
  return pit(0.5 * Q, sun, seed, `
    float ang = atan(vP.z, vP.x), wob = (rough(vec2(ang * 2.2 + 9., seed)) - .5) * .07 + (rough(vec2(ang * 7., 4.)) - .5) * .035;
    vec2 e = abs(vP.xz); float R = .43 + wob, r = pow(pow(e.x, 5.) + pow(e.y, 5.), .2), over = r - R;
    vec2 far = (sign(d.xz) * R - vP.xz) / (d.xz + sign(d.xz) * 1e-5); float t = max(0., min(far.x, far.y)); vec3 q = vP + d * t;
    vec3 n = far.x < far.y ? vec3(-sign(d.x), 0., 0.) : vec3(0., 0., -sign(d.z));
    // In the sun only where the way back up to it leaves by the mouth.
    vec3 s = q + sun * (-q.y / sun.y); float lit = smoothstep(.03, -.03, max(abs(s.x), abs(s.z)) - R) * max(dot(n, sun), 0.);
    float rock = .55 + .75 * rough(vec2((q.x + q.z) * 9., q.y * 14.)) * rough(vec2((q.x - q.z) * 23., q.y * 31.) + 3.);
    c = vec3(.36, .345, .32) * rock * (lit * 1.25 + .035 * exp(q.y * 2.2));
    // The crust, broken and heaved up a little: bright towards the sun, dark away from it.
    vec2 g = vec2(rough(vP.xz * 17. + .06) - rough(vP.xz * 17.), rough(vP.zx * 17. + .06) - rough(vP.zx * 17.)) * 5.;
    float crust = smoothstep(.0, .012, over); vec3 up = normalize(vec3(-g.x + sign(vP.x) * -.3 * step(e.y, e.x), 1., -g.y));
    c = mix(c, vec3(.42, .40, .375) * max(dot(up, sun), 0.) * 1.35, crust);
    alpha = 1. - smoothstep(.02, .075, over + (rough(vP.xz * 23.) - .5) * .05);`);
}

/** A transit well: a steel collar set in the ground, rings of light going down into the dark. The second pair has twin rings and burns amber. */
export function well(index: number, sun: Vector3): Object3D {
  const g = new Group(), second = index > 1, light = second ? 'vec3(1., .55, .14)' : 'vec3(.28, .66, 1.)', glow = second ? 0xffa030 : 0x6fc0ff;
  const mouth = pit(0.42, sun, index, `
    float r = length(vP.xz); if (r > .42) discard;
    float b = dot(vP.xz, d.xz), a = dot(d.xz, d.xz) + 1e-6, t = (-b + sqrt(max(0., b * b - a * (r * r - .1764)))) / a; vec3 q = vP + d * t;
    vec3 s = q + sun * (-q.y / sun.y); float lit = smoothstep(.03, -.03, length(s.xz) - .42) * max(dot(-q.xz / .42, sun.xz), 0.), deep = -q.y;
    float ring = abs(fract(deep * 2.1 + .35) - .5) * .476, line = smoothstep(.02, .012, ring), spill = exp(-ring * 16.);
    c = vec3(.34, .36, .40) * (lit * 1.2 + .02) * exp(-deep * .4) + ${light} * (line * 1.1 + spill * .16) * exp(-deep * .62);`);
  const parts = new Parts().add(new TorusGeometry(0.44, 0.032, 10, 56).rotateX(Math.PI / 2), 0xb9bec6, [0, 0.02, 0], undefined, [1, 0.8, 1]);
  parts.add(new CylinderGeometry(0.505, 0.515, 0.02, 56, 1, true), 0x4a4f58, [0, 0.01, 0]);
  for (const r of second ? [0.415, 0.476] : [0.415]) parts.add(new TorusGeometry(r, 0.009, 6, 56).rotateX(Math.PI / 2), glow, [0, 0.036, 0], undefined, undefined, 1.6);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 2 * Math.PI + Math.PI / 4; parts.add(new SphereGeometry(0.028, 8, 6), glow, [Math.cos(a) * 0.56, 0.02, Math.sin(a) * 0.56], undefined, undefined, 1.4); }
  const collar = new Mesh(parts.done(), paintwork(0.4, 0.4));
  collar.castShadow = collar.receiveShadow = true;
  g.add(mouth, collar);
  return g;
}
